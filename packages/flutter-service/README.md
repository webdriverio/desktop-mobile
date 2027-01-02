# @wdio/flutter-service

WebdriverIO service for testing [Flutter](https://flutter.dev) apps on Android and iOS.

Flutter draws its own widgets rather than using native views, so finding and tapping them goes through [appium-flutter-driver](https://github.com/appium/appium-flutter-driver), in Appium's `FLUTTER` context. `execute` and `mock` reach the app's Dart code over the [Dart VM Service](https://github.com/dart-lang/sdk/blob/main/runtime/vm/service/service.md).

Dart can't replace a function at runtime, so the app takes part: it adds the [`wdio_flutter`](../flutter-bridge) package, routes the functions you want to mock through its registry, and registers the handlers `execute` calls.

> **Status: 1.0.0-next.** Some options don't work as described yet ([#941](https://github.com/webdriverio/desktop-mobile/issues/941), [#942](https://github.com/webdriverio/desktop-mobile/issues/942)), and multiremote isn't supported ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)). `execute` and `mock` need a debug or profile build; see [Build Requirements](#build-requirements).

## Installation

The service runs alongside `@wdio/appium-service`, which starts Appium:

```sh
npm install --save-dev @wdio/flutter-service @wdio/appium-service
```

To use the service without the test runner, through `startWdioSession()`, also install `webdriverio`:

```sh
npm install --save-dev @wdio/flutter-service webdriverio
```

Finding and tapping widgets needs the Appium Flutter driver, version 3.8.0 or later:

```sh
appium driver install --source=npm appium-flutter-driver
```

## Quick Start

```ts
// wdio.conf.ts
import type { FlutterCapabilities } from '@wdio/flutter-service';

export const config = {
  services: ['appium', '@wdio/flutter-service'],
  capabilities: [
    {
      platformName: 'Android',
      'appium:automationName': 'Flutter',
      'appium:deviceName': 'emulator-5554',
      'appium:app': '/path/to/app-debug.apk',
    } satisfies FlutterCapabilities,
  ],
  // ...framework and reporter config
};
```

```ts
// a spec
it('should call a Dart handler', async () => {
  // The app registered it with wdioHandlers.register('add', (int a, int b) => a + b)
  const sum = await browser.flutter.execute<number>('add', 2, 3);
  expect(sum).toBe(5);
});

it('should tap a widget by its key and read its text', async () => {
  await browser.flutter.byValueKey('increment').tap();
  expect(await browser.flutter.byValueKey('counter').getText()).toBe('1');
});

it('should mock a function the app routes through wdio_flutter', async () => {
  const greet = await browser.flutter.mock('GreetingService.greet');
  await greet.mockReturnValue('Hello, mock!');
  // ...exercise the app...
  await greet.update();
  expect(greet.mock.calls).toHaveLength(1);
});
```

## Build Requirements

`execute` and `mock` need the Dart VM Service, which debug and profile builds expose and release builds don't:

- Android: `flutter build apk --debug`
- iOS simulator: `flutter build ios --debug --simulator`

The app also has to enable the Flutter driver extension, and then `wdio_flutter`, before `runApp()`:

```dart
import 'package:flutter_driver/driver_extension.dart';
import 'package:wdio_flutter/wdio_flutter.dart';

void main() {
  enableFlutterDriverExtension();
  enableWdioMocking();
  runApp(const MyApp());
}
```

`wdio_flutter` isn't on pub.dev yet ([#479](https://github.com/webdriverio/desktop-mobile/issues/479)), so add it from this repository; its [README](../flutter-bridge/README.md) shows how.

The service connects to the VM Service on a port it chooses: the launcher gives each worker a free port as `appium:dartVmServicePort`, and appium-flutter-driver starts the app on it. To choose the port yourself, set `appium:dartVmServicePort` in the capability. The driver needs 3.7.1 or later on iOS, and 3.8.0 or later on Android, to start the app on that port.

## Capabilities

The service takes the standard [Appium capabilities](https://appium.io/docs/en/latest/guides/caps/), and adds `wdio:flutterServiceOptions` for per-capability service options.

| Capability                   | Type                    | Description                                 |
| ---------------------------- | ----------------------- | ------------------------------------------- |
| `platformName`               | `'Android' \| 'iOS'`    | Required                                    |
| `appium:automationName`      | `'Flutter'`             | appium-flutter-driver, on both platforms    |
| `appium:deviceName`          | `string`                | The device or emulator name                 |
| `appium:udid`                | `string`                | The device's serial (Android) or UDID (iOS) |
| `appium:app`                 | `string`                | The built `.apk` or `.app`                  |
| `appium:dartVmServicePort`   | `number`                | The VM Service port; the launcher sets one  |
| `wdio:flutterServiceOptions` | `FlutterServiceOptions` | Service options for this capability         |

## Service Options

```ts
interface FlutterServiceOptions {
  platform?: 'Android' | 'iOS'; // defaults to the capability's platformName

  // Setup checks and automation
  autoInstallDriver?: boolean; // install appium-flutter-driver if it's missing; default: false
  doctor?: boolean | { strict?: boolean }; // check the setup before the run; default: true

  // Sets appium:app when the capability doesn't
  appBinaryPath?: string;

  // One device per parallel worker
  devices?: Array<{ udid?: string; avd?: string; iOSUdid?: string }>;

  // Log capture: the device's logcat or syslog
  captureBackendLogs?: boolean;

  // Clean up every mock: clear calls before each test, or reset or restore before its beforeEach hooks
  clearMocks?: boolean;
  resetMocks?: boolean;
  restoreMocks?: boolean;
}
```

Mocks that a `beforeEach` hook sets up are kept for the test, with their calls cleared before it starts. With `resetMocks` or `restoreMocks`, mocks set up in `before` are cleaned up before the first `beforeEach`.

To limit `clearMocks`, `resetMocks` or `restoreMocks` to some mocks, call `browser.flutter.clearAllMocks(target)`, `resetAllMocks(target)` or `restoreAllMocks(target)` in a `beforeEach` hook instead.

These don't work as described yet:

- `devices` set in a capability is ignored; set it on the service ([#941](https://github.com/webdriverio/desktop-mobile/issues/941)).
- `captureBackendLogs` writes every line at `debug`, so with WebdriverIO's default `logLevel: 'info'` nothing shows. Set `logLevel: 'debug'` to see the device's logs. It also does nothing in a standalone session ([#941](https://github.com/webdriverio/desktop-mobile/issues/941)).
- The `platform` option can't override the capability's `platformName`; set `platformName` instead ([#941](https://github.com/webdriverio/desktop-mobile/issues/941)).
- `captureFrontendLogs`, `frontendLogLevel` and `backendLogLevel` are accepted but do nothing, and the `vmServicePort` and `vmServiceHost` options are mostly ignored; set `appium:dartVmServicePort` instead ([#941](https://github.com/webdriverio/desktop-mobile/issues/941), [#942](https://github.com/webdriverio/desktop-mobile/issues/942)).

### Setup Checks and Automation

Each of these applies only what you haven't set yourself.

- **`autoInstallDriver: true`** installs appium-flutter-driver if it's missing, at a version that works with your Appium. It's off by default, as CI usually installs drivers itself.
- **`doctor`** checks the setup before the run: that `@wdio/appium-service` is in `services`, that `flutter` is on the `PATH`, that appium-flutter-driver is 3.8.0 or later on Android, and on iOS that the Xcode toolchain is ready. By default it logs what's wrong and carries on. `{ strict: true }` stops the run on an error, and `false` turns the checks off.
- **iOS launch capabilities.** On iOS, the service sets generous `appium:wdaLaunchTimeout` and `appium:simulatorStartupTimeout` values, and `appium:isHeadless` in CI. When you give `appium:deviceName` but no `appium:udid`, it looks up the simulator's UDID, choosing the newest runtime, so Appium doesn't boot a second simulator with the same name. On Android it sets `appium:autoGrantPermissions`.

## API

### `browser.flutter.execute(name, ...args)`

Calls a Dart handler the app registered with `wdio_flutter`, by name, with the arguments you pass, and resolves with its result. Passing a function or symbol as an argument throws, as neither can be sent to the app. Unlike the JavaScript services' `execute`, it doesn't run code you pass in, so register a handler for each thing you want a test to do:

```dart
// in the app, next to enableWdioMocking()
wdioHandlers.register('readCounter', () => counter);
wdioHandlers.register('add', (int a, int b) => a + b);
```

```ts
const count = await browser.flutter.execute<number>('readCounter');
```

A name with no handler throws an error that lists the registered handlers. `execute` never runs the name as Dart, even with `flutter attach`.

### `browser.flutter.mock(target)`

Mocks a function the app routes through `wdio_flutter`'s registry, by the target name the app gave it. Resolves with a Vitest-style mock. Call `update()` to copy the calls from the app before you check them.

```ts
const track = await browser.flutter.mock('Analytics.track');
await track.mockReturnValue(null);
// ...exercise the app...
await track.update();
expect(track.mock.calls).toHaveLength(1);
```

Calling `mock(target)` again returns the same mock, reset: its calls and its stubbed value are cleared. Set the return value in `beforeEach`, after `mock()`, rather than in `beforeAll`.

- You can mock only the functions the app routes through the registry, not any function in the app.
- There's no `mockImplementation`, `mockImplementationOnce`, `withImplementation` or `mockReturnThis`, because a mock's result is sent to the app as JSON. Use `mockReturnValue`, `mockResolvedValue` or `mockRejectedValue` with values that convert to JSON. For a result that depends on the arguments, register an `execute` handler that swaps in a fake inside the app.
- Call arguments and real return values come back as JSON. A value that doesn't convert, such as an instance of your own class, comes back as its `toString()`.

### `clearAllMocks(target?)`, `resetAllMocks(target?)`, `restoreAllMocks(target?)`, `isMockFunction(targetOrFn)`

Clear, reset or restore every mock on `browser.flutter`, or only those of `target`. A target covers the name and everything under it: `'Analytics'` matches `Analytics` and `Analytics.track`, but not `Analytics2`. A `*` matches any characters: `'Analytics.track*'` covers `Analytics.track` and `Analytics.trackEvent`. Every other character matches literally. `isMockFunction` checks whether a target is mocked, or whether a value is a mock.

### `browser.flutter.triggerDeeplink(url)`

Switches to the `NATIVE_APP` context and opens a deep link in the app with Appium's `mobile: deepLink`.

### `browser.flutter.switchContext(context)`, `browser.flutter.listContexts()`

Switch between Appium contexts, or list them: `NATIVE_APP`, `FLUTTER`, and a `WEBVIEW_*` context for each web view.

### `browser.flutter.emitEvent(name, payload?)`

Sends an event to the app through `wdio_flutter`. The app receives it on `wdioEvents.stream`, for example to navigate or toggle a feature.

```ts
await browser.flutter.emitEvent('navigate', { path: '/profile' });
```

## Finding Widgets

Use the Flutter finders, which switch to the `FLUTTER` context for you:

```ts
await browser.flutter.byValueKey('increment').tap(); // ValueKey('increment')
const text = await browser.flutter.byText('Submit').getText();
```

In the `FLUTTER` context, `browser.$()` also takes [appium-flutter-driver's finders](https://github.com/appium/appium-flutter-driver#finders).

## Parallel Workers

Set `devices` in the service options to give each worker its own device:

```ts
export const config = {
  maxInstances: 2,
  services: ['appium', ['@wdio/flutter-service', { devices: [{ avd: 'Pixel_8_API_35' }, { avd: 'Pixel_7_API_35' }] }]],
};
```

Each worker takes the next free device. If every device is in use, workers share them. Without `devices`, Appium uses whichever device is connected.

## Standalone Sessions

`startWdioSession()` starts a session without the test runner, and `cleanupWdioSession()` ends it. Start Appium first: a standalone session doesn't start it.

```ts
import { cleanupWdioSession, startWdioSession } from '@wdio/flutter-service';

const browser = await startWdioSession({
  platformName: 'Android',
  'appium:automationName': 'Flutter',
  'appium:app': '/path/to/app-debug.apk',
});
try {
  console.log(await browser.flutter.execute('readCounter'));
} finally {
  await cleanupWdioSession(browser);
}
```

The optional second argument takes the service options, as you'd pass them to the service in a WebdriverIO config, with the `wdio:flutterServiceOptions` in the capabilities taking precedence. It also sets how the session connects: the Appium server's `hostname`, `port`, `path` and `protocol` (`localhost:4723/` by default), and `connectionRetryTimeout`. `clearMocks`, `resetMocks` and `restoreMocks` have no effect in a standalone session, which runs no tests, so call `browser.flutter.clearAllMocks()` and the like yourself.

## Known Limitations

- `execute` and `mock` need a debug or profile build, and the app's cooperation through `wdio_flutter`.
- There's no frontend log capture ([#942](https://github.com/webdriverio/desktop-mobile/issues/942)).
- Multiremote isn't supported yet, so `browser.flutter` throws in a multiremote run ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)).
- Some options don't work as described yet; see [Service Options](#service-options).

## License

MIT
