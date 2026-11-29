# Roadmap

This document outlines the released services and the development sequencing for planned ones in the WebdriverIO Desktop & Mobile Testing project.

## Released Services

Published packages, grouped by release maturity. Status reflects the npm dist-tag, not just "exists on npm". The WebdriverIO v10 releases (Electron 11, Tauri 2, Dioxus 2 and Electrobun 0.4) are on the `next` dist-tag until they're cut in Q4 2026.

### ✅ Stable (`latest`)

#### [@wdio/electron-service](./packages/electron-service) — v10.x

**Platforms:** Windows, macOS, Linux\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/electron-service)](https://npmjs.com/package/@wdio/electron-service)

#### [@wdio/tauri-service](./packages/tauri-service) — v1.x

**Platforms:** Windows, macOS, Linux\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/tauri-service)](https://npmjs.com/package/@wdio/tauri-service)

#### [@wdio/dioxus-service](./packages/dioxus-service) — v1.x

**Platforms:** Windows, macOS, Linux (`'embedded'` provider; the `'external'` provider isn't implemented yet)\
**Highlights:** a WebDriver server embedded in the app (the same approach as the Tauri service's default provider); `execute`, mocking, log forwarding, browser mode, multiremote, standalone session.\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/dioxus-service)](https://npmjs.com/package/@wdio/dioxus-service)

### 🚧 Pre-release (`next`, `1.0.0-next.x`)

> Services published on the `next` dist-tag while the remaining features, the API and CI are finished for `1.0`, targeted for Q2 2027.

#### [@wdio/react-native-service](./packages/react-native-service) — v1.0.0-next

**Platforms:** Android, iOS\
**Highlights:** native find/tap via Appium (UiAutomator2 / XCUITest); `execute` + `mock` via Hermes CDP (debug/Metro build); deeplink, context switching, log capture, multiremote/DeviceManager. Established the shared `@wdio/native-mobile-core` mobile scaffold.\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/react-native-service)](https://npmjs.com/package/@wdio/react-native-service)

#### [@wdio/flutter-service](./packages/flutter-service) — v1.0.0-next

**Platforms:** Android, iOS\
**Highlights:** native find/tap via appium-flutter-driver (`FLUTTER` context); `execute` (a Dart expression) + `mock` (the cooperative [`wdio_flutter`](./packages/flutter-bridge) Dart contract) via the Dart VM Service (debug/profile build); deeplink, context switching, log capture, multiremote/DeviceManager. Built on `@wdio/native-mobile-core`.\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/flutter-service)](https://npmjs.com/package/@wdio/flutter-service)

### 🧪 Experimental (`0.x`)

> Feature surface limited by upstream gaps; not yet at parity with the services above.

#### [@wdio/electrobun-service](./packages/electrobun-service) — v0.3.x

**Platforms:** macOS 14+ (CEF), Windows 11+ (WebView2), Linux (WebKitGTK)\
**Highlights:** drives three renderers — **macOS via CEF** (CDP), **Windows via the native WebView2** (Chromium over CDP, no CEF), and **Linux via the native WebKitGTK** (W3C WebDriver, electrobun ≥ 2.0.1, single-window); Windows also runs the multi-window suite that CEF can't on CI.\
**Caveats:** **deeplink on Windows** and **deeplink/multiremote on the macOS CEF path** are upstream-blocked ([#320](https://github.com/webdriverio/desktop-mobile/issues/320)); macOS **WKWebView** has no automation surface, so a self-shipped embedded driver is deferred ([#629](https://github.com/webdriverio/desktop-mobile/issues/629)). Each upstream fix re-enables a feature, graduating toward `1.0` at full parity. See the [package README](./packages/electrobun-service).\
[![npm downloads](https://img.shields.io/npm/dm/@wdio/electrobun-service)](https://npmjs.com/package/@wdio/electrobun-service)

---

## Cross-cutting Capabilities

The roadmap above is scoped to _new framework support_. Capability-level features that apply to existing services are tracked here.

| Capability                    | Status                                                                               | Notes                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| **Visual regression testing** | ✅ Available via [`@wdio/visual-service`](https://webdriver.io/docs/visual-testing/) | See [docs/visual-testing.md](./docs/visual-testing.md) for the wiring + provider notes.                                           |
| **Video recording**           | 🔍 Not yet planned                                                                   | Treated as a separate track. Universally a debugging artefact rather than a regression signal in the test-frameworks we surveyed. |

---

## Shared Mobile Infrastructure

The mobile services (React Native, Flutter, and future Capacitor) share a common Appium layer in `@wdio/native-mobile-core`. Two tracks harden and generalise it.

| Track                              | Status     | Notes                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Zero-config mobile setup**       | 📋 Planned | Chromedriver-style auto-management: opt-in Appium driver install + version matrix, per-worker realm-port allocation, cap-default derivation, and a fail-fast preflight doctor. Shared [#378](https://github.com/webdriverio/desktop-mobile/issues/378) + Flutter [#405](https://github.com/webdriverio/desktop-mobile/issues/405) + React Native [#406](https://github.com/webdriverio/desktop-mobile/issues/406). |
| **Generic `@wdio/mobile-service`** | 📋 Planned | A publishable mobile service for any Appium-drivable app (plain native, NativeScript, MAUI, Capacitor shells): native find/tap, deeplink, context switching, logs, multiremote — without a framework realm. React Native and Flutter converge onto it as thin extensions that add only their JS/Dart `execute`/`mock`. Design: [spec](./docs/design/mobile-service-convergence.md).                                |

Composition stays two-entry — `services: ['appium', '<framework>']`; the shared layer is inherited, not listed separately. See the [design spec](./docs/design/mobile-service-convergence.md) for the full model.

**Sequencing:** the zero-config setup-automation track is in flight now (pre-release hardening of the mobile services). The generic `@wdio/mobile-service` + the React Native / Flutter convergence onto it is targeted **Q2 2027, alongside React Native and Flutter 1.0 and a quarter ahead of Capacitor** — Capacitor is its first consumer and extends it rather than re-implementing the mobile scaffold.

---

## Framework Compatibility Analysis

The table below quantifies the key factors used to prioritise and sequence planned services. GitHub stars serve as a proxy for ecosystem size and developer interest; automation driver maturity indicates how production-ready the underlying test infrastructure is; and pattern reuse scores how much existing service code can be directly leveraged. Stars are approximate as of early 2026.

| Framework                     | Type    | GitHub Stars  | Automation Driver                                                                 | Driver Maturity      | Pattern Reuse vs Existing Services                                                  | Key Dependencies                                             | Relative Integration Complexity |
| ----------------------------- | ------- | ------------- | --------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------- |
| **Electron** _(released)_     | Desktop | ~120k         | Chrome DevTools Protocol (CDP)                                                    | ✅ Proven            | —                                                                                   | Chromium, Node.js                                            | —                               |
| **Tauri** _(released)_        | Desktop | ~100k         | Embedded WebDriver server (default), tauri-driver or CrabNebula                   | ✅ Proven            | —                                                                                   | Wry, Rust toolchain                                          | —                               |
| **Dioxus** _(released)_       | Desktop | ~34k          | Embedded WebDriver server (shared with Tauri)                                     | ✅ Implemented       | High — same embedded-driver approach as the Tauri service                           | Wry maturity, Dioxus desktop stability                       | Low–Medium                      |
| **React Native** _(released)_ | Mobile  | ~121k         | Appium (XCUITest / UiAutomator2)                                                  | ✅ Proven            | Establishes mobile scaffold                                                         | Appium server stability, XCUITest / UiAutomator2             | Medium                          |
| **Flutter** _(released)_      | Mobile  | ~175k         | Appium Flutter Driver                                                             | ✅ Production-ready  | Reuses React Native mobile scaffold                                                 | Appium Flutter Driver maintenance, Dart VM                   | Medium                          |
| **Electrobun** _(released)_   | Desktop | ~11.7k        | Native CDP (port 9222 by convention)                                              | 🟡 Emerging          | Medium — CDP attach patterns from Electron service; no driver process               | Bun runtime, system webviews, OOPIF (per-tab) target routing | Medium                          |
| **Ionic / Capacitor**         | Mobile  | ~52k / ~15k   | Appium WebView context switching                                                  | ✅ Proven            | Reuses mobile scaffold; pure WebView — zero new complexity                          | Appium server, native WebView availability                   | Low                             |
| **Neutralino**                | Desktop | ~7.9k         | System webview → CDP (devtools endpoint)                                          | 🟡 Emerging          | Medium — similar endpoint detection to Electron service                             | System webview (WebView2 / WebKitGTK)                        | Low                             |
| **Dioxus Mobile**             | Mobile  | _(same repo)_ | Cargo Mobile 2 — experimental                                                     | 🔴 Early-stage       | Reuses mobile scaffold + Dioxus desktop learnings                                   | Cargo Mobile 2 maturity, platform bridge stability           | High                            |
| **Tauri Mobile**              | Mobile  | _(same repo)_ | Appium WebView context switching (Tauri's own e2e suite runs this way on Android) | ✅ Proven on Android | High — generic mobile service, plus the Tauri service's JS-side APIs in the webview | Appium server, Android/iOS system WebView                    | Low–Medium                      |
| **React Native Desktop**      | Desktop | _(same repo)_ | Less mature than mobile counterpart                                               | 🟡 Emerging          | Leverages React Native mobile experience                                            | React Native Desktop renderer maturity                       | Medium–High                     |

---

## Where Things Stand

**2026 in review:** Dioxus desktop shipped as planned, Electrobun shipped early as an experimental service (it was planned for Q2 2027), and React Native and Flutter reached prerelease with most of their features. Two things took longer than planned. The Tauri service's embedded driver needed much more work after its release to behave like chromedriver, and the Dioxus service uses the same driver approach, so it needed the same work. Dioxus 1.0 also shipped with gaps that later releases have been filling, so what was meant to be a quick port of the Tauri service took much longer.

**Next:**

| Milestone                                                                                                                                                       | Target                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| WebdriverIO v10 releases cut                                                                                                                                    | Q4 2026                        |
| [Tauri and Dioxus issues](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aopen+label%3Ascope%3Atauri%2Cscope%3Adioxus), mostly the embedded drivers | Ongoing, ahead of new services |
| React Native and Flutter 1.0                                                                                                                                    | Q2 2027                        |

Each planned service below moved back at least one quarter as a result.

---

## Planned Services

Forward sequence, ordered by target window. Targets are aspirational (see the disclaimer at the end).

### Generic Mobile Service — targeted Q2 2027

**Priority:** High — unlocks Capacitor and any native / other-framework app

Promote the shared `@wdio/native-mobile-core` layer into a concrete, publishable `@wdio/mobile-service` for any Appium-drivable app (plain native, NativeScript, MAUI, Capacitor shells), and converge React Native + Flutter onto it as thin extensions that add only their JS/Dart realm. See [Shared Mobile Infrastructure](#shared-mobile-infrastructure) and the [design spec](./docs/design/mobile-service-convergence.md).

### Capacitor Mobile — Q3 2027

**Priority:** Medium — Ionic ecosystem coverage\
**Prerequisite:** extends the generic [`@wdio/mobile-service`](#shared-mobile-infrastructure) base — Capacitor is its first consumer, not a re-implementation of the mobile scaffold.

**Target Platforms:** iOS, Android

**Why Capacitor:**

- Ionic's 1M+ app ecosystem
- Pure WebView pattern (zero new complexity)
- Replaces deprecated Cordova/PhoneGap

**Technical approach:**

- Standard Appium WebView context switching
- appPackage/appActivity capabilities

### Neutralino Desktop — Q4 2027

**Priority:** Low — Niche use case

**Target Platforms:** Windows, macOS, Linux

**Why Neutralino:**

- Extremely lightweight alternative to Electron
- JavaScript ecosystem alignment
- Web-based architecture

**Technical approach:**

- System webview automation via ChromeDriver CDP
- `neutralinojs --enable-inspector` launch integration
- Electron service patterns (devtools endpoint detection)
- Standard WebdriverIO parallelization

### Dioxus Mobile (Experimental) — Q1 2028

**Priority:** Low — Experimental platform

**Target Platforms:** iOS, Android (experimental)

**Why experimental:**

- Dioxus mobile is early-stage
- Reuses established mobile scaffold
- Completes Rust ecosystem coverage

### React Native Desktop — Q2 2028

**Priority:** Low — Desktop expansion

**Target Platforms:** Windows, macOS, Linux

**Why later:**

- Less mature than React Native mobile
- Lower demand vs mobile priorities
- Leverages the React Native mobile experience

## Under Evaluation: Native-Rendering Frameworks

These frameworks draw their own UI instead of rendering HTML in a webview, so there's no DOM for WebDriver to drive and the webview services' approach doesn't carry over. A service would need its own driver, most likely an in-process embedded driver like the Tauri and Dioxus ones, serving WebDriver over the framework's widget or accessibility tree. A spike per framework decides whether that works before any of them is scheduled. Stars are approximate as of November 2026.

| Framework | GitHub Stars                   | Automation Surface                                                                   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------- | ------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **GPUI**  | ~96k (Zed) / ~21.5k (GPUI Kit) | None found yet                                                                       | Zed's UI framework. Discord [is rebuilding](https://www.windowslatest.com/2026/11/05/discord-is-killing-its-electron-app-that-can-eat-4gb-of-ram-on-windows-11-and-the-rust-rebuild-uses-just-290mb/) its desktop client on its own GPUI fork, which isn't public, and still uses the system webview for some embedded content. A spike would start from [GPUI Kit](https://github.com/longbridge/gpui-kit), Longbridge's component framework on GPUI. |
| **Slint** | ~25k                           | System-testing protocol (protobuf over TCP), behind a `system-testing` build feature | A driver could speak Slint's own protocol instead of reading the widget tree.                                                                                                                                                                                                                                                                                                                                                                          |
| **egui**  | ~33k                           | AccessKit tree, which `egui_kittest` tests against                                   | A driver could find widgets by the roles and names screen readers use.                                                                                                                                                                                                                                                                                                                                                                                 |
| **iced**  | ~32k                           | No accessibility tree upstream yet                                                   | Needs the most investigation.                                                                                                                                                                                                                                                                                                                                                                                                                          |

Discord is also replacing React Native on mobile with a shared Rust core and native iOS and Android UIs. Native apps like that are what the generic [`@wdio/mobile-service`](#shared-mobile-infrastructure) is for, so they wouldn't need a framework-specific service.

## Not Planned

The following frameworks were evaluated and excluded from the roadmap:

| Framework          | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NW.js              | Declining popularity, overlaps with Electron                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Cordova / PhoneGap | Deprecated (2020), replaced by Capacitor                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Qt / QML           | Native rendering — no WebDriver fit; revisit if the [native-rendering evaluation](#under-evaluation-native-rendering-frameworks) finds an approach that carries over                                                                                                                                                                                                                                                                                                 |
| .NET MAUI          | No _dedicated_ service planned (native UI needs no framework-specific channel) — but native MAUI apps are drivable via the generic [`@wdio/mobile-service`](#shared-mobile-infrastructure) over Appium (UiAutomator2 / XCUITest); MAUI is also the **generic service's E2E fixture** (it dogfoods this exact use case — spike [#508](https://github.com/webdriverio/desktop-mobile/issues/508) confirmed Appium drivability + a cheap ~1.7 min Android CI toolchain) |
| Blazor             | Standard web needs no service; Hybrid WebView context switching is unreliable **only on Windows/WinAppDriver** — on Android/iOS `BlazorWebView`/`HybridWebView` are standard `android.webkit.WebView` / `WKWebView` and _are_ drivable with a Chromedriver-matched config (spike [#508](https://github.com/webdriverio/desktop-mobile/issues/508))                                                                                                                   |
| Wails              | Go webview, no established automation patterns                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Evaluation Criteria

When prioritizing services, we consider:

1. **Market demand** - User requests and ecosystem size
2. **Technical feasibility** - Availability of drivers and tooling
3. **Maintenance burden** - Ongoing support requirements
4. **Ecosystem maturity** - Framework stability and community
5. **Platform coverage** - Mobile vs desktop gaps
6. **Integration complexity** - Development effort required

## Contributing to Roadmap

We welcome community input on the roadmap! To suggest changes:

1. Open a [GitHub Discussion](https://github.com/webdriverio/desktop-mobile/discussions)
2. Provide use case and demand evidence
3. Suggest technical approach if known
4. Indicate willingness to contribute

Roadmap priorities may shift based on:

- Community contributions
- Framework ecosystem changes
- Technical breakthroughs
- Market demand shifts

## Timeline Disclaimer

Timelines are estimates and subject to change based on:

- Maintainer availability
- Community contributions
- Technical challenges
- Framework ecosystem changes

All dates should be considered aspirational goals rather than commitments.
