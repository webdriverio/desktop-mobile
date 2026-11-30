# Roadmap

The services this project ships, what's planned next, and the frameworks we're evaluating. Target dates are aspirational, not commitments. GitHub stars, a rough measure of each ecosystem's size, are as of November 2026.

## Released

| Service                                                         | Version    | Platforms                                          | Status                                                                                                                                                                      |
| --------------------------------------------------------------- | ---------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@wdio/electron-service`](./packages/electron-service)         | 11.x       | Windows, macOS, Linux                              | Stable                                                                                                                                                                      |
| [`@wdio/tauri-service`](./packages/tauri-service)               | 2.x        | Windows, macOS, Linux                              | Stable                                                                                                                                                                      |
| [`@wdio/dioxus-service`](./packages/dioxus-service)             | 2.x        | Windows, macOS, Linux                              | Stable                                                                                                                                                                      |
| [`@wdio/react-native-service`](./packages/react-native-service) | 1.0.0-next | Android, iOS                                       | Prerelease, on the `next` dist-tag                                                                                                                                          |
| [`@wdio/flutter-service`](./packages/flutter-service)           | 1.0.0-next | Android, iOS                                       | Prerelease, on the `next` dist-tag                                                                                                                                          |
| [`@wdio/electrobun-service`](./packages/electrobun-service)     | 0.4.x      | macOS (CEF), Windows (WebView2), Linux (WebKitGTK) | Experimental. Multiremote and deeplinks on macOS are blocked upstream ([#320](https://github.com/webdriverio/desktop-mobile/issues/320)); it reaches 1.0 when they're fixed |

## Current Focus

- **Tauri and Dioxus:** [open issues](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aopen+label%3Ascope%3Atauri%2Cscope%3Adioxus), mostly in the embedded WebDriver servers, come before new services.
- **React Native and Flutter 1.0**, targeted for Q2 2027, including multiremote across devices ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)).

## Planned

| Service                                         | GitHub stars                   | Target                 | Platforms             | Approach                                                                                                                                                                                                                                                                                |
| ----------------------------------------------- | ------------------------------ | ---------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generic mobile service (`@wdio/mobile-service`) | —                              | Q2 2027                | Android, iOS          | Turns `@wdio/native-mobile-core` into a service for any app Appium can drive, such as plain native, NativeScript or MAUI apps. React Native and Flutter become extensions that add only their `execute` and `mock`. See the [design spec](./docs/design/mobile-service-convergence.md). |
| Capacitor                                       | ~17k (Ionic ~53k)              | Q3 2027                | Android, iOS          | Extends the generic mobile service with Appium's WebView context switching. Covers Ionic apps, and Cordova's replacement.                                                                                                                                                               |
| Neutralino                                      | ~8.7k                          | Q4 2027                | Windows, macOS, Linux | A lightweight Electron alternative. Drive its system webview over CDP, through the devtools endpoint `--enable-inspector` opens.                                                                                                                                                        |
| Dioxus Mobile                                   | ~40k (Dioxus)                  | Q1 2028 (experimental) | Android, iOS          | Builds on the generic mobile service and the Dioxus service. Dioxus's mobile support is still early.                                                                                                                                                                                    |
| React Native Desktop                            | ~17k (Windows) / ~4.4k (macOS) | Q2 2028                | Windows, macOS        | Builds on the React Native service. Less mature, and less in demand, than React Native on mobile.                                                                                                                                                                                       |

## Under Evaluation

### Tauri Mobile

Tauri apps on Android and iOS run in the system WebView, which Appium can drive through context switching; Tauri's own E2E suite does this on Android. A service would combine the generic mobile service with the Tauri service's in-app APIs.

### Native-Rendering Frameworks

These frameworks draw their own UI instead of rendering HTML in a webview, so there's no DOM for WebDriver to drive. A service would need its own driver, most likely one embedded in the app like the Tauri and Dioxus ones, serving WebDriver over the framework's widget or accessibility tree. Each needs a spike to show that works before it's scheduled.

| Framework | GitHub stars                 | Automation surface                                                 | Notes                                                                                                                                                                                                                                                                                                                                           |
| --------- | ---------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GPUI**  | ~96k (Zed) / ~22k (GPUI Kit) | None found yet                                                     | Zed's UI framework. Discord [is rebuilding](https://www.windowslatest.com/2026/11/05/discord-is-killing-its-electron-app-that-can-eat-4gb-of-ram-on-windows-11-and-the-rust-rebuild-uses-just-290mb/) its desktop client on its own GPUI fork, which isn't public. A spike would start from [GPUI Kit](https://github.com/longbridge/gpui-kit). |
| **Slint** | ~25k                         | A system-testing protocol, behind a `system-testing` build feature | A driver could speak Slint's protocol instead of reading the widget tree.                                                                                                                                                                                                                                                                       |
| **egui**  | ~33k                         | An AccessKit tree, which `egui_kittest` tests against              | A driver could find widgets by the roles and names screen readers use.                                                                                                                                                                                                                                                                          |
| **iced**  | ~32k                         | No accessibility tree upstream yet                                 | Needs the most investigation.                                                                                                                                                                                                                                                                                                                   |

## Not Planned

| Framework          | Why                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NW.js              | Declining, and overlaps with Electron.                                                                                                                                                                           |
| Cordova / PhoneGap | Deprecated, and replaced by Capacitor.                                                                                                                                                                           |
| Qt / QML           | Native rendering. Revisit if the [native-rendering evaluation](#native-rendering-frameworks) finds an approach that carries over.                                                                                |
| .NET MAUI          | Native UI needs no framework-specific service: the generic mobile service will drive MAUI apps through Appium. A MAUI app is its E2E fixture ([#508](https://github.com/webdriverio/desktop-mobile/issues/508)). |
| Blazor             | Plain web apps need no service. Blazor Hybrid's WebView can be driven on Android and iOS with a matching Chromedriver, but not reliably on Windows.                                                              |
| Wails              | A Go webview framework with no established automation approach.                                                                                                                                                  |

## How We Prioritise

We weigh demand (user requests and ecosystem size), whether a framework has drivers and tooling to build on, how much existing service code carries over, and the maintenance a new service adds.

To suggest a framework or a change in priority, open a [GitHub Discussion](https://github.com/webdriverio/desktop-mobile/discussions) with your use case and, if you know it, a technical approach. Say whether you'd help build it.
