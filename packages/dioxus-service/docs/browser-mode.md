# Browser Mode

Browser mode tests your Dioxus frontend in Chrome against a dev server, without building or launching the desktop app. The service sets `browserName` to `'chrome'`, opens your dev server's URL, and patches the page's `invoke` so you can mock each command and check the calls it receives, as in native mode.

You don't build the app or start it for each run, and Chrome's DevTools work as usual.

## When to Use It

Browser mode is the right choice when your tests are renderer-focused: asserting UI state, verifying that components call the correct Dioxus commands with the right arguments, or checking that the renderer handles mock responses correctly.

It is **not** suitable when your tests need to:

- Call `browser.dioxus.execute()` to run code with access to the bridge
- List or switch windows with `browser.dioxus.listWindows()` or `browser.dioxus.switchWindow()`
- Use `browser.dioxus.triggerDeeplink()`
- Assert on real command round-trips to a running Rust backend

For those scenarios use native mode (the default).

## Setup

### 1. Start Your Dev Server

Browser mode needs your frontend served over HTTP. If your app also builds for the web, `dx serve --platform web` serves it, by default at `http://localhost:8080`. Start the server yourself, or have the service start and stop it with the `devServer` option; see [Auto-managing the dev server](#auto-managing-the-dev-server).

### 2. Configure the Service

Set `mode: 'browser'` and provide `devServerUrl` in your WDIO configuration. No `appBinaryPath`, `dioxus:options`, or driver config is needed.

_`wdio.conf.ts`_

```ts
export const config = {
  services: ['@wdio/dioxus-service'],
  capabilities: [
    {
      browserName: 'dioxus',
      'wdio:dioxusServiceOptions': {
        mode: 'browser',
        devServerUrl: 'http://localhost:8080',
      },
    },
  ],
};
```

You can also set `mode` and `devServerUrl` at the global service level:

```ts
export const config = {
  services: [
    [
      '@wdio/dioxus-service',
      {
        mode: 'browser',
        devServerUrl: 'http://localhost:8080',
      },
    ],
  ],
  capabilities: [{ browserName: 'dioxus' }],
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
- In standalone mode, pass `devServer` in the global options, `startWdioSession()`'s second argument. A dev server started from a command (the string or object form) belongs to the session that started it. Until that session's `cleanupWdioSession()` stops it, another session in the same process can't use a command-form `devServer` at the same URL. To share a server between concurrent sessions, start it yourself and pass `devServerUrl` without `devServer`, or run the sessions in separate processes.
- With `reuseExistingServer`, on by default locally and off in CI, the service starts nothing if `devServerUrl` already answers, such as a dev server you left running.
- The command form spawns in a shell and tears down the whole process tree (so `pnpm dev → vite → esbuild` grandchildren don't orphan); the function form avoids subprocesses entirely.
- The same option is available on the Tauri, Electron, and Electrobun services.

## IPC Mocking

### How It Works

When the session starts, the service injects a script into the page that:

1. Creates `window.__wdio_mocks__`, which holds a mock function per command.
2. Patches the Dioxus invoke API to look up `window.__wdio_mocks__[command]` and call it; throws if the command has no registered mock.

The injection script runs again after every `browser.url()` navigation because a page load wipes `window` state.

### Mocking a Command

```ts
const mockReadFile = await browser.dioxus.mock('read_file');
await mockReadFile.mockResolvedValue('mocked file content');
```

### Asserting on Calls

After the UI action, call `update()` to copy the calls from the page to the mock in your test, then assert:

```ts
await $('button#load-file').click();

await mockReadFile.update();
expect(mockReadFile).toHaveBeenCalledTimes(1);
expect(mockReadFile.mock.calls[0]).toEqual([{ path: '/some/file' }]);
```

Unlike the Tauri and Electron services, the Dioxus service doesn't call `update()` for you after element commands such as `click`, so call it before every assertion on calls ([#1107](https://github.com/webdriverio/desktop-mobile/issues/1107)).

### Setting Implementations

```ts
// Return a fixed value
await mockReadFile.mockReturnValue('file content');

// Resolve a promise (for async commands)
await mockReadFile.mockResolvedValue('file content');

// Use a function for dynamic responses
await mockReadFile.mockImplementation((args) => {
  return `content of ${args.path}`;
});

// Respond differently on first call, then fall back
await mockReadFile.mockResolvedValueOnce('first call content');
await mockReadFile.mockResolvedValue('default content');
```

### Restoring a Mock

`mockRestore()` removes the mock from the page, so the app's next call to the command throws. With `restoreMocks: true`, each test must mock every command the app calls.

```ts
await mockReadFile.mockRestore();
```

## Events

The Dioxus service has no `browser.dioxus.emitEvent()` in either mode, because Dioxus has no event system to send events through.

## Mock Lifecycle Across Tests

### Calling `mock()` Again Resets the Mock

Calling `browser.dioxus.mock(command)` again resets the existing mock for `command` with `mockReset()`, clearing its calls and its implementation, and returns it. Set the implementation in `beforeEach`, not `beforeAll`.

```ts
describe('File panel', () => {
  let mockReadFile: DioxusMock;

  beforeEach(async () => {
    mockReadFile = await browser.dioxus.mock('read_file');
    await mockReadFile.mockResolvedValue('default content');
  });

  it('displays file content', async () => {
    await $('button#load-file').click();
    await mockReadFile.update();
    expect(mockReadFile).toHaveBeenCalledTimes(1);
  });
});
```

## Navigation

With WebDriver BiDi — which browser mode's Chrome session uses by default — the service installs both the IPC interceptor and your current mocks as BiDi preload scripts. When you navigate with `browser.url()`, the new page starts with `window.__WDIO_DIOXUS__.invoke` patched and every mock you've created and configured already in place before any of the page's scripts run.

With classic WebDriver (for example when `wdio:enforceWebDriverClassic` is set), navigating with `browser.url()` empties the page's mocks. Your mock objects stay valid but do nothing in the page until you call `browser.dioxus.mock(command)` again, which puts the mock back and [resets it](#calling-mock-again-resets-the-mock). Set its implementation again after that.

### Timing Caveat

- **After you create mocks (BiDi, default):** mocks are synced into a BiDi preload script whenever you create, configure, reset, or restore them, so `invoke()` calls made while a subsequent page loads (module initialisation, `DOMContentLoaded`, `load`) hit your mocks.
- **First page load:** the initial `devServerUrl` loads during `before()`, before test code runs and before `browser.dioxus.mock()` can be called, so commands fired during that first load reach the interceptor with an empty registry and reject as unmocked. Navigate to the route (or reload `devServerUrl`) after configuring your mocks to test startup calls.
- **Classic WebDriver (`wdio:enforceWebDriverClassic`):** there is no preload script, so the service patches `invoke` only after `browser.url()` resolves. Calls made while any page loads miss the interceptor; trigger them from a user action or use BiDi / native mode.

## Limitations

| Feature                                      | Browser Mode                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------- |
| `browser.dioxus.execute()`                   | Throws: there's no app or bridge                                                 |
| `browser.dioxus.triggerDeeplink()`           | Throws: there's no app to receive it                                             |
| `browser.dioxus.switchWindow()`              | Throws: there's only the page's window                                           |
| `browser.dioxus.listWindows()`               | Throws, as `switchWindow()` does                                                 |
| Backend log capture (`captureBackendLogs`)   | Not available: there's no app process                                            |
| Frontend log capture (`captureFrontendLogs`) | Not available ([#939](https://github.com/webdriverio/desktop-mobile/issues/939)) |
| `mock.withImplementation()`                  | Its callback's `invoke` answers only mocked commands                             |

## Multiremote

Each named multiremote instance gets its own isolated mock registry, and opens its own `devServerUrl`.

```ts
export const config = {
  services: [['@wdio/dioxus-service', { mode: 'browser' }]],
  capabilities: {
    app1: {
      capabilities: {
        browserName: 'dioxus',
        'wdio:dioxusServiceOptions': { devServerUrl: 'http://localhost:8080' },
      },
    },
    app2: {
      capabilities: {
        browserName: 'dioxus',
        'wdio:dioxusServiceOptions': { devServerUrl: 'http://localhost:8081' },
      },
    },
  },
};
```

Each instance's `devServerUrl` sets only its first page. Afterwards, `browser.url(href)` on the root navigates every instance to `href`. To navigate one instance, call `url()` on it: `browser.getInstance('app1').url(href)`.

```ts
const mock1 = await browser.getInstance('app1').dioxus.mock('read_file');
const mock2 = await browser.getInstance('app2').dioxus.mock('read_file');

await mock1.mockResolvedValue('content from app1');
await mock2.mockResolvedValue('content from app2');
```

## Troubleshooting

### `"unmocked Dioxus command and no bridge invoke installed: <command>"`

Your renderer called `invoke(command)` before a mock was registered. Call `browser.dioxus.mock(command)` before the code path that triggers the command.

### `"unmocked Dioxus command"` after navigation

With WebDriver BiDi (the default), mocks created before `browser.url()` are replayed automatically via preload scripts. Under classic WebDriver (`wdio:enforceWebDriverClassic`), navigating empties the page's mocks — call `browser.dioxus.mock(command)` again to put the mock back and set its implementation again; see [Navigation](#navigation).

### "Dev server not reachable at …"

The service checks each `devServerUrl` before the tests start, and stops the run if one is missing, isn't a valid URL, or doesn't answer. Start the dev server, or let the service start it with `devServer`.
