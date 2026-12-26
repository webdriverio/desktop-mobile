# @wdio/electrobun-service

WebdriverIO service for testing [Electrobun](https://electrobun.dev) desktop apps on macOS, Windows and Linux.

It has the same API as the other desktop services (`@wdio/electron-service`, `@wdio/tauri-service` and `@wdio/dioxus-service`): `browser.electrobun.execute`, Vitest-style mocking, log capture, browser mode and standalone sessions. It has no `emitEvent` yet, and no `execute` or `mock` in browser mode.

> **Status: 0.x.** The service stays at 0.x until the upstream CEF gaps that block multiremote and deeplinks on macOS are fixed ([#320](https://github.com/webdriverio/desktop-mobile/issues/320)).

## Installation

```sh
npm install --save-dev @wdio/electrobun-service
```

To use the service without the test runner, through `startWdioSession()`, also install `webdriverio`:

```sh
npm install --save-dev @wdio/electrobun-service webdriverio
```

## Quick Start

```ts
// wdio.conf.ts
export const config = {
  services: ['@wdio/electrobun-service'],
  capabilities: [
    {
      // The launcher replaces this with the browser for your platform.
      browserName: 'electrobun',
      // macOS: the Chromium major of the CEF your Electrobun version bundles, which Chromedriver has to match.
      // Leave it out on Windows, where the launcher matches msedgedriver to the WebView2 runtime.
      browserVersion: '156',
      'wdio:electrobunServiceOptions': {
        // macOS: the .app bundle. Windows and Linux: the build's bin/launcher.exe or bin/launcher.
        appBinaryPath: '/path/to/build/<env>/MyApp.app',
      },
    },
  ],
  // ...framework and reporter config
};
```

```ts
// a spec
const title = await browser.electrobun.execute(() => document.title);
expect(title).toBe('My App');
```

## Platforms and Renderers

Electrobun renders with the system webview (WKWebView on macOS, WebView2 on Windows, WebKitGTK on Linux) or with a bundled CEF, which is Chromium. The service can drive only some of them, so build each platform with a renderer it supports:

| Platform | Renderer  | Driven by                                  | Supported                                                                                                                                         |
| -------- | --------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS    | CEF       | Chromedriver, attached to the app over CDP | Yes                                                                                                                                               |
| macOS    | WKWebView |                                            | No: WKWebView has no remote automation. A driver built into the app is planned ([#629](https://github.com/webdriverio/desktop-mobile/issues/629)) |
| Windows  | WebView2  | msedgedriver, attached to the app over CDP | Yes                                                                                                                                               |
| Windows  | CEF       |                                            | No: CEF can't create its profile on Windows                                                                                                       |
| Linux    | WebKitGTK | WebKitWebDriver, which launches the app    | Yes, with electrobun 2.0.1 or later; see [Linux Requirements](#linux-requirements)                                                                |
| Linux    | CEF       |                                            | No: CEF serves no `/json` endpoint off macOS ([blackboardsh/electrobun#380](https://github.com/blackboardsh/electrobun/issues/380))               |

```ts
// electrobun.config.ts
export default {
  build: {
    mac: { bundleCEF: true, defaultRenderer: 'cef' },
    win: { bundleCEF: false, defaultRenderer: 'native' },
    linux: { bundleCEF: false, defaultRenderer: 'native' },
  },
};
```

With a renderer the service can't drive, the launcher stops the run with an error that says which renderer to build with.

### Linux Requirements

On Linux, WebKitWebDriver launches the app, and `execute` and mocking go through the WebDriver session rather than CDP. It needs electrobun 2.0.1 or later, the first release that lets WebKitGTK be automated ([blackboardsh/electrobun#467](https://github.com/blackboardsh/electrobun/issues/467)).

The app needs X11, because it doesn't start under a headless Weston. If `DISPLAY` is set, such as on your desktop, the service uses that display. Otherwise, including when only a Wayland display is set, it runs the driver under `xvfb-run`. Install WebKitWebDriver and Xvfb:

```sh
sudo apt-get install webkitgtk-webdriver xvfb     # Ubuntu 26.04+, Debian 13+
# apt-get install webkit2gtk-driver xvfb          # Ubuntu 24.04 and older, Debian 12
# dnf install webkitgtk6.0 xorg-x11-server-Xvfb   # Fedora
# pacman -S webkitgtk-6.0 xorg-server-xvfb        # Arch
```

## API

### `browser.electrobun.execute(script, ...args)`

Runs a function or a string of code in the app's webview and resolves with its result. A function, or a string holding a function's source, receives an object with optional `log` helpers, then `args`. It's serialised, so it can't read the test's variables. Any other string runs as a function body with `args` bound to `arguments` and returns the value of a single expression. On the multiremote root, it runs in every instance and resolves with one result per instance.

DOM nodes and lists in the result:

- An element or shadow root comes back as a W3C reference, so pass it to `browser.$()` to get an element. On Linux, WebKitWebDriver returns a shadow root as an element reference instead ([#1052](https://github.com/webdriverio/desktop-mobile/issues/1052)).
- An iterable with a numeric length, such as a `NodeList`, an `HTMLCollection` or a typed array, comes back as an array.
- A result that holds an element or a list goes through `JSON.stringify`'s rules, so a `Date` in it comes back as a string, for example.
- The service reads the references through the WebDriver session. Switch windows with `browser.electrobun.switchWindow()`, which moves the session too, and don't leave the session in a frame.
- Unlike with `browser.execute()`, an element passed as an argument reaches the script as a plain object, because the arguments are inlined as JSON.

### `browser.electrobun.mock(target)`

Mocks a function in the webview's global scope, named by its dotted path, such as `'api.saveFile'`. Resolves with a Vitest-style mock: `mockReturnValue`, `mockImplementation`, `mock.calls` and the rest, as in the other services.

Calling `mock(target)` again resets the existing mock for `target`, clearing its calls and its implementation, and returns it. So set the implementation in `beforeEach`, after `mock()`, not in `beforeAll`. After a page reload, calling it again also puts the mock back in the page.

### `browser.electrobun.clearAllMocks(target?)`, `resetAllMocks(target?)`, `restoreAllMocks(target?)`, `isMockFunction(targetOrFn)`

Clear, reset or restore every mock, or only those of `target`. A target covers the path and everything under it: `'api'` covers `api.saveFile`, but not `api2.saveFile`. A `*` matches any characters: `'api.save*'` covers `api.saveFile` and `api.saveAs`. Every other character matches literally. `isMockFunction` checks whether a path is mocked, or whether a value is a mock.

### `browser.electrobun.switchWindow(label)`, `browser.electrobun.listWindows()`

Switch the window that `execute` and `mock` target, and the WebDriver session with it, or list the window labels in the order the windows opened. Both see windows that open or close during the test.

When the active window closes, `execute` and `mock` throw until you switch to an open window. On macOS and Windows, a window that closes and opens again gets a new label. On Linux, labels follow the windows' current order, so a label can be reused.

A mock's methods, and `mock(target)` itself, act on the active window, not the window where the mock was created ([#981](https://github.com/webdriverio/desktop-mobile/issues/981)). Don't switch windows between setting up a mock and checking it.

### `browser.electrobun.triggerDeeplink(url)`

Opens a custom-scheme URL through the OS, so the app's `open-url` handler receives it. It works only on macOS, and not reliably there; see [Platform Support by Feature](#platform-support-by-feature).

### Standalone Sessions

`startWdioSession(capabilities, globalOptions?)` starts a session without the test runner, and `createElectrobunCapabilities(options)` builds its capabilities. `globalOptions` takes the service-level options, as you'd pass them to the service in a WebdriverIO config, and `connectionRetryTimeout`, the timeout in milliseconds for each WebDriver request. `clearMocks`, `resetMocks` and `restoreMocks` have no effect in a standalone session, which runs no tests, so call `browser.electrobun.clearAllMocks()` and the like yourself. End the session with `cleanupWdioSession(browser)`, which runs the service's `after` and `afterSession` hooks, deletes the session and stops the app and driver. `browser.deleteSession()` alone skips that cleanup.

## Browser Mode

With `mode: 'browser'`, the frontend runs in Chrome against your dev server. The service adds no `browser.electrobun` in browser mode, so there's no `execute` or `mock`, and calling `browser.electrobun.execute()` fails with a `TypeError` rather than an error that explains why ([#1166](https://github.com/webdriverio/desktop-mobile/issues/1166)).

All capabilities in a run must use the same `mode`; mixing `'native'` and `'browser'` throws a `SevereServiceError`. Each capability opens its own `devServerUrl`, or the service-level one if it sets none.

The `devServer` service option has the launcher start your dev server before the run, wait until `devServerUrl` answers, and stop it afterwards, or when startup fails. It takes a shell command (`'pnpm dev'`), an object (`{ command, cwd, env, timeoutMs, reuseExistingServer }`) or an `async () => ({ url, close })` function.

- `devServer` is service-level only: the service ignores it in a capability.
- Every capability opens the managed server's URL, in place of its own `devServerUrl`. With the string or object form, set `devServerUrl` in the service options: it is the URL the service waits for.
- `reuseExistingServer` defaults to reusing a running server locally and always starting a new one in CI.
- In standalone mode, pass `devServer` in the global options, `startWdioSession()`'s second argument. A dev server started from a command (the string or object form) belongs to the session that started it. Until that session's `cleanupWdioSession()` stops it, another session in the same process can't use a command-form `devServer` at the same URL. To share a server between concurrent sessions, start it yourself and pass `devServerUrl` without `devServer`, or run the sessions in separate processes.

## Options

Set options on the service, or per capability in `wdio:electrobunServiceOptions`. A capability's value takes precedence over the service's, except for the options marked service level only.

| Option                       | Type                                                | Default    | Description                                                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `appBinaryPath`              | `string`                                            |            | The built app: the `.app` bundle on macOS, `…\bin\launcher.exe` on Windows and `…/bin/launcher` on Linux. Required in native mode; the service doesn't detect it.                                                        |
| `appArgs`                    | `string[]`                                          | `[]`       | Arguments passed to the app.                                                                                                                                                                                             |
| `env`                        | `Record<string, string>`                            |            | Environment variables for the app, merged over the test process's. Ignored on Linux, where WebKitWebDriver launches the app ([#1166](https://github.com/webdriverio/desktop-mobile/issues/1166)).                        |
| `mode`                       | `'native' \| 'browser'`                             | `'native'` | `'browser'` runs the frontend in Chrome against `devServerUrl`. See [Browser Mode](#browser-mode).                                                                                                                       |
| `devServerUrl`               | `string`                                            |            | The dev server URL each browser-mode session opens.                                                                                                                                                                      |
| `devServer`                  | see [Browser Mode](#browser-mode)                   |            | Starts and stops the dev server in browser mode. Service level only.                                                                                                                                                     |
| `remoteDebuggingPort`        | `number`                                            | `9333`     | The port the launcher tries first: CDP on macOS and Windows, WebKitWebDriver on Linux. If it's taken, including by another instance in the run, the launcher picks a free port. Service level only. Usually unnecessary. |
| `cdpConnectionTimeout`       | `number`                                            | `10000`    | Milliseconds to wait for the CDP port to open, and for each CDP request. macOS and Windows.                                                                                                                              |
| `cdpConnectionRetryCount`    | `number`                                            | `3`        | Times to retry connecting once the CDP port is open. macOS and Windows.                                                                                                                                                  |
| `cdpConnectionRetryInterval` | `number`                                            | `100`      | Milliseconds between those retries. macOS and Windows.                                                                                                                                                                   |
| `captureBackendLogs`         | `boolean`                                           | `false`    | Writes the app's stdout and stderr to the WebdriverIO log. macOS and Windows.                                                                                                                                            |
| `captureFrontendLogs`        | `boolean`                                           | `false`    | Writes the webview's console output to the WebdriverIO log. Linux only for now.                                                                                                                                          |
| `frontendLogLevel`           | `'trace' \| 'debug' \| 'info' \| 'warn' \| 'error'` | `'info'`   | The lowest console level `captureFrontendLogs` writes.                                                                                                                                                                   |
| `clearMocks`                 | `boolean`                                           | `false`    | Clears every mock before each test.                                                                                                                                                                                      |
| `resetMocks`                 | `boolean`                                           | `false`    | Resets every mock before each test.                                                                                                                                                                                      |
| `restoreMocks`               | `boolean`                                           | `false`    | Restores every mock before each test.                                                                                                                                                                                    |

To limit `clearMocks`, `resetMocks` or `restoreMocks` to some mocks, call `browser.electrobun.clearAllMocks(target)`, `resetAllMocks(target)` or `restoreAllMocks(target)` in a `beforeEach` hook instead.

In multiremote, each instance reads the `cdpConnection*` and mock options from its own `wdio:electrobunServiceOptions`. Give each instance its own capabilities object, such as `{ ...appCaps }`. The service writes each instance's debugging port into its capabilities, so instances that share an object would all connect to the same app, and it stops the run if they do.

## Platform Support by Feature

Most of the gaps come from Electrobun or CEF, not the service. On macOS, CEF can't create the `persist:default` profile that Electrobun's `BrowserWindow` asks for, so it falls back to one global browser context, which every instance shares. [#320](https://github.com/webdriverio/desktop-mobile/issues/320) tracks the upstream fixes.

| Feature                           | macOS (CEF)                                                                                                                                                                         | Windows (WebView2)                                                                                                                     | Linux (WebKitGTK)                                                                                                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `execute` and mocking             | ✅                                                                                                                                                                                  | ✅                                                                                                                                     | ✅                                                                                                                                                                             |
| Log capture                       | Backend only                                                                                                                                                                        | Backend only. Builds on Electrobun's `dev` channel also print the webview's console to stdout, which it captures                       | Frontend only, written when the session ends. A full-page navigation loses what the page logged before it ([#1166](https://github.com/webdriverio/desktop-mobile/issues/1166)) |
| Multiremote and parallel workers  | ❌ Instances share one browser context                                                                                                                                              | ✅                                                                                                                                     | ✅ Each instance gets its own copy of the app and its own WebKitWebDriver                                                                                                      |
| `switchWindow` and `listWindows`  | ⚠️ Unreliable: windows race in the shared context                                                                                                                                   | ✅                                                                                                                                     | ⚠️ Best effort: windows are matched to WebDriver handles by the order they opened                                                                                              |
| `triggerDeeplink`                 | ⚠️ Unreliable: the URL isn't routed to the instance the service started                                                                                                             | ❌ Electrobun handles URL schemes only on macOS ([blackboardsh/electrobun#465](https://github.com/blackboardsh/electrobun/issues/465)) | ❌ As on Windows                                                                                                                                                               |
| An app with one window            | ⚠️ A lone CEF window doesn't always appear in `/json`, so the service can fail to find it. Opening a second window after the first's `dom-ready` avoids it, as the E2E fixture does | ✅                                                                                                                                     | ✅                                                                                                                                                                             |
| `emitEvent`                       | ❌ Not implemented: Bun's event bus can't be reached from the test                                                                                                                  | ❌                                                                                                                                     | ❌                                                                                                                                                                             |
| Browser mode, standalone sessions | ✅                                                                                                                                                                                  | ✅                                                                                                                                     | ✅                                                                                                                                                                             |

With a capabilities array whose entries set different `appBinaryPath`s, every worker starts the first capability's app ([#1166](https://github.com/webdriverio/desktop-mobile/issues/1166)). Multiremote isn't affected.

## License

MIT
