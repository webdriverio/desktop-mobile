# Plumbing: Mobile

For apps on Android and iOS, which Appium starts and drives. The service doesn't start the app or a driver, and nothing depends on the machine that runs the tests: take the platform from the capabilities, never from `process.platform`.

`@wdio/native-mobile-core` has everything that isn't specific to a framework. Your service adds:

| You write | Notes |
| --- | --- |
| `launcher.ts` | Extends `MobileBaseLauncher`. Flutter's is the shortest example |
| `service.ts` | The channel into the app, and `browser.<framework>` |
| `capabilities.ts` | The Appium driver for each platform, through `prepareMobileCapability()` |
| `session.ts` | Calls `createMobileSession()` |
| Finders | Only if the framework draws its own widgets |

Use the shared contexts, deeplinks, device logs, driver installation and doctor as they are. If one doesn't fit, change it there, so that the other services get the fix too.

`packages/react-native-service` and `packages/flutter-service` are the examples. Their open issues list what's unfinished: standalone sessions ([#445](https://github.com/webdriverio/desktop-mobile/issues/445)), multiremote ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)), deeplinks ([#457](https://github.com/webdriverio/desktop-mobile/issues/457)) and parallel workers ([#1349](https://github.com/webdriverio/desktop-mobile/issues/1349)). Check each one before you copy the code it's about.

[ROADMAP.md](../../../ROADMAP.md) plans a generic mobile service that new ones will extend. Once it exists, start from that instead.

## With Appium

- The user's config lists `services: ['appium', '<framework>']`, and `@wdio/appium-service` runs the server. It belongs in `e2e/package.json`, not in your service's dependencies.
- Declare the drivers your service needs in `requiredDrivers()`. Their versions are in `versionMatrix.ts`, which has to match `e2e/package.json`.
- The Appium driver packages in `e2e/package.json` look unused, but Appium finds its drivers through them.
- Standalone sessions use an Appium server that the user is already running.
- Ports are easy to clash on: the Appium drivers use many of their own. Check their ranges before you choose one.

## The channel into the app

Appium drives the UI. `execute` and `mock` need a channel of their own, and it usually exists only in a debug build, so the fixture and the docs need one too.

| | React Native | Flutter | An app in a webview |
| --- | --- | --- | --- |
| Channel | CDP to Hermes, through Metro | The Dart VM Service | Appium's `WEBVIEW_*` context |
| Mocks | Tier 1 | Tier 2, with the `wdio_flutter` package | Tier 1 |
| On Android | `adb reverse`, so the app reaches Metro | `adb forward`, so the service reaches the app | Chromedriver has to match the webview's version |

In every case:

- **Connect to this worker's own app.** With two devices, a shared server lists both apps, and a device's log or port can belong to another worker. Match on the device, and pass its ID to every `adb` command.
- **Connect when it's first needed.** The app registers a while after it starts. Try early, but only warn if it fails, and share one attempt between calls made at the same time.
- **Expect to lose the connection.** An app in the background drops it, and a restarted app gets a new address. Check that it's alive before each use, then reconnect, and set up mocks and log listeners again.

### React Native

- **Hermes can't evaluate `async` code,** so scripts are synchronous, and so are the functions users pass.
- **Metro checks the `Origin` header,** so send its own address.
- **A reload leaves the old target in the list** for a while. The newest is last.
- **Both architectures count.** The new one registers later than the old one, and CI tests both.

### Flutter

- **Dart can't replace a function while the app runs,** so the app registers handlers for `execute`, and routes the functions it wants mocked through `wdio_flutter`. The service calls them through service extensions, with JSON arguments. Only the inner mock differs. The outer mock works as in the other services.
- **appium-flutter-driver has its own connection** to the VM Service, for finding widgets in the `FLUTTER` context. Open a second one for `execute` and `mock`.
- **That context supports few commands.** Native ones, such as reading the device log, have to run in `NATIVE_APP`. Switch back afterwards.
- **`getText` differs by platform,** so return the same thing on both.

### An app in a webview

The scripts run where the app's own functions are, through the ordinary `browser.execute()`, so no other connection is needed. No service here does this yet, so test it in the spike.

## Logs

Collect the device log in `afterTest`, so that lines belong to the test that caused them: `getLogs` returns everything since the last call. Test hooks don't run in standalone sessions, so say in the docs that device logs aren't collected there.

The JavaScript console needs a listener on the channel. Add it again after every reconnection, or it goes quiet with no error.
