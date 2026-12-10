# @wdio/dioxus-service

[![@wdio/dioxus-service](https://img.shields.io/badge/@wdio-dioxus--service-8B5CF6?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/dioxus-service)
[![Version](https://img.shields.io/npm/v/@wdio/dioxus-service?color=28a745&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/dioxus-service)
[![Downloads](https://img.shields.io/npm/dw/@wdio/dioxus-service?color=6f42c1&labelColor=1a1a1a)](https://www.npmjs.com/package/@wdio/dioxus-service)

WebdriverIO service for testing Dioxus desktop apps on Windows, Linux and macOS.

## Features

- A WebDriver server built into your app, so there's no driver to install
- `browser.dioxus.execute()`, to run JavaScript in the app with access to its `invoke` commands
- Mocking of `invoke` commands
- Backend and frontend log capture
- Multiremote, and one app per worker for parallel runs
- Browser mode, to test the frontend in Chrome against a dev server, without building the app

## Installation

Install the service via npm:

```bash
npm install --save-dev @wdio/dioxus-service
```

Or with pnpm:

```bash
pnpm add -D @wdio/dioxus-service
```

## Quick Start

Get started in minutes with the [Quick Start Guide](./docs/quick-start.md).

### Minimal Configuration

Add to your `wdio.conf.ts`:

```typescript
export const config = {
  services: ['@wdio/dioxus-service'],

  capabilities: [
    {
      browserName: 'dioxus',
      'dioxus:options': {
        // Debug build from `dx build --desktop` (Linux path; see the Quick Start for macOS and Windows)
        application: './target/dx/my-app/debug/linux/app/my-app',
      },
    },
  ],
};
```

See [Configuration Reference](./docs/configuration.md) for all options.

## Documentation

**Getting Started**

- [Quick Start Guide](./docs/quick-start.md) - Set up in minutes
- [App Setup](./docs/app-setup.md) - Add wdio-dioxus to your app

**Reference**

- [Configuration](./docs/configuration.md) - All service options
- [API Reference](./docs/api-reference.md) - Complete API documentation

**Guides**

- [Browser Mode](./docs/browser-mode.md) - Test the renderer in Chrome without a Dioxus binary
- [Usage Examples](./docs/usage-examples.md) - Common testing patterns
- [Log Forwarding](./docs/log-forwarding.md) - Capture app logs
- [Deeplink Testing](./docs/deeplink-testing.md) - Test protocol handlers

**Help & Support**

- [Troubleshooting](./docs/troubleshooting.md) - Common issues and solutions

## Platform Support

The service supports Windows, Linux and macOS. The [Quick Start](./docs/quick-start.md#platform-specific-requirements) lists each platform's requirements.

## Example Projects

Check out the E2E test fixtures in the [desktop-mobile repository](https://github.com/webdriverio/desktop-mobile/tree/main/fixtures/e2e-apps/dioxus) for complete working examples.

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
- [Dioxus Documentation](https://dioxuslabs.com/learn)
- [@wdio/tauri-service](https://github.com/webdriverio/desktop-mobile/tree/main/packages/tauri-service) - Similar service for Tauri apps
- [@wdio/electron-service](https://github.com/webdriverio/desktop-mobile/tree/main/packages/electron-service) - Similar service for Electron apps
