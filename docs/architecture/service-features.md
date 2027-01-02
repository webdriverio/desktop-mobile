# Service Features

What every `@wdio/<framework>-service` provides, and what each feature has to do.

The services expose as close to the same API as their frameworks allow, so someone who knows one can use another without relearning it. A feature has the same method names, option names, arguments and results in every service. Anything specific to a framework is added on top and never replaces a standard feature.

A service leaves out a standard feature only when its framework has no such concept, or when something upstream blocks it. Either way, its docs say so. If the work just isn't done yet, that's a gap, and it has an open issue.

A feature counts as supported once an E2E test in a required CI job shows its effect in the app. A unit test of the code behind it isn't enough, and neither is an E2E test that only checks that a call doesn't throw.

## API

| Method on `browser.<framework>`                     | Services                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `execute(script, ...args)`                          | All                                                             |
| `mock(target)`                                      | All                                                             |
| `clearAllMocks`, `resetAllMocks`, `restoreAllMocks` | All                                                             |
| `isMockFunction`                                    | All                                                             |
| `triggerDeeplink(url)`                              | All                                                             |
| `switchWindow(label)`, `listWindows()`              | Desktop                                                         |
| `switchContext(context)`, `listContexts()`          | Mobile                                                          |
| `emitEvent(...)`                                    | Those whose framework has an event bus that a test can reach    |
| `mockAll(target)`                                   | Those that mock functions on objects: Electron and React Native |

[`test/service-api-parity.spec.ts`](../../test/service-api-parity.spec.ts) compares the method names in the services' types and lists the exceptions, with an issue for each gap. It can't see options, behaviour or tests.

A gap in one service isn't a pattern to copy. Electron follows the active window instead of offering `switchWindow` and `listWindows`, Dioxus's embedded driver can't switch windows ([#722](https://github.com/webdriverio/desktop-mobile/issues/722)), Electrobun's methods throw on the multiremote root ([#877](https://github.com/webdriverio/desktop-mobile/issues/877)), and the mobile services have no multiremote ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)). A new service implements all of these.

## Features

### Execute

`execute(script, ...args)` runs a function or a string in the app, with the framework's API as the function's first argument, and returns its result.

Flutter is the exception. An app holds no JavaScript and Dart can't replace code at runtime, so `execute(name, ...args)` calls a handler that the app has registered by that name.

### Mocking

Every service has the same Vitest-like mocks: an inner mock in the app and an outer mock in the test process. See [mock-architecture](./mock-architecture.md). Only the way the inner mock gets into the app differs:

- **Tier 1, injected:** the service can run JavaScript where the target lives, so it replaces the function itself and the code under test doesn't change. All the desktop services and React Native work this way.
- **Tier 2, cooperative:** the service can't replace the function, so the app routes it through a package that can. Flutter works this way, with `wdio_flutter`. Its mocks return fixed values, since a JavaScript implementation can't run in the app.

To choose, ask whether the service can replace the target by running code in the app. If it can, use Tier 1. The API is the same either way, except that a Tier 2 service leaves out methods that need JavaScript in the app, such as `mockImplementation`.

- `clearAllMocks`, `resetAllMocks` and `restoreAllMocks` take an optional `target` to limit them to matching mocks.
- `resetMocks` and `restoreMocks` run the matching method before a test's first `beforeEach`, so mocks that its `beforeEach` hooks set up are kept. Each of the options, `clearMocks` included, clears call history before the test itself. `MockCleanup` in `@wdio/native-utils` does the timing.

### Deeplinks

`triggerDeeplink(url)` opens a custom-protocol URL so that the app's own handler receives it, unchanged.

- **Desktop:** rejects malformed URLs, and `http`, `https` and `file` ones. Opens the rest through the OS (`rundll32`, `open` or `gio open`), with the helpers in `@wdio/native-core`, unless the service has a way to deliver it inside the app, as Tauri does.
- **Mobile:** Appium's `mobile: deepLink`, falling back to `am start` on Android, with the helper in `@wdio/native-mobile-core`.

### Windows and contexts

- **Desktop:** `listWindows()` returns the labels of the open windows, including those opened or closed since the session started. `switchWindow(label)` moves the session to one, for `execute` and new mocks as well as element commands. An existing mock stays in the window it was created in. A service that attaches over CDP maps its page targets to labels.
- **Mobile:** `listContexts()` and `switchContext()` do the same for Appium's contexts, `NATIVE_APP` and `WEBVIEW_*`.

These names are the one deliberate difference between desktop and mobile.

### Log capture

`captureBackendLogs` and `captureFrontendLogs` forward the app's logs to WebdriverIO's, each with its own level option: `backendLogLevel` and `frontendLogLevel`. Electron has the same options under its own names, such as `captureMainProcessLogs` and `captureRendererLogs`; a new service uses the standard ones.

- **Desktop:** the backend is the app's native or main process, and the frontend is the webview's console.
- **Mobile:** the backend is the device log (`logcat` or `syslog`), collected after each test so that lines belong to the test that caused them. The frontend is the JavaScript console, where there is one.

### Browser mode

Desktop only. With `mode: 'browser'`, the service tests the app's frontend in Chrome against a dev server at `devServerUrl`, with mocks for the framework's API and no app binary or driver. `devServer` starts and stops the server.

### Standalone sessions

Each service exports `create<Framework>Capabilities`, `startWdioSession` and `cleanupWdioSession`, for use without the testrunner.

- `startWdioSession(capabilities, globalOptions?)` takes one capabilities object, and the options that a config would give the service. The second argument also takes `connectionRetryTimeout`, and Appium's address on mobile.
- Options in the capabilities override the global ones, as in the testrunner. `standaloneServiceOptions()` in `@wdio/native-utils` merges them.
- The desktop capability builders take one object of per-capability options. The mobile ones take `(platformName, options?)`.

### Multiremote and parallel workers

These are separate features, and a service needs both.

- **Parallel workers:** each worker gets its own port, driver or device, so that several workers can run at once. Desktop services allocate ports with `PortManager`, and mobile services claim devices with `DeviceManager`.
- **Multiremote:** one worker drives several instances of the app. Each instance has its own connection, mocks, windows and options, so changing one leaves the others alone. On mobile, that also takes a device for each instance.

On the multiremote root:

- a method runs on every instance, and one that returns a value returns an array in instance order
- `isMockFunction()` is the exception: it returns one boolean, which is `true` for a target mocked on any instance
- an error names the instances that failed
- `mock()` and `mockAll()` throw, because one mock can't stand for several apps

`normaliseInstanceCaps`, `forEachInstance` and `runOnEachInstance` in `@wdio/native-core` handle the capability shapes and the fan-out.

### Headless and CI

Every service runs in CI on each platform it supports. Only Linux needs a display, and WebdriverIO v10 provides it, not the service: its display server starts Weston or Xvfb before `onPrepare`, so the drivers and apps that a launcher starts inherit it.

- An app that doesn't start under Weston needs X11. Electrobun's service forces it.
- The Tauri and Dioxus E2E suites run on Xvfb, so their configs use `webkitDisplayServer` from [`e2e/lib/display.ts`](../../e2e/lib/display.ts).
- A mobile service needs no display, so its E2E config sets `displayServerEnabled: false`.
- Standalone sessions skip the testrunner, so they start the display themselves with `startDisplayDaemonFromConfig` from `@wdio/display-server`.
- On WebdriverIO v9 the display covers only the workers, so anyone using a service whose launcher starts the app or driver runs WebdriverIO under `xvfb-run`.

### Options

An option that another service already has keeps its name: `appBinaryPath`, `appArgs`, `env`, `mode`, `devServerUrl`, `captureBackendLogs`. Every option in a service's types does something in that service, and a capability's options override the service-level ones, for each instance too.

### Setup

The user configures as little as the framework allows. By default, the service allocates ports, matches driver versions to the app and checks the machine's setup, with an option to turn off anything that someone might do themselves. Installing a tool on the user's machine is opt-in, and skipped if the tool is already there. Starting a development server is opt-in too, since many people run their own. When something is missing from the machine, the service says so before the session starts, and says how to fix it.

- **On by default:** Electron's Chromedriver matching, Tauri's Edge WebDriver download and the preflight doctor on mobile.
- **Opt-in:** `autoInstallDriver` for Appium drivers, `autoInstallTauriDriver`, browser mode's `devServer`, and `manageMetro` in React Native.

## Features that depend on the framework

- **Events:** `emitEvent` matches the other services' version if the framework has an event bus. Dioxus has none.
- **Finding the app binary:** `appBinaryPath` is standard. Finding the binary without it makes sense only if the framework has one build tool with a stable output folder, as asking is better than guessing wrong. See [binary-discovery](./binary-discovery.md).
- **Finding elements on mobile:** a framework with native widgets, such as React Native, works with `browser.$` as it is. One that draws its own, such as Flutter, needs its own finders.
- **Specific to one framework:** Electron's class mocks, fuses and AppArmor handling, Tauri's CrabNebula provider, and the Dioxus bridge. Build an equivalent only if the framework has the same concept.

## Not service features

Visual testing and video recording come from other packages, such as `@wdio/visual-service` and `wdio-video-reporter`. They work with any WebdriverIO session, so a service's docs can show them, but the service has nothing to build.
