# Plumbing: A WebDriver Server in the App

For apps in a system webview that no driver can reach, such as Tauri and Dioxus, which both use Wry. The app gets two additions: a WebDriver server, and a channel for `execute`, `mock` and logs.

Before you build this, check whether the platform's own driver can start the app. Electrobun on Linux needs only WebKitWebDriver (`packages/electrobun-service/src/webkitDriver.ts`).

| | Tauri: the framework has plugins | Dioxus: it doesn't |
| --- | --- | --- |
| WebDriver server | `packages/tauri-plugin-webdriver` | `packages/dioxus-embedded-driver` |
| Channel for `execute` and `mock` | `packages/tauri-plugin`, over Tauri's own IPC | `packages/dioxus-bridge`, over a `wdio://` protocol |
| What the app adds | Both plugins | `packages/dioxus-wdio`, whose `install()` sets up both |

Give the app one thing to add if you can, as `wdio-dioxus` does.

## The server

This is the `embedded` provider, and the default ([ADR 0001](../../../docs/adr/0001-driver-provider-naming.md), [ADR 0002](../../../docs/adr/0002-tauri-embedded-webdriver-default.md)). It works on every platform with nothing to install.

1. The service starts the app itself with a port in its environment, and polls `/status` until it's ready.
2. The app starts an HTTP server on that port, and only if the service asked for it. A normal run of the app must never open it.
3. The service puts the port on the session's connection details, so WebdriverIO talks to the app as if it were a driver.

- **Element commands:** Tauri's and Dioxus's servers share the same script for the events that clicking and typing fire (`element-events.js`), and a test keeps the copies the same. A third server is the time to extract it.
- **Two ways to run scripts:** a server may run `browser.execute()` and the service's own `execute` through separate code. Test both.
- **Starting the app early:** one process can serve the whole run, so both services start it in `onPrepare`. That means workers share the app. Check what parallel workers need before you copy this.

An `external` provider, a separate driver process like `tauri-driver`, is optional. It doesn't work on macOS, and Dioxus's isn't implemented. Add one only if users need it.

## The channel

**With plugins (Tauri):** a plugin registers its commands, and its JavaScript half loads in the webview. Tauri also needs a permission for each command.

**Without plugins (Dioxus):** `install(config)` changes the framework's own configuration, and the app calls it only in debug builds.

- It registers a custom protocol and adds a script to the page before the app's own code runs. The script defines `window.__WDIO_<FRAMEWORK>__.invoke`, which sends a command and gets back a result or an error.
- **Windows:** WebView2 can't fetch from a custom scheme. Wry serves it from `http://wdio.invoke/` instead, so the script gets the address from the bridge.
- **CORS:** leave out `Content-Type`, so the browser sends the request without a preflight.
- **Callbacks that only one owner can set:** Dioxus keeps a single `with_on_window` callback, so an app's own replaces the bridge's. Export a function that the app can call from its own, and make the service's error mention it.

Forward console messages from the same script, and make sure it wraps `console` only once, or each message is logged several times.

## Crates

- Follow the closest crate's `Cargo.toml` for edition, minimum Rust version and licence, and [package-structure](../../../docs/architecture/package-structure.md#naming) for names.
- Commit `Cargo.lock`. CI tests the locked versions, but users get the newest ones, so also build with updated dependencies before a release.
- If a crate includes a script built from `guest-js/`, commit the built file, since crates.io users can't build it. The npm package and the crate must have the same version, which `packages/dioxus-bridge/build.rs` checks.
- Run clippy for each platform that has its own code. A Linux run never compiles the Windows and macOS parts.

## On CI

- **macOS suspends a webview that isn't visible.** Anything that runs in the page stops, and commands time out, usually between specs. If the server depends on a script in the page, the app has to turn off background throttling ([how Dioxus does it](../../../packages/dioxus-service/docs/troubleshooting.md#macos-commands-stall-or-time-out-on-ci)).
- **WebView2 fires no focus events in a background window.** Turn on focus emulation, as `packages/dioxus-bridge/src/focus.rs` does.
