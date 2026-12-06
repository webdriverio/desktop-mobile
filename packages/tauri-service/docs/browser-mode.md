# Browser Mode

Browser mode tests your Tauri frontend in Chrome against a Vite dev server, without building or launching the app, and without tauri-driver or a platform driver. The service sets `browserName` to `'chrome'`, opens your dev server's URL, and patches the page's `window.__TAURI_INTERNALS__.invoke` and event plugin, so you can mock each command and check the calls it receives, as in native mode.

You don't build the app or start it for each run, and Chrome's DevTools and hot reloading work as usual.

## When to Use It

Browser mode is the right choice when your tests are renderer-focused: asserting UI state, verifying that components call the correct Tauri commands with the right arguments, or checking that the renderer handles mock responses correctly.

It is **not** suitable when your tests need to:

- Call `browser.tauri.execute()` to run code with access to the Tauri plugin bridge
- Test window management with `browser.tauri.switchWindow()` or `browser.tauri.listWindows()`
- Use `browser.tauri.triggerDeeplink()`
- Assert on real command round-trips to a running Rust backend

For those scenarios use native mode (the default).

## Setup

### 1. Start Your Dev Server

Browser mode needs a dev server running at `devServerUrl`. Tauri's default port is `1420`:

```bash
vite dev
# or: pnpm tauri dev (starts Vite and the Tauri binary; only Vite is needed for browser mode)
```

Or have the service start and stop it with the `devServer` option; see [Auto-managing the dev server](#auto-managing-the-dev-server).

### 2. Configure the Service

Set `mode: 'browser'` and provide `devServerUrl` in your WDIO configuration. No `appBinaryPath`, `tauri:options`, or driver config is needed.

_`wdio.conf.ts`_

```ts
export const config = {
  services: ['@wdio/tauri-service'],
  capabilities: [
    {
      browserName: 'tauri',
      'wdio:tauriServiceOptions': {
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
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
      '@wdio/tauri-service',
      {
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
      },
    ],
  ],
  capabilities: [{ browserName: 'tauri' }],
};
```

Capability-level options take precedence over service-level ones. All capabilities in a session must use the same mode; mixing `'native'` and `'browser'` across capabilities throws a `SevereServiceError` at startup.

Each capability opens its own `devServerUrl`, or the service-level one if it sets none. The service checks that each URL is reachable before the tests start.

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
- The same option is available on the Dioxus, Electron, and Electrobun services.

## IPC Mocking

### How It Works

When the session starts, the service injects a script into the page that:

1. Creates `window.__wdio_mocks__`, which holds a mock function per command.
2. Patches `window.__TAURI_INTERNALS__.invoke` to look up `window.__wdio_mocks__[command]` and call it; throws if the command has no registered mock.
3. Stubs `window.__TAURI_INTERNALS__.transformCallback` and related internals as no-ops where applicable.

The injection script runs again after every `browser.url()` navigation because a page load wipes `window` state.

### Mocking a Command

```ts
// In your test
const mockReadFile = await browser.tauri.mock('read_file');
await mockReadFile.mockResolvedValue('mocked file content');
```

The command name must match the string your frontend passes to `invoke()`:

```ts
// In your renderer code (e.g., via @tauri-apps/api/core)
import { invoke } from '@tauri-apps/api/core';
const content = await invoke('read_file', { path: '/some/file' });
```

### Asserting on Calls

After triggering the relevant UI action, call `update()` to sync call data from the browser-side spy to the outer mock object, then assert:

```ts
await $('button#load-file').click(); // triggers invoke('read_file', ...)

await mockReadFile.update();
expect(mockReadFile).toHaveBeenCalledTimes(1);
expect(mockReadFile.mock.calls[0]).toEqual([{ path: '/some/file' }]);
```

Element commands (`click`, `doubleClick`, `setValue`, `clearValue`) trigger `update()` automatically on all active mocks, so you often don't need to call it explicitly after those interactions.

You can also trigger a command directly from the test without a UI interaction:

```ts
await browser.execute(() => window.__TAURI_INTERNALS__.invoke('read_file', { path: '/test' }));
await mockReadFile.update();
expect(mockReadFile).toHaveBeenCalledTimes(1);
```

### Setting Implementations

All standard mock methods are available:

```ts
// Return a fixed value
await mockReadFile.mockReturnValue('file content');

// Resolve a promise (for async commands)
await mockReadFile.mockResolvedValue('file content');

// Use a function for dynamic responses
await mockReadFile.mockImplementation((args) => {
  return `content of ${args.path}`;
});

// Respond differently on the first call, then fall back
await mockReadFile.mockResolvedValueOnce('first call content');
await mockReadFile.mockResolvedValue('default content');
```

### Restoring a Mock

`mockRestore()` deregisters the command from `window.__wdio_mocks__`. After restoring, any `invoke` call to that command will throw the "unmocked command" error. The Electron service keeps the command registered instead ([#1174](https://github.com/webdriverio/desktop-mobile/issues/1174)), so with `restoreMocks: true`, mock every command the app calls again in each test.

```ts
await mockReadFile.mockRestore();
```

## Events

Tauri's event API (`listen` / `once` / `unlisten` / `emit` / `emitTo` from `@tauri-apps/api/event`) works in browser mode. The IPC injection routes the underlying `plugin:event|*` invocations through an in-page listener registry, so frontend subscriptions resolve and tests can dispatch events to them.

### How It Works

The injection script:

1. Provides minimal stubs for `window.__TAURI_INTERNALS__.callbacks`, `transformCallback`, `runCallback`, and `unregisterCallback` (the bridge that real Tauri ships uses).
2. Maintains `window.__wdio_tauri_listeners__` — a per-event registry of `{ handlerId, target }` entries keyed by a monotonic event id.
3. Intercepts `plugin:event|listen` to register the handler and resolve with a numeric event id.
4. Intercepts `plugin:event|unlisten` and `__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener` to remove handlers.
5. Intercepts `plugin:event|emit` / `plugin:event|emit_to` so they dispatch via `runCallback` to subscribed handlers, with target filtering.

If a user mock is set on `plugin:event|listen` / `unlisten` / `emit` / `emit_to`, the call is recorded by the mock for assertion purposes **and** the registry still applies the side effect — so subscriptions and dispatches keep working while you spy.

### Emitting from Tests

```ts
// Frontend
import { listen } from '@tauri-apps/api/event';
const unlisten = await listen<number>('count-updated', (e) => {
  document.querySelector('#count')!.textContent = String(e.payload);
});

// Test
await browser.tauri.emitEvent('count-updated', 42);
await expect($('#count')).toHaveText('42');
```

`browser.tauri.emitEvent()` is mode-agnostic — the same line works in native mode (where it calls Tauri's event commands in the app, as `@tauri-apps/api`'s `emit()` / `emitTo()` do) and in browser mode (where it routes through the in-page registry).

### Targeted Emit

Pass a third argument to restrict which listeners receive the event. The registry matches targets as Tauri does, so a targeted emit reaches the same listeners in both modes. Listeners registered without a target receive every event; the [`emitEvent` reference](./api-reference.md) has the full rules.

```ts
// Frontend — listen only on the 'main' window
await listen('focus', cb, { target: { kind: 'AnyLabel', label: 'main' } });

// Test — emit only to 'main'
await browser.tauri.emitEvent('focus', undefined, 'main');
// Listeners registered against 'other' do NOT fire
```

The `target` argument accepts a string label (treated as `AnyLabel`) or a structured `TauriEventTarget` object: `{ kind: 'Any' | 'AnyLabel' | 'App' | 'Window' | 'Webview' | 'WebviewWindow', label?: string }`.

### Asserting on Frontend `emit()` Calls

Your frontend may call `emit()` itself (e.g. to broadcast UI events). Mock the underlying plugin command to spy on those calls — subscribers still fire because the registry runs alongside the mock:

```ts
const emitMock = await browser.tauri.mock('plugin:event|emit');

await $('button#publish').click();
await emitMock.update();

expect(emitMock).toHaveBeenCalledTimes(1);
expect(emitMock.mock.calls[0][0]).toEqual({ event: 'published', payload: { id: 7 } });
```

### `once()` Semantics

`once()` from `@tauri-apps/api/event` is built on `listen()` with a self-removing handler — no special handling is needed. The handler fires exactly once; subsequent emits are ignored.

```ts
import { once } from '@tauri-apps/api/event';
let calls = 0;
await once('one-shot', () => {
  calls += 1;
});

await browser.tauri.emitEvent('one-shot');
await browser.tauri.emitEvent('one-shot');
// calls === 1
```

### Limitations

- **Backend-emitted Tauri-internal events** (`tauri://resize`, `tauri://focus`, etc.) only fire if the test explicitly emits them — there is no real window/webview to source them. In native mode these fire naturally as the OS events occur.
- **Listeners are wiped on navigation** — `browser.url()` rebuilds the registry. Subscriptions created before navigation will not fire afterwards. This matches the native-mode behaviour after a webview reload.
- **Other plugin commands** (e.g. `plugin:fs|*`, `plugin:dialog|*`) are not registry-routed; they no-op resolve to `undefined` unless you explicitly mock them.

## Mock Lifecycle Across Tests

### Calling `mock()` Again Resets the Mock

Calling `browser.tauri.mock(command)` again for a command returns the same mock, reset with `mockReset()`: its calls and its implementation are cleared. Set the implementation in `beforeEach`, not `beforeAll`.

```ts
describe('File panel', () => {
  let mockReadFile: TauriMock;

  beforeEach(async () => {
    // mock() fully resets — re-set the implementation each test
    mockReadFile = await browser.tauri.mock('read_file');
    await mockReadFile.mockResolvedValue('default content');
  });

  it('displays file content', async () => {
    await $('button#load-file').click();
    await mockReadFile.update();
    expect(mockReadFile).toHaveBeenCalledTimes(1);
  });
});
```

### Clearing vs Resetting

| Method          | Effect                                                                                        |
| --------------- | --------------------------------------------------------------------------------------------- |
| `mockClear()`   | Clears `.mock.calls`, `.mock.results`, `.mock.invocationCallOrder`. Implementation unchanged. |
| `mockReset()`   | Clears history **and** removes the implementation (returns `undefined` on next call).         |
| `mockRestore()` | Removes the mock entirely from `window.__wdio_mocks__`.                                       |

Use `mockClear()` in `beforeEach` when you want a clean call history but want to keep the implementation set up in `beforeAll`.

## Navigation

With WebDriver BiDi — which browser mode's Chrome session uses by default — the service installs both the IPC interceptor and your current mocks as BiDi preload scripts. When you navigate with `browser.url()`, the new page starts with the interceptor and every mock you've created and configured already in place before any of the page's scripts run.

```ts
it('mocks commands called while the next page loads', async () => {
  const mockGetConfig = await browser.tauri.mock('get_config');
  await mockGetConfig.mockResolvedValue({ theme: 'dark' });

  // Navigate to another route — BiDi preload replays the interceptor and mocks before app scripts run
  await browser.url('http://localhost:1420/settings');

  await mockGetConfig.update();
  expect(mockGetConfig).toHaveBeenCalledTimes(1);
});
```

With classic WebDriver (for example when `wdio:enforceWebDriverClassic` is set), `browser.url()` re-runs the IPC injection script after navigation, which creates an empty `window.__wdio_mocks__`. Existing mock handles remain valid as JS objects, but their browser-side entries are gone — call `mockRestore()` and then `mock(command)` to re-create them.

### Timing Caveat

- **After you create mocks (BiDi, default):** mocks are synced into a BiDi preload script whenever you create, configure, reset, or restore them, so `invoke()` calls made while a subsequent page loads (module initialisation, `DOMContentLoaded`, `load`) hit your mocks.
- **First page load:** the initial `devServerUrl` loads during `before()`, before test code runs and before `browser.tauri.mock()` can be called, so commands fired during that first load reach the interceptor with an empty registry and reject as unmocked. Navigate to the route (or reload `devServerUrl`) after configuring your mocks to test startup calls.
- **Classic WebDriver (`wdio:enforceWebDriverClassic`):** there is no preload script, so the service patches `invoke` only after `browser.url()` resolves. Calls made while any page loads miss the interceptor; trigger them from a user action or use BiDi / native mode.

## Limitations

| Feature                                      | Browser Mode                             |
| -------------------------------------------- | ---------------------------------------- |
| `browser.tauri.execute()`                    | Throws: there's no app or plugin         |
| `browser.tauri.triggerDeeplink()`            | Throws: there's no app to receive it     |
| `browser.tauri.switchWindow()`               | Throws: there's only the page's window   |
| `browser.tauri.listWindows()`                | Throws, as `switchWindow()` does         |
| Backend log capture (`captureBackendLogs`)   | Not available: there's no app process    |
| Frontend log capture (`captureFrontendLogs`) | Not available: it reads the app's output |
| Automatic window focus management            | Off: switch windows yourself             |
| `mock.withImplementation()`                  | Runs in the page; see below              |

### `withImplementation` in browser mode

`mock.withImplementation(implFn, callbackFn)` serialises **both** functions via `.toString()` and runs them inside the browser page. This means:

- The `callbackFn` runs in the browser page, **not** in the Node.js test-runner process. It receives `{ core: { invoke } }`, as in native mode.
- It cannot close over test-runner variables, call WebdriverIO commands (`browser.$()`, `browser.click()`, etc.), or use Node.js APIs such as `fs` or `path`, which don't exist in the page context.
- Only use `withImplementation` when both functions are fully self-contained browser-side snippets.

For the common pattern of "use a temporary implementation while performing a UI action", use `mockImplementation` + `mockRestore` instead:

```ts
const mock = await browser.tauri.mock('read_file');
await mock.mockImplementation(() => 'temporary content');

// Perform your UI action using standard WebdriverIO commands
await $('button#load-file').click();
await mock.update();
expect(mock).toHaveBeenCalledTimes(1);

// Restore the original implementation
await mock.mockRestore();
```

## Multiremote

Each named multiremote instance gets its own isolated mock registry, and opens its own `devServerUrl`. Mocking the same command on two instances is safe; they do not share `window.__wdio_mocks__`.

_`wdio.conf.ts`_

```ts
export const config = {
  services: [['@wdio/tauri-service', { mode: 'browser' }]],
  capabilities: {
    app1: {
      capabilities: {
        browserName: 'tauri',
        'wdio:tauriServiceOptions': { devServerUrl: 'http://localhost:1420' },
      },
    },
    app2: {
      capabilities: {
        browserName: 'tauri',
        'wdio:tauriServiceOptions': { devServerUrl: 'http://localhost:1421' },
      },
    },
  },
};
```

Each instance's `devServerUrl` sets only its first page. Afterwards, `browser.url(href)` on the root navigates every instance to `href`. To navigate one instance, call `url()` on it: `browser.getInstance('app1').url(href)`.

```ts
// In a test, each instance has its own mocks
const mock1 = await browser.getInstance('app1').tauri.mock('read_file');
const mock2 = await browser.getInstance('app2').tauri.mock('read_file');

await mock1.mockResolvedValue('content from app1');
await mock2.mockResolvedValue('content from app2');
```

## Troubleshooting

### `"unmocked Tauri command in browser mode: <command>"`

Your renderer called `invoke(command)` before a mock was registered for that command. Call `browser.tauri.mock(command)` before the code path that triggers the command.

### `"unmocked Tauri command"` after navigation

With WebDriver BiDi (the default), mocks created before `browser.url()` are replayed automatically via preload scripts. If you are running with classic WebDriver (`wdio:enforceWebDriverClassic`), navigating empties the page's mocks — call `mockRestore()`, then `browser.tauri.mock(command)` to re-create the mock and set its implementation again; see [Navigation](#navigation).

### Commands called on the initial page load aren't mocked

The initial `devServerUrl` loads during `before()` before test code can call `browser.tauri.mock()`. Configure your mocks and then navigate with `browser.url()` (or reload the page); see [Timing Caveat](#timing-caveat).

### "Dev server not reachable at …"

The service checks each `devServerUrl` before the tests start, and stops the run if one is missing, isn't a valid URL, or doesn't answer. Start the dev server, or let the service start it with `devServer`.
