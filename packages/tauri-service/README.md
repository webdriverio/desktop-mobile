# @wdio/tauri-service

[![@wdio/tauri-service](https://img.shields.io/badge/@wdio-tauri--service-FFC131?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/tauri-service)
[![Version](https://img.shields.io/npm/v/@wdio/tauri-service?color=28a745&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/tauri-service)
[![Downloads](https://img.shields.io/npm/dw/@wdio/tauri-service?color=6f42c1&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/tauri-service)

WebdriverIO service for testing Tauri apps on Windows, Linux and macOS.

## Features

- A WebDriver server built into your app by default, so there's no driver to install
- `browser.tauri.execute()`, to run JavaScript in the app and call its commands
- Mocking of the app's commands
- Backend and frontend log capture
- Multiremote, and one app per worker for parallel runs
- Browser mode, to test the frontend in Chrome against a Vite dev server, without building the app
- With the `external` provider, installs tauri-driver and matches msedgedriver to the WebView2 runtime on Windows

## Installation

```bash
npm install --save-dev @wdio/tauri-service
```

The service supports the current and maintenance versions of WebdriverIO (currently v9 and v10). To use it without the test runner ([standalone mode](./docs/api-reference.md#startwdiosessioncapabilities-globaloptions)), also install `webdriverio` and `@wdio/globals`:

```bash
npm install --save-dev webdriverio @wdio/globals
```

## Quick Start

Get started in minutes with the [Quick Start Guide](./docs/quick-start.md).

### Minimal Configuration

Add to your `wdio.conf.ts`:

```typescript
export const config = {
  services: ['@wdio/tauri-service'],

  capabilities: [
    {
      browserName: 'tauri',
      'tauri:options': {
        application: './src-tauri/target/debug/my-app', // my-app.exe on Windows
      },
    },
  ],
};
```

See [Configuration Reference](./docs/configuration.md) for all options.

## Documentation

**Getting Started**

- [Quick Start Guide](./docs/quick-start.md) - Set up in minutes
- [Plugin Setup](./docs/plugin-setup.md) - Install tauri-plugin-wdio

**Reference**

- [Configuration](./docs/configuration.md) - All service options
- [API Reference](./docs/api-reference.md) - Complete API documentation

**Guides**

- [Browser Mode](./docs/browser-mode.md) - Test the renderer in Chrome without a Tauri binary
- [Usage Examples](./docs/usage-examples.md) - Common testing patterns
- [Log Forwarding](./docs/log-forwarding.md) - Capture app logs
- [Edge WebDriver (Windows)](./docs/edge-webdriver-windows.md) - Windows-specific setup
- [Deeplink Testing](./docs/deeplink-testing.md) - Test protocol handlers
- [Visual Testing](../../docs/visual-testing.md) - Visual regression with `@wdio/visual-service`
- [Video Recording](../../docs/video-recording.md) - Record video of test runs with `wdio-video-reporter`

**Help & Support**

- [Troubleshooting](./docs/troubleshooting.md) - Common issues and solutions

## Platform Support

| Platform    | Supported | Driver Providers                     | Notes                                      |
| ----------- | --------- | ------------------------------------ | ------------------------------------------ |
| **Windows** | ✅ Yes    | `embedded`, `external`, `crabnebula` | `external` auto-manages the Edge WebDriver |
| **Linux**   | ✅ Yes    | `embedded`, `external`, `crabnebula` | `external` requires WebKitWebDriver        |
| **macOS**   | ✅ Yes    | `embedded`, `crabnebula`             | Native via embedded, or CrabNebula         |

See the [Quick Start](./docs/quick-start.md#platform-specific-requirements) for each platform's requirements and the supported Linux distributions.

> **Choosing a driver provider** (see [ADR 0001](https://github.com/webdriverio/desktop-mobile/blob/main/docs/adr/0001-driver-provider-naming.md) for the naming):
> - **`embedded`** (default, all platforms) — WebDriver runs inside your app; no external driver needed
> - **`external`** — a separate `tauri-driver` process; Windows/Linux only
> - **`crabnebula`** — CrabNebula's cross-platform driver; requires a subscription (CN_API_KEY for macOS)

## Example Projects

Check out the E2E test fixtures in the [desktop-mobile repository](https://github.com/webdriverio/desktop-mobile/tree/main/fixtures/e2e-apps/tauri) for complete working examples.

## Support

- [Troubleshooting](./docs/troubleshooting.md) covers common issues.
- Report bugs and request features in [GitHub Issues](https://github.com/webdriverio/desktop-mobile/issues).
- Ask questions in [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions).

## Contributing

See [CONTRIBUTING.md](../../CONTRIBUTING.md).

## License

MIT License. See LICENSE file for details.

## See Also

- [WebdriverIO Documentation](https://webdriver.io)
- [Tauri Documentation](https://v2.tauri.app)
- [@wdio/electron-service](https://github.com/webdriverio/desktop-mobile/tree/main/packages/electron-service) - Similar service for Electron apps
