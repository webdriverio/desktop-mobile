# Browser Mode

Browser mode tests your Electron renderer in Chrome against a Vite or webpack dev server, without building or launching the app. The service sets `browserName` to `'chrome'`, opens your dev server's URL, and patches the page's `window.electron.ipcRenderer` so you can mock each IPC channel and check the calls it receives, as in native mode.

You don't build the app or start it for each run, and Chrome's DevTools and hot reloading work as usual.

## When to Use It

Browser mode is the right choice when your tests are renderer-focused: asserting UI state, verifying that components call the correct IPC channels with the right arguments, or checking that the renderer handles mock responses correctly.

It is **not** suitable when your tests need to:

- Call `browser.electron.execute()` to run code in the main process
- Test window management, native menus, or system tray behaviour
- Use `browser.electron.triggerDeeplink()`
- Assert on real IPC round-trips to a running Node.js main process

For those scenarios use native mode (the default).

## Setup

### 1. Start Your Dev Server

Browser mode needs your renderer served by a dev server, such as `vite dev` or `webpack serve`. Start it yourself, or have the service start and stop it with the `devServer` option; see [Auto-managing the dev server](#auto-managing-the-dev-server).

### 2. Configure the Service

Set `mode: 'browser'` and provide `devServerUrl` in your WDIO configuration. No `appBinaryPath` or `appEntryPoint` is needed.

_`wdio.conf.ts`_

```ts
export const config = {
  services: ['electron'],
  capabilities: [
    {
      browserName: 'electron',
      'wdio:electronServiceOptions': {
        mode: 'browser',
        devServerUrl: 'http://localhost:5173',
      },
    },
  ],
};
```

You can also set `mode` and `devServerUrl` at the global service level so all capabilities inherit them:

```ts
export const config = {
  services: [
    [
      'electron',
      {
        mode: 'browser',
        devServerUrl: 'http://localhost:5173',
      },
    ],
  ],
  capabilities: [{ browserName: 'electron' }],
};
```

Capability-level options take precedence over service-level ones. All capabilities in a session must use the same mode; mixing `'native'` and `'browser'` across capabilities throws a `SevereServiceError` at startup.

## Auto-managing the dev server

By default you start the dev server yourself. The optional `devServer` service option makes the service **spawn it in `onPrepare`, wait until `devServerUrl` is reachable, and tear it down on completion** (and on a startup failure). It takes three forms:

```ts
// 1. A shell command (the common case)
devServer: 'pnpm dev'

// 2. An object: the command, plus cwd, env, a timeout and reuse control
devServer: {
  command: 'pnpm dev',
  cwd: './app',
  env: { NODE_ENV: 'test' },
  timeoutMs: 60_000,           // readiness budget (default 60s, 120s in CI)
  reuseExistingServer: true,   // default: reuse a running server locally, always spawn in CI
}

// 3. A function that starts the server and returns its URL and how to close it.
//    The returned `url` takes the place of devServerUrl.
devServer: async () => {
  const server = await createServer();
  await server.listen();
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}
```

Notes:

- `devServer` is a **service-level** option (one dev server per run) and only applies in browser mode. The service ignores a `devServer` set in a capability.
- Every capability opens the managed server's URL, in place of its own `devServerUrl`. With the string or object form, set `devServerUrl` in the service options: it is the URL the service waits for.
- In standalone mode, pass `devServer` in the global options, `startWdioSession()`'s second argument. A dev server started from a command (the string or object form) belongs to the session that started it. Until that session's `cleanup()` stops it, another session in the same process can't use a command-form `devServer` at the same URL. To share a server between concurrent sessions, start it yourself and pass `devServerUrl` without `devServer`, or run the sessions in separate processes.
- With `reuseExistingServer`, on by default locally and off in CI, the service starts nothing if `devServerUrl` already answers, such as a dev server you left running.
- The command form spawns in a shell and tears down the whole process tree (so `pnpm dev → vite → esbuild` grandchildren don't orphan); the function form avoids subprocesses entirely.
- The same option is available on the Tauri, Dioxus, and Electrobun services.

## IPC Mocking

### How It Works

When the session starts, the service injects a script into the page that:

1. Creates `window.__wdio_mocks__`, which holds a mock function per channel.
2. Patches `window.electron.ipcRenderer.invoke` to look up `window.__wdio_mocks__[channel]` and call it; throws if the channel has no registered mock.
3. Patches `send` and `sendSync` to throw immediately for unmocked channels.
4. Replaces `on`, `once`, `removeListener`, `off`, `removeAllListeners`, and `addListener` with a listener registry in the page; see [Events](#events).

The injection script runs again after every `browser.url()` navigation because a page load wipes `window` state.

### Mocking a Channel

```ts
// In your test
const mockGetUser = await browser.electron.mock('get-user-data');
await mockGetUser.mockResolvedValue({ id: 42, name: 'Alice' });
```

The channel name must match the string your renderer passes to `ipcRenderer.invoke`:

```ts
// In your renderer code
const user = await window.electron.ipcRenderer.invoke('get-user-data');
```

### Asserting on Calls

After triggering the relevant UI action, call `update()` to sync call data from the browser-side spy to the outer mock object, then assert:

```ts
await $('button#load-user').click(); // triggers ipcRenderer.invoke('get-user-data')

await mockGetUser.update();
expect(mockGetUser).toHaveBeenCalledTimes(1);
expect(mockGetUser.mock.calls[0]).toEqual([]);
```

Element commands (`click`, `doubleClick`, `setValue`, `clearValue`) trigger `update()` automatically on all active mocks, so you often don't need to call it explicitly after those interactions.

### Setting Implementations

All standard mock methods are available:

```ts
// Return a fixed value
await mockGetUser.mockReturnValue({ id: 1, name: 'Alice' });

// Resolve a promise (for async IPC handlers)
await mockGetUser.mockResolvedValue({ id: 1, name: 'Alice' });

// Use a function for dynamic responses
await mockGetUser.mockImplementation((userId: string) => {
  return { id: userId, name: 'Dynamic User' };
});

// Respond differently on the first call, then fall back
await mockGetUser.mockResolvedValueOnce({ id: 1, name: 'First' });
await mockGetUser.mockResolvedValue({ id: 0, name: 'Default' });
```

### Restoring a Mock

In browser mode there's no real handler to restore, so `mockRestore()` works like `mockReset()`: it clears the mock's calls and implementation, and the channel stays mocked.

```ts
await mockGetUser.mockRestore();
```

## Events

`ipcRenderer.on(channel, listener)` / `once` / `removeListener` / `removeAllListeners` work in browser mode. The IPC injection backs them with an in-page listener registry, so frontend subscriptions land in real handlers and tests can dispatch main → renderer events from the test process.

### How It Works

The injection script:

1. Keeps `window.__wdio_electron_listeners__`, the listeners registered on each channel.
2. Replaces `ipcRenderer.on` / `addListener` / `once` with implementations that push into the registry and return `ipcRenderer` (chainable, matching Electron's API).
3. Replaces `ipcRenderer.removeListener` / `off` / `removeAllListeners` with implementations that mutate the registry.
4. Exposes a `window.__wdio_emit_electron_event__(channel, ...args)` helper that dispatches a synthetic `IpcRendererEvent` (`{ ports: [], sender: ipcRenderer, senderId: 0 }`) plus the trailing args to every registered listener for that channel.

### Emitting from Tests

```ts
// Frontend
window.electron.ipcRenderer.on('did-update-info', (_event, info) => {
  document.querySelector('#status')!.textContent = info.status;
});

// Test
await browser.electron.emitEvent('did-update-info', { status: 'ready' });
await expect($('#status')).toHaveText('ready');
```

The same `browser.electron.emitEvent()` call works in both modes. In native mode, it sends the event from the main process to the focused window, or the first window if none is focused. In browser mode, it calls the listeners in the in-page registry. See [`emitEvent()`](./api-reference.md#emitevent).

### `once()` Semantics

`ipcRenderer.once(channel, listener)` fires the listener exactly once; subsequent emits are ignored. The listener is removed before the call, mirroring Node.js EventEmitter behaviour.

```ts
window.electron.ipcRenderer.once('one-shot', () => {
  /* … */
});

await browser.electron.emitEvent('one-shot');
await browser.electron.emitEvent('one-shot');
// listener invoked once
```

### Differences from Native Electron

- **`removeAllListeners()` with no argument clears every channel.** Electron documents only `removeAllListeners(channel)`. Browser mode also accepts no argument and clears every channel, as Node's `EventEmitter` does. Pass a channel to behave as Electron does.
- **The synthetic `IpcRendererEvent` is minimal.** `event.ports` is always an empty array and `event.senderId` is always `0`. Tests that rely on rich event metadata (port transfer, IPC bridging) will need native mode.
- **Errors thrown inside a listener do not abort sibling listeners.** They're swallowed so one bad handler can't block the rest. If you need to assert on listener errors, throw a sentinel and catch it outside the listener.
- **Listeners are wiped on navigation.** `browser.url()` rebuilds the registry. Subscriptions created before navigation will not fire afterwards. This matches the native-mode behaviour after a renderer reload.

## Mock Lifecycle Across Tests

### `mock(channel)` Resets an Existing Mock

Calling `browser.electron.mock(channel)` again for the same channel resets the mock and returns it, as in native mode. So set the implementation in `beforeEach`, after `mock()`. To keep an implementation from `beforeAll`, keep the mock it returned and call `mockClear()` in `beforeEach` instead of calling `mock()` again.

```ts
describe('User panel', () => {
  let mockGetUser: ElectronFunctionMock;

  beforeEach(async () => {
    mockGetUser = await browser.electron.mock('get-user-data');
    await mockGetUser.mockResolvedValue({ id: 1, name: 'Alice' });
  });

  it('displays the user name', async () => {
    await $('button#load-user').click();
    await mockGetUser.update();
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });
});
```

### Clearing vs Resetting

| Method          | Effect                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `mockClear()`   | Clears `.mock.calls`, `.mock.results`, `.mock.invocationCallOrder`. Implementation unchanged.       |
| `mockReset()`   | Clears history **and** removes the implementation (returns `undefined` on next call).               |
| `mockRestore()` | Same as `mockReset()` in browser mode: there's no real API to restore, so the channel stays mocked. |

## Navigation

With WebDriver BiDi — which browser mode's Chrome session uses by default — the service installs both the IPC interceptor and your current mocks as BiDi preload scripts. When you navigate with `browser.url()`, the new page starts with `window.electron.ipcRenderer` patched and every mock you've created and configured already in place before any of the page's scripts run.

```ts
it('mocks IPC calls made while the next page loads', async () => {
  const mockGetConfig = await browser.electron.mock('get-config');
  await mockGetConfig.mockResolvedValue({ theme: 'dark' });

  // Navigate to another route — BiDi preload replays the interceptor and mocks before app scripts run
  await browser.url('http://localhost:5173/settings');

  await mockGetConfig.update();
  expect(mockGetConfig).toHaveBeenCalledTimes(1);
});
```

With classic WebDriver (for example when `wdio:enforceWebDriverClassic` is set), `browser.url()` re-runs the IPC injection script after navigation, which empties the page's mocks. Your mock objects stay valid, but do nothing in the page until you call `mock(channel)` again, which registers the mock in the page and resets it.

### Timing Caveat

- **After you create mocks (BiDi, default):** mocks are synced into a BiDi preload script whenever you create, configure, reset, or restore them, so `ipcRenderer` calls made while a subsequent page loads (module initialisation, `DOMContentLoaded`, `load`) hit your mocks.
- **First page load:** the initial `devServerUrl` loads during `before()`, before test code runs and before `browser.electron.mock()` can be called, so calls fired during that first load reach the interceptor with an empty registry and fail as unmocked. Navigate to the route (or reload `devServerUrl`) after configuring your mocks to test startup calls.
- **Classic WebDriver (`wdio:enforceWebDriverClassic`):** there is no preload script, so the service patches `ipcRenderer` only after `browser.url()` resolves. Calls made while any page loads miss the interceptor; trigger them from a user action or use BiDi / native mode.

## Limitations

| Feature                                             | Browser Mode                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `browser.electron.execute()`                        | Throws: there's no main process                                                                                                                                                                                                                      |
| `browser.electron.mockAll()`                        | Throws: mock each channel instead                                                                                                                                                                                                                    |
| `browser.electron.triggerDeeplink()`                | Throws: there's no app to receive it                                                                                                                                                                                                                 |
| `browser.electron.mock(apiName, funcName)`          | Throws: use `mock(channel)` instead                                                                                                                                                                                                                  |
| `browser.electron.windowHandle`                     | Chrome's own window handle                                                                                                                                                                                                                           |
| `nodeIntegration: true` preloads (no contextBridge) | Unsupported: the page has no `require()`.         The injection creates a synthetic `window.electron.ipcRenderer` that won't match a preload that exposes a custom API shape via `nodeIntegration`. Use `contextBridge.exposeInMainWorld()` instead. |
| Automatic window focus management                   | Off: switch windows yourself                                                                                                                                                                                                                         |
| `mock.withImplementation()`                         | Runs in the page; see below                                                                                                                                                                                                                          |

### `withImplementation` in browser mode

`mock.withImplementation(implFn, callbackFn)` serialises **both** functions via `.toString()` and runs them inside the browser page. This means:

- The `callbackFn` runs in the browser page, **not** in the Node.js test-runner process. It gets no `electron` argument, so call the mocked channel through `window.electron.ipcRenderer`.
- It cannot close over test-runner variables, call WebdriverIO commands (`browser.$()`, `browser.click()`, etc.), or use Node.js APIs such as `fs` or `path`, which don't exist in the page.
- Only use `withImplementation` when both functions are fully self-contained browser-side snippets.

For the common pattern of "use a temporary implementation while performing a UI action", use `mockImplementation` + `mockRestore` instead:

```ts
const mock = await browser.electron.mock('get-user-data');
await mock.mockImplementation(() => ({ id: 99, name: 'Temporary' }));

// Perform your UI action using standard WebdriverIO commands
await $('button#load-user').click();
await mock.update();
expect(mock).toHaveBeenCalledTimes(1);

// Restore the original implementation
await mock.mockRestore();
```

## Multiremote

Each named multiremote instance gets its own isolated mock registry. Mocking the same channel on two instances is safe; they do not share `window.__wdio_mocks__`.

_`wdio.conf.ts`_

```ts
export const config = {
  services: [['electron', { mode: 'browser' }]],
  capabilities: {
    app1: {
      capabilities: {
        browserName: 'electron',
        'wdio:electronServiceOptions': { devServerUrl: 'http://localhost:5173' },
      },
    },
    app2: {
      capabilities: {
        browserName: 'electron',
        'wdio:electronServiceOptions': { devServerUrl: 'http://localhost:5173' },
      },
    },
  },
};
```

You can also set `mode: 'browser'` in each instance's `wdio:electronServiceOptions` instead of the service options. Every Electron instance must use the same mode.

```ts
// In a test, each instance has its own mocks
const mock1 = await browser.getInstance('app1').electron.mock('get-user-data');
const mock2 = await browser.getInstance('app2').electron.mock('get-user-data');

await mock1.mockResolvedValue({ id: 1 });
await mock2.mockResolvedValue({ id: 2 });
```

### Navigation in multiremote

Per-instance `devServerUrl` is used for the initial navigation only. Once tests are running, `browser.url(href)` on the root navigates all instances to the same `href`. To navigate one instance to a different URL, call `url()` on the instance directly:

```ts
await browser.getInstance('app1').url('http://localhost:5173/admin');
```

`browser.electron.mock()` throws on the multiremote root; call it on an instance.

## Troubleshooting

### `"unmocked Electron IPC channel in browser mode: <channel>"`

Your renderer called `ipcRenderer.invoke(channel)` (or `send`/`sendSync`) before a mock was registered for that channel. Call `browser.electron.mock(channel)` before the code path that triggers the IPC call.

### `"unmocked Electron IPC channel"` after navigation

Navigating empties the page's mocks. Call `browser.electron.mock(channel)` again to register the mock in the page, and set its implementation again.

### App IPC during startup is not intercepted

The injection script runs after page load. If your app invokes IPC during module initialization, those calls happen before the script is active. See the [timing caveat](#timing-caveat) above.

### Mock never fires / `window.electron` is the wrong shape

If your preload uses `nodeIntegration: true` without `contextBridge.exposeInMainWorld()`, browser mode cannot intercept IPC. The injection assumes a contextBridge-shaped `window.electron.ipcRenderer`. Migrate to contextBridge (see [Electron Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation)) or use native mode for this test suite.

### "Dev server not reachable at …"

The service checks each `devServerUrl` before the tests start, and stops the run if one is missing, isn't a valid URL, or doesn't answer. Start the dev server, or let the service start it with `devServer`.
