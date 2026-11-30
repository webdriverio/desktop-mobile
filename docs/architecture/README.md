# Architecture

How the services and their packages fit together. Decisions are recorded as [ADRs](../adr/).

## Overview

The desktop services and how each reaches its app. The mobile services drive apps through Appium; see [Mobile Services](#mobile-services).

```
+---------------------------------------------------------------------+
|                        WebdriverIO Test Runner                      |
+---------------------------------------------------------------------+
                                 |
          +-----------+----------+-----------+
          |           |                      |
          v           v                      v
+------------------+ +------------------+ +------------------+
| @wdio/electron-  | | @wdio/tauri-     | | @wdio/dioxus-    |
| service          | | service          | | service          |
| (Electron Tests) | | (Tauri Tests)    | | (Dioxus Tests)   |
+------------------+ +------------------+ +------------------+
         |                    |                    |
         v                    v                    v
+------------------+ +------------------+ +------------------+
| @wdio/native-    | | @wdio/tauri-     | | wdio-dioxus-     |
| cdp-bridge       | | plugin           | | bridge           |
| (Chrome DevTools)| | (Execute, Mock,  | | (Execute, Mock,  |
|                  | |  Logs)           | |  Logs, Embedded  |
+------------------+ +------------------+  Driver)          |
         |                    |            +------------------+
         v           +--------+--------+           |
+------------------+ |        |        |           v
|   Chromedriver   | v        v        v  +------------------+
|   (WebDriver)    | Embedded External CN | wdio-dioxus-     |
+------------------+ (in-app) (tauri- (paid) embedded-driver |
         |           server) driver)   |  (in-process       |
         v                    |        |   WebDriver server) |
+------------------+          +--------+  +------------------+
| Electron App     |                v              |
+------------------+     +------------------+      |
                          |   Tauri App      |      v
                          +------------------+ +------------------+
                                               |   Dioxus App     |
                                               +------------------+
```

## Packages

### Service Packages

| Package                      | Responsibility                                   |
| ---------------------------- | ------------------------------------------------ |
| `@wdio/electron-service`     | WebdriverIO service for Electron apps            |
| `@wdio/tauri-service`        | WebdriverIO service for Tauri apps               |
| `@wdio/dioxus-service`       | WebdriverIO service for Dioxus desktop apps      |
| `@wdio/electrobun-service`   | WebdriverIO service for Electrobun desktop apps  |
| `@wdio/react-native-service` | WebdriverIO service for React Native mobile apps |
| `@wdio/flutter-service`      | WebdriverIO service for Flutter mobile apps      |

### Bridge/Plugin Packages

| Package                       | Responsibility                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@wdio/native-cdp-bridge`     | Shared CDP bridge: single-target (`CdpBridge`) + multi-target (`MultiTargetCdpBridge`, one connection per window), with target classification injected per service |
| `@wdio/tauri-plugin`          | `tauri-plugin-wdio` and its guest JS: `execute`, mocking and log forwarding inside the app                                                                         |
| `tauri-plugin-wdio-webdriver` | The WebDriver server inside the app, for Tauri's default `'embedded'` provider                                                                                     |
| `wdio_flutter` (pub)          | Dart package an app adds so `@wdio/flutter-service` can mock its functions                                                                                         |
| `wdio-dioxus`                 | App-side crate — `install()` installs the bridge, plus the embedded driver under the embedded provider                                                             |
| `wdio-dioxus-bridge`          | Dioxus bridge crate — IPC channel, mock dispatch, log forwarding                                                                                                   |
| `wdio-dioxus-embedded-driver` | In-process WebDriver HTTP server for Dioxus                                                                                                                        |
| `wdio-dioxus-driver`          | WebDriver proxy forked from tauri-driver, for the `'external'` provider, which isn't implemented yet                                                               |

### Shared Packages

| Package                    | Responsibility                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `@wdio/native-core`        | Launcher, driver lifecycle, log capture and port management shared by the desktop services                    |
| `@wdio/native-mobile-core` | Appium launcher, device pool, capabilities, contexts, deeplinks and device logs shared by the mobile services |
| `@wdio/native-utils`       | Cross-platform utilities (logging, binary detection)                                                          |
| `@wdio/native-types`       | Shared TypeScript type definitions                                                                            |
| `@wdio/native-spy`         | Spy utilities for mocking                                                                                     |
| `@wdio/bundler`            | Build tooling for package compilation                                                                         |

Each service splits into a launcher and a worker service; see [service-architecture](./service-architecture.md).

## Log Forwarding Architecture

```
+---------------------------------------------------------------------+
|                      Application Under Test                         |
+---------------------------------------------------------------------+
|  Backend Logs (Rust/Node)  |  Frontend Logs (Browser)               |
+----------------+------------+----------------+----------------------+
                 |                           |
                 v                           v
+-------------------------+  +-------------------------------------+
|       stdout/stderr     |  |             Console API             |
|       (driver process)  |  |           (browser context)         |
+-------------------------+  +-------------------------------------+
                 |                           |
                 v                           v
+-------------------------+  +-------------------------------------+
|       Log Parser        |  |          Console Wrapper            |
|       (parseLogLine)    |  |          (intercept logs)           |
+-------------------------+  +-------------------------------------+
                 |                           |
                 +------------+--------------+
                              v
                  +-------------------------+
                  |      Log Forwarder      |
                  |      (forwardLog)       |
                  +------------+------------+
                               |
                               v
                  +-------------------------+
                  |      WDIO Logger        |
                  |  (per-instance output)  |
                  +-------------------------+
```

## Electron-Specific Architecture

### CDP Bridge

```
+---------------------------------------------------------------------+
|                    Electron Application                             |
+---------------------------------------------------------------------+
|  Main Process              |        Renderer Process                |
|  (Node.js)                 |        (Chromium)                      |
+----------------+-----------+----------------+-----------------------+
                 |                          |
                 v                          v
+-------------------------+    +------------------------------------+
|     CDP Bridge          |    |          Chromedriver              |
|  (native-cdp-bridge)    |    |          (WebDriver)               |
+-------------------------+    +------------------------------------+
                 |                          |
                 |      Main Process Access |
                 |<-------------------------|
                 |                          |
                 v                          v
+---------------------------------------------------------------------+
|                   @wdio/electron-service                            |
+---------------------------------------------------------------------+
```

## Tauri-Specific Architecture

### Driver Providers

```
+---------------------------------------------------------------------+
|                   @wdio/tauri-service                               |
+-------------------------+-------------------------------------------+
                           |
           +---------------+---------------+
           v               v               v
+-----------------+ +---------------+ +---------------+
|   Embedded      | |   External    | |  CrabNebula   |
|   (default)     | |               | |  (paid)       |
+-----------------+ +---------------+ +---------------+
| HTTP server     | | tauri-driver  | | test-runner   |
| inside app via  | | → native      | | -backend      |
| tauri-plugin-   | |   driver      | |               |
| wdio-webdriver  | | (WebKitGTK,   | |               |
|                 | |  msedgedriver)| |               |
+-----------------+ +---------------+ +---------------+
```

| Provider     | Where in `@wdio/tauri-service`                 | Platforms                                                                                                       |
| ------------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `embedded`   | `src/embeddedProvider.ts`                      | All                                                                                                             |
| `external`   | `src/driverManager.ts`, `src/driverProcess.ts` | Windows and Linux. `src/edgeDriverManager.ts` downloads the MSEdgeDriver matching the app's WebView2 on Windows |
| `crabnebula` | `src/crabnebulaBackend.ts`                     | All; macOS needs `CN_API_KEY`                                                                                   |

### Plugin Communication

```
+---------------------------------------------------------------------+
|                    Tauri Application                                |
+---------------------------------------------------------------------+
|  Backend (Rust)            |        Frontend (WebView)              |
|  tauri-plugin-wdio         |        @wdio/tauri-plugin              |
|  (execute, log commands)   |        (mock interception,             |
|                            |         console forwarding)            |
+----------------+-----------+----------------+-----------------------+
                 |      Tauri invoke IPC      |
                 |<---------------------------|
                 |                            |
                 v                            v
+---------------------------------------------------------------------+
|                   @wdio/tauri-service                               |
|        browser.tauri.execute(), mock(), triggerDeeplink()           |
+---------------------------------------------------------------------+
```

## Dioxus-Specific Architecture

### Driver Provider

The `'embedded'` provider is the only one implemented. `src/providers/embedded.ts` starts the app with `DIOXUS_WEBVIEW_AUTOMATION=true` and `WDIO_EMBEDDED_PORT`, then polls the in-app WebDriver server's `/status` until it answers. The `'external'` provider, which would run `wdio-dioxus-driver`, fails fast.

### Bridge Communication

```
+---------------------------------------------------------------------+
|                    Dioxus Application (debug build)                 |
+---------------------------------------------------------------------+
|  Backend (Rust)                |     Frontend (Wry WebView)         |
|  Rust `log` crate output       |     guest-js bundle                |
|  captured by bridge            |     (mock interception,            |
|                                |      console forwarding)           |
+-------------+------------------+----------------+-------------------+
              |    wdio:// custom protocol        |
              |<----------------------------------|
              |                                  |
              v                                  v
+---------------------------------------------------------------------+
|                  wdio-dioxus (install(config))                      |
|  - wdio-dioxus-embedded-driver: in-app WebDriver server             |
|  - wdio-dioxus-bridge: wdio:// IPC channel and log forwarder        |
+---------------------------------------------------------------------+
              |
              v
+---------------------------------------------------------------------+
|                   @wdio/dioxus-service                              |
|        browser.dioxus.execute(), mock(), triggerDeeplink()          |
+---------------------------------------------------------------------+
```

The key architectural difference from Tauri is that Dioxus has no plugin-trait system. The bridge integrates at the `dioxus::desktop::Config` level (via the `install()` function) rather than through a registered plugin chain. The IPC channel is a Wry custom protocol (`wdio://`) rather than Tauri's IPC machinery. The guest JS defines `window.__WDIO_DIOXUS__.invoke`, which the service's mocks intercept; `packages/dioxus-bridge/dist-js/` is its committed build.

## Electrobun

Electrobun apps render through a different engine on each OS, so the service drives each differently:

- **macOS:** CEF. Chromedriver attaches to the app's DevTools endpoint through `debuggerAddress`.
- **Windows:** the system WebView2, also over CDP.
- **Linux:** the system WebKitGTK, through W3C WebDriver.

[ADR 0004](../adr/0004-electrobun-cdp-under-cef.md) and [ADR 0005](../adr/0005-electrobun-2-only-linux-webkitgtk.md) record why.

## Mobile Services

The React Native and Flutter services drive the app's native UI through Appium, with `@wdio/appium-service` running the server. `@wdio/native-mobile-core` holds what they share. Each adds its own channel into the app's code for `execute` and `mock`:

- **React Native:** the Hermes runtime's CDP endpoint, exposed by Metro in debug builds.
- **Flutter:** the Dart VM Service in debug and profile builds. Finding and tapping widgets goes through appium-flutter-driver, and mocks need the app to use the `wdio_flutter` package.

The [mobile-service convergence spec](../design/mobile-service-convergence.md) covers the plan for a generic mobile service.

## Shared Patterns

Each file describes a pattern that recurs across the services.

| Reference                                                 | Covers                                                               |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| [service-architecture](./service-architecture.md)         | Launcher/worker service split and WDIO hook responsibilities         |
| [package-structure](./package-structure.md)               | Package layout, naming, `package.json` and entry points              |
| [binary-discovery](./binary-discovery.md)                 | Binary discovery chain, auto-install, and the `Result` type pattern  |
| [driver-process-lifecycle](./driver-process-lifecycle.md) | Spawning, readiness detection, log forwarding, graceful shutdown     |
| [driver-pool](./driver-pool.md)                           | Managing multiple concurrent driver instances                        |
| [port-allocation](./port-allocation.md)                   | Dynamic port allocation with `PortManager` for parallel/multiremote  |
| [cross-platform](./cross-platform.md)                     | Cross-platform process handling for Windows, macOS, Linux            |
| [diagnostics](./diagnostics.md)                           | Environment diagnostics for pre-flight checks                        |
| [error-messages](./error-messages.md)                     | Actionable error messages with fix steps; launcher error conventions |
| [browser-api-injection](./browser-api-injection.md)       | The framework API namespace on `browser` and mock lifecycle          |
| [mock-architecture](./mock-architecture.md)               | Inner/outer mock pattern spanning app and test process boundaries    |
| [mock-store](./mock-store.md)                             | `MockStore` singleton for tracking active mocks and bulk operations  |
| [mock-wrapper](./mock-wrapper.md)                         | Wrapper pattern for vitest mock compatibility across processes       |
| [native-spy](./native-spy.md)                             | `@wdio/native-spy` — vitest-compatible mocking in app contexts       |
