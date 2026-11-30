# @wdio/electron-service

[![@wdio/electron-service](https://img.shields.io/badge/@wdio-electron--service-9feaf9?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/electron-service)
[![Version](https://img.shields.io/npm/v/@wdio/electron-service?color=28a745&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/electron-service)
[![Downloads (v10+)](https://img.shields.io/npm/dw/@wdio/electron-service?label=downloads%20(v10%2B)&color=6f42c1&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/electron-service)
[![Downloads (≤ v9)](https://img.shields.io/npm/dw/wdio-electron-service?label=downloads%20(%E2%89%A4%20v9)&color=9e9e9e&labelColor=1a1a1a)](https://www.npmjs.com/package/wdio-electron-service)

**WebdriverIO service for testing Electron applications**

Enables cross-platform E2E testing of Electron apps via the extensive WebdriverIO ecosystem.

Spiritual successor to [Spectron](https://github.com/electron-userland/spectron) ([RIP](https://github.com/electron-userland/spectron/issues/1045)).

> **v10 highlights** — the package is now scoped as `@wdio/electron-service`. v10 adds class mocking (`browser.electron.mock('Tray')`), main- and renderer-process console log capture, deeplink testing (`browser.electron.triggerDeeplink()`), an `electronBuilderConfig` option for projects with multiple build configs, and a `mode: 'browser'` option for testing the renderer in plain Chrome against a Vite dev server without an Electron binary. See the [v10.0.0 release notes](./docs/release-notes/v10.0.0.md) for the full list, or the [v9 → v10 migration guide](./docs/migration/v9-to-v10.md) if you're upgrading.

### Features

Makes testing Electron applications much easier via:

- 🚗 Auto-setup of required Chromedriver (for Electron v26 and above)
- 📦 Automatic path detection of your Electron application
  - Supports [Electron Forge](https://www.electronforge.io/), [Electron Builder](https://www.electron.build/) and unpackaged apps
- 🧩 Access Electron APIs within your tests
- 🕵️ Mocking of Electron APIs via a Vitest-like API
- 🔗 Deeplink/protocol handler testing support
- 📊 Console log capture from main and renderer processes
- 🖥️ Headless testing support
  - Automatic display server integration for Linux environments (requires WebdriverIO 9.19.1+)

## Installation

You will need to install `WebdriverIO`, instructions can be found [here](https://webdriver.io/docs/gettingstarted).

**Note:** Before WebdriverIO 9.19.1, use `xvfb-run` or `xvfb-maybe` for headless runs on Linux. See [Troubleshooting](./docs/troubleshooting.md).

## Quick Start

Run the [WDIO configuration wizard](https://webdriver.io/docs/gettingstarted#initiate-a-webdriverio-setup), or install the service and add it to your config:

```bash
npm install --save-dev @wdio/cli @wdio/electron-service
```

```ts
export const config = {
  services: ['electron'],
  capabilities: [{ browserName: 'electron' }],
};
```

The service finds apps packaged with Electron Forge or Electron Builder. The [Quick Start](./docs/quick-start.md) covers setting the app's path, unpackaged apps and Electron versions before 26.

## Documentation

### Getting Started

- **[Quick Start](./docs/quick-start.md)** — install, configure and run your first test
- **[Configuration](./docs/configuration.md)** — service options and Chromedriver setup
- **[Electron APIs](./docs/electron-apis.md)** — accessing and mocking Electron APIs in tests

### Reference

- **[API Reference](./docs/api-reference.md)** — every `browser.electron.*` method and exported helper
- **[Window Management](./docs/window-management.md)** — automatic window focus behaviour

### Operations

- **[Browser Mode](./docs/browser-mode.md)** — test the renderer in Chrome against a Vite dev server, no Electron binary required
- **[Deeplink Testing](./docs/deeplink-testing.md)** — protocol handler tests across platforms
- **[Standalone Mode](./docs/standalone-mode.md)** — using the service without the WDIO test runner
- **[Visual Testing](../../docs/visual-testing.md)** — visual regression with `@wdio/visual-service`
- **[Video Recording](../../docs/video-recording.md)** — record video of test runs with `wdio-video-reporter`
- **[Log Forwarding](./docs/log-forwarding.md)** — main and renderer process log capture
- **[Troubleshooting](./docs/troubleshooting.md)** — known issues, workarounds and debug logging

### Migration & Release Notes

- **[v10.0.0 Release Notes](./docs/release-notes/v10.0.0.md)** — full list of v10 changes
- **[v10 → v11 Migration](./docs/migration/v10-to-v11.md)**
- **[v9 → v10 Migration](./docs/migration/v9-to-v10.md)** — required upgrade actions
- **[v8 → v9 Migration](./docs/migration/v8-to-v9.md)**

## Contributing

See [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Example Integrations

Check out our [Electron boilerplate](https://github.com/webdriverio/electron-boilerplate) project that showcases how to integrate WebdriverIO in an example application. You can also have a look at the [package test apps](../../fixtures/package-tests/), [E2E test apps](../../fixtures/e2e-apps/), and [E2E test suites](../../e2e/) in this repository.

## Support

If you are having issues running WDIO with the service you should check [Troubleshooting](./docs/troubleshooting.md) in the first instance, then open a discussion in the [main WDIO forum](https://github.com/webdriverio/webdriverio/discussions).

The Electron service discussion forum is much less active than the WDIO one, but if the issue you are experiencing is specific to Electron or using the service then you can open a discussion [here](https://github.com/webdriverio-community/wdio-electron-service/discussions).
