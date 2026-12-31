# @wdio/react-native-service

WebdriverIO service for testing [React Native](https://reactnative.dev) apps on Android and iOS.

Finding and tapping elements goes through Appium, with UiAutomator2 on Android and XCUITest on iOS. `execute` and `mock` run in the app's Hermes JavaScript runtime, which the service reaches over the Chrome DevTools Protocol through Metro's inspector proxy.

> **Status: 1.0.0-next.** Some options don't work as described yet ([#941](https://github.com/webdriverio/desktop-mobile/issues/941)), and multiremote isn't supported ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)). `execute` and `mock` need a debug build with Metro running; see [Build Requirements](#build-requirements).

## Installation

The service runs alongside `@wdio/appium-service`, which starts Appium:

```sh
npm install --save-dev @wdio/react-native-service @wdio/appium-service
```

To use the service without the test runner, through `startWdioSession()`, also install `webdriverio`:

```sh
npm install --save-dev @wdio/react-native-service webdriverio
```

## Quick Start

```ts
// wdio.conf.ts
import type { ReactNativeCapabilities } from '@wdio/react-native-service';

export const config = {
  services: ['appium', ['@wdio/react-native-service', { captureFrontendLogs: true }]],
  capabilities: [
    {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:deviceName': 'emulator-5554',
      'appium:app': '/path/to/app-debug.apk',
    } satisfies ReactNativeCapabilities,
  ],
  // ...framework and reporter config
};
```

```ts
// a spec
it('should run code in the app', async () => {
  const inHermes = await browser.reactNative.execute((rn) => typeof rn.HermesInternal !== 'undefined');
  expect(inHermes).toBe(true);
});

it('should mock a function', async () => {
  const greet = await browser.reactNative.mock('MyModule.greet');
  await greet.mockReturnValue('Hello, mock!');
  const result = await browser.reactNative.execute(() => globalThis.MyModule.greet('world'));
  expect(result).toBe('Hello, mock!');
});
```

## Build Requirements

`execute` and `mock` need the Hermes inspector, which React Native includes only when `HERMES_ENABLE_DEBUGGER` is set. Debug builds set it:

- Android: `cd android && ./gradlew assembleDebug`
- iOS: `cd ios && xcodebuild -workspace App.xcworkspace -scheme App -configuration Debug -sdk iphonesimulator`

They also need Metro running, so that Hermes shows up on its inspector proxy. Start it yourself with `npx react-native start`, or set `manageMetro: true` to have the service start it, wait for it and stop it afterwards. `prebundle: true` also builds the bundle before the first test, so the first `execute` doesn't wait for it.

Finding and tapping elements works with any build.

## Capabilities

The service takes the standard [Appium capabilities](https://appium.io/docs/en/latest/guides/caps/), and adds `wdio:reactNativeServiceOptions` for per-capability service options.

| Capability                       | Type                           | Description                                 |
| -------------------------------- | ------------------------------ | ------------------------------------------- |
| `platformName`                   | `'Android' \| 'iOS'`           | Required                                    |
| `appium:automationName`          | `'UiAutomator2' \| 'XCUITest'` | Defaults to the platform's driver           |
| `appium:deviceName`              | `string`                       | The device or emulator name                 |
| `appium:udid`                    | `string`                       | The device's serial (Android) or UDID (iOS) |
| `appium:app`                     | `string`                       | The built `.apk` or `.app`                  |
| `appium:noReset`                 | `boolean`                      | Keep the app's state between sessions       |
| `wdio:reactNativeServiceOptions` | `ReactNativeServiceOptions`    | Service options for this capability         |

## Service Options

```ts
interface ReactNativeServiceOptions {
  platform?: 'Android' | 'iOS'; // defaults to the capability's platformName

  // Metro's inspector proxy
  metroHost?: string; // default: 'localhost'
  metroPort?: number; // default: 8081

  // Have the service run Metro
  manageMetro?: boolean; // default: false
  metroProjectRoot?: string; // where to run `react-native start`; default: the working directory
  prebundle?: boolean; // build the bundle before the first test; default: false

  // Setup checks and automation
  autoInstallDriver?: boolean; // install uiautomator2 or xcuitest if it's missing; default: false
  doctor?: boolean | { strict?: boolean }; // check the setup before the run; default: true

  // Sets appium:app when the capability doesn't
  appBinaryPath?: string;

  // One device per parallel worker
  devices?: Array<{ udid?: string; avd?: string; iOSUdid?: string }>;

  // Log capture
  captureBackendLogs?: boolean; // the device's logcat or syslog
  captureFrontendLogs?: boolean; // the app's console
  backendLogLevel?: 'trace' | 'debug' | 'info' | 'warn' | 'error'; // default: 'info'
  frontendLogLevel?: 'trace' | 'debug' | 'info' | 'warn' | 'error'; // default: 'info'

  // Clear, reset or restore every mock before each test
  clearMocks?: boolean;
  resetMocks?: boolean;
  restoreMocks?: boolean;
}
```

To limit `clearMocks`, `resetMocks` or `restoreMocks` to some mocks, call `browser.reactNative.clearAllMocks(target)`, `resetAllMocks(target)` or `restoreAllMocks(target)` in a `beforeEach` hook instead.

These don't work as described yet ([#941](https://github.com/webdriverio/desktop-mobile/issues/941)):

- `devices` set in a capability is ignored; set it on the service.
- `backendLogLevel` can't filter device logs, because Appium gives every line the level `ALL`. `'warn'` or higher drops every line, and anything lower keeps every line.
- `captureBackendLogs` does nothing in a standalone session.
- The `platform` option can't override the capability's `platformName`; set `platformName` instead.

### Setup Checks and Automation

Each of these applies only what you haven't set yourself.

- **`manageMetro`** starts and stops Metro for the run; see [Build Requirements](#build-requirements).
- **`autoInstallDriver: true`** installs the platform's Appium driver, `uiautomator2` or `xcuitest`, if it's missing, at a version that works with your Appium. It's off by default, as CI usually installs drivers itself. It needs `appium`, which `@wdio/appium-service` brings.
- **`doctor`** checks the setup before the run: that `@wdio/appium-service` is in `services`, that Metro answers on its port, and on iOS that the Xcode toolchain is ready. By default it logs what's wrong and carries on. `{ strict: true }` stops the run on an error, and `false` turns the checks off.
- **iOS launch capabilities.** On iOS, the service sets generous `appium:wdaLaunchTimeout` and `appium:simulatorStartupTimeout` values, and `appium:isHeadless` in CI. When you give `appium:deviceName` but no `appium:udid`, it looks up the simulator's UDID, choosing the newest runtime, so Appium doesn't boot a second simulator with the same name. On Android it sets `appium:autoGrantPermissions`.
- **Idle timeout.** The service sets `appium:newCommandTimeout` to 240 seconds, so Appium doesn't end the session while a worker waits for its app to connect to Metro.

## API

### `browser.reactNative.execute(script, ...args)`

Runs a function or a string of code in the app's Hermes runtime and resolves with its result. A function, or a string holding a function's source, receives the runtime's global object, with `HermesInternal` and `nativeModuleProxy` on it, then `args`. It's serialised, so it can't read the test's variables. Any other string runs as a function body and returns the value of a single expression. It reads `args` from `arguments`, as in `browser.execute()`.

```ts
const counter = await browser.reactNative.execute(() => globalThis.__appState__.counter);
```

The code has to be synchronous. An `async` function throws, and a function that returns a promise resolves with the promise's internal state instead of its value.

It throws if Metro's inspector proxy has no Hermes runtime for the app; see [Build Requirements](#build-requirements).

### `browser.reactNative.mock(path)`

Mocks a function in the app's JavaScript, named by its dotted path from the global object, such as `'Analytics.track'`. Resolves with a Vitest-style mock.

```ts
const track = await browser.reactNative.mock('Analytics.track');
await track.mockReturnValue(undefined);

// ...exercise the app...

expect(track.mock.calls).toHaveLength(1);
```

Calling `mock(path)` again returns the same mock, reset: its calls and its implementation are cleared. Set the implementation in `beforeEach`, after `mock()`, rather than in `beforeAll`.

Write each path the same way, without a `globalThis.` prefix. The `*AllMocks` helpers match the path as you wrote it, so a mock created as `'globalThis.Analytics.track'` isn't covered by the target `'Analytics'`.

Only JavaScript functions can be mocked. Code inside a native module, in Java, Kotlin, Objective-C or Swift, can't.

### `browser.reactNative.mockAll(path)`

Mocks every function on the object at a path, and resolves with a map of mocks by name. It resolves with an empty map if the path doesn't resolve or holds no functions.

```ts
const clipboard = await browser.reactNative.mockAll('Clipboard');
await clipboard.getString.mockResolvedValue('mocked');
```

### `clearAllMocks(target?)`, `resetAllMocks(target?)`, `restoreAllMocks(target?)`, `isMockFunction(pathOrFn)`

Clear, reset or restore every mock on `browser.reactNative`, or only those of `target`. A target covers the path and everything under it: `'Analytics'` matches `Analytics.track`, but not `Analytics2.track`. A `*` matches any characters: `'Analytics.track*'` covers `Analytics.track` and `Analytics.trackEvent`. Every other character matches literally. `isMockFunction` checks whether a path is mocked, or whether a value is a mock.

### `browser.reactNative.triggerDeeplink(url)`

Opens a deep link in the app with Appium's `mobile: deepLink`.

```ts
await browser.reactNative.triggerDeeplink('myapp://products/42');
```

### `browser.reactNative.switchContext(name)`, `browser.reactNative.listContexts()`

Switch between Appium contexts, or list them: `NATIVE_APP`, and a `WEBVIEW_*` context for each web view the app shows. To drive a web view as a page, switch to its context:

```ts
await browser.reactNative.switchContext('WEBVIEW_com.myapp');
const title = await browser.getTitle();
await browser.reactNative.switchContext('NATIVE_APP');
```

### `browser.reactNative.emitEvent(name, payload?)`

Emits a `DeviceEventEmitter` event, which runs the app's listeners for it.

```ts
await browser.reactNative.emitEvent('onNetworkChange', { isConnected: false });
```

## Finding Elements

React Native renders native views, so the usual Appium locators work:

| React Native prop    | Locator                                                                          |
| -------------------- | -------------------------------------------------------------------------------- |
| `accessibilityLabel` | `browser.$('~submit')`, on both platforms                                        |
| `testID`             | `browser.$('~submit')` on iOS only. On Android, `~` matches `accessibilityLabel` |
| Text (Android)       | `browser.$('android=new UiSelector().text("Submit")')`                           |
| Class or XPath       | `browser.$('//android.widget.Button')`                                           |

To find an element with `~` on both platforms, set `testID`, and on Android `accessibilityLabel` to the same value. Don't set `accessibilityLabel` on iOS for an element whose text you read, such as a counter: it replaces the element's text there. The [E2E fixture](https://github.com/webdriverio/desktop-mobile/blob/main/fixtures/e2e-apps/react-native/App.tsx) does this.

## Log Capture

Both kinds of capture are off by default:

- `captureBackendLogs` writes the device's logs, logcat on Android and syslog on iOS, to the WebdriverIO log.
- `captureFrontendLogs` writes the app's `console` calls, which needs the Hermes inspector, as `execute` does. `frontendLogLevel` sets the lowest level it writes; `console.log` counts as `info`.

## Parallel Workers

Set `devices` in the service options to give each worker its own device:

```ts
export const config = {
  maxInstances: 2,
  services: [
    'appium',
    ['@wdio/react-native-service', { devices: [{ avd: 'Pixel_8_API_35' }, { avd: 'Pixel_8_API_34' }] }],
  ],
};
```

Each worker takes the next free device. If every device is in use, workers share them. Without `devices`, Appium uses whichever device is connected.

All workers share one Metro, and the service finds each worker's app on it by the device's name. So the devices need different names:

- **iOS simulators:** the simulator's name.
- **Android:** the model and Android version, such as `sdk_gphone64_arm64 - 15 - API 35`. Every emulator of one Android version has the same model, whatever its AVD is called, so give each one a different version.

If two of them have the same name, `execute`, `mock` and `emitEvent` throw an error when Metro lists the app on both. When it lists only one, they can run in the app on the wrong device.

## Standalone Sessions

`startWdioSession()` starts a session without the test runner, and `cleanupWdioSession()` ends it. Start Appium first: a standalone session doesn't start it.

```ts
import { cleanupWdioSession, startWdioSession } from '@wdio/react-native-service';

const browser = await startWdioSession({
  platformName: 'Android',
  'appium:automationName': 'UiAutomator2',
  'appium:app': '/path/to/app-debug.apk',
});
try {
  console.log(await browser.reactNative.execute(() => 'hello'));
} finally {
  await cleanupWdioSession(browser);
}
```

The optional second argument takes the service options, as you'd pass them to the service in a WebdriverIO config, with the `wdio:reactNativeServiceOptions` in the capabilities taking precedence. It also sets how the session connects: the Appium server's `hostname`, `port`, `path` and `protocol` (`localhost:4723/` by default), and `connectionRetryTimeout`. `clearMocks`, `resetMocks` and `restoreMocks` have no effect in a standalone session, which runs no tests, so call `browser.reactNative.clearAllMocks()` and the like yourself.

## Known Limitations

- `execute`, `mock` and frontend log capture need a debug build with Metro running.
- Only JavaScript functions can be mocked, not code inside native modules.
- Multiremote isn't supported yet, so `browser.reactNative` throws in a multiremote run ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)).
- Some options don't work as described yet; see [Service Options](#service-options).

## License

MIT
