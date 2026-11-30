<!-- Logo placeholder - uncomment and add logo URL when available
<p align="center">
    <a href="https://github.com/webdriverio/desktop-mobile">
        <img alt="WebdriverIO Desktop & Mobile" src="[LOGO-URL-HERE]" width="146">
    </a>
</p>
-->

<p align="center">
    <strong>WebdriverIO Desktop & Mobile Testing</strong>
</p>

<p align="center">
    WebdriverIO services for automated testing of native desktop and mobile applications
</p>

<p align="center">
    <a href="https://github.com/webdriverio/desktop-mobile/actions/workflows/ci.yml"><img alt="Build Status" src="https://github.com/webdriverio/desktop-mobile/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://github.com/webdriverio/desktop-mobile/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg"></a>
    <a href="https://discord.webdriver.io"><img alt="Discord" src="https://img.shields.io/discord/1097401827202445382?color=%234FB898&label=Discord"></a>
</p>

---

<p align="center">
    <a href="#features">Features</a> |
    <a href="#development">Development</a> |
    <a href="./CONTRIBUTING.md">Contribute</a> |
    <a href="./CHANGELOG.md">Changelog</a>
</p>

## Supported Frameworks

> Stable releases — published on the `latest` dist-tag.

| Service                                                                                                                                                                        | Version                                                                                                                 | Platforms               | Downloads                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![@wdio/electron-service](https://img.shields.io/badge/@wdio-electron--service-9feaf9?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/electron-service) | [![version](https://img.shields.io/npm/v/@wdio/electron-service)](https://www.npmjs.com/package/@wdio/electron-service) | Windows / macOS / Linux | [![downloads v10+](https://img.shields.io/npm/dw/@wdio/electron-service?label=downloads%20(v10%2B))](https://www.npmjs.com/package/@wdio/electron-service)<br>[![downloads ≤v9](https://img.shields.io/npm/dw/wdio-electron-service?label=downloads%20(%E2%89%A4%20v9))](https://www.npmjs.com/package/wdio-electron-service) |
| [![@wdio/tauri-service](https://img.shields.io/badge/@wdio-tauri--service-FFC131?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/tauri-service)          | [![version](https://img.shields.io/npm/v/@wdio/tauri-service)](https://www.npmjs.com/package/@wdio/tauri-service)       | Windows / macOS / Linux | [![downloads](https://img.shields.io/npm/dw/@wdio/tauri-service)](https://www.npmjs.com/package/@wdio/tauri-service)                                                                                                                                                                                                          |
| [![@wdio/dioxus-service](https://img.shields.io/badge/@wdio-dioxus--service-e96020?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/dioxus-service)       | [![version](https://img.shields.io/npm/v/@wdio/dioxus-service)](https://www.npmjs.com/package/@wdio/dioxus-service)     | Windows / macOS / Linux | [![downloads](https://img.shields.io/npm/dw/@wdio/dioxus-service)](https://www.npmjs.com/package/@wdio/dioxus-service)                                                                                                                                                                                                        |

## Pre-release

> Feature-complete services published under the `next` dist-tag (`1.0.0-next.x`).

| Service                                                                                                                                                                                     | Version                                                                                                                              | Platforms     | Downloads                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [![@wdio/react-native-service](https://img.shields.io/badge/@wdio-react--native--service-61DAFB?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/react-native-service) | [![version](https://img.shields.io/npm/v/@wdio/react-native-service/next)](https://www.npmjs.com/package/@wdio/react-native-service) | Android / iOS | [![downloads](https://img.shields.io/npm/dw/@wdio/react-native-service)](https://www.npmjs.com/package/@wdio/react-native-service) |
| [![@wdio/flutter-service](https://img.shields.io/badge/@wdio-flutter--service-055a9d?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/flutter-service)                 | [![version](https://img.shields.io/npm/v/@wdio/flutter-service/next)](https://www.npmjs.com/package/@wdio/flutter-service)           | Android / iOS | [![downloads](https://img.shields.io/npm/dw/@wdio/flutter-service)](https://www.npmjs.com/package/@wdio/flutter-service)           |

## Early Support

> Early (`0.x`) support — feature surface is limited by upstream gaps. Not yet at parity with the services above.
>
> Electrobun: macOS-CEF deeplink & multiremote upstream-blocked. [See README](./packages/electrobun-service)

| Service                                                                                                                                                                              | Version                                                                                                                     | Platforms               | Downloads                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [![@wdio/electrobun-service](https://img.shields.io/badge/@wdio-electrobun--service-ffffff?labelColor=1a1a1a&style=plastic)](https://www.npmjs.com/package/@wdio/electrobun-service) | [![version](https://img.shields.io/npm/v/@wdio/electrobun-service)](https://www.npmjs.com/package/@wdio/electrobun-service) | macOS / Windows / Linux | [![downloads](https://img.shields.io/npm/dw/@wdio/electrobun-service)](https://www.npmjs.com/package/@wdio/electrobun-service) |

## Requirements

- **WebdriverIO:** v9 or v10
- **Node.js:** LTS versions - 22, 24 or 26

To see exact version ranges, check the `peerDependency` and `engines` values in each service's `package.json`.
These versions are what you need to run the services. To work on this repo, see [Development](#development).

## Planned Support

- **Mobile** - Shared Appium base for any native mobile app (plain native, NativeScript, MAUI)
- **Capacitor** - Ionic's cross-platform mobile framework (extends `@wdio/mobile-service`)
- **Neutralino** - Lightweight desktop applications

See [ROADMAP.md](./ROADMAP.md) for detailed sequencing, os support, and timelines.

## Features

- 🎯 **Framework-specific automation** - Native integration with desktop and mobile frameworks
- ⚙️ **Automatic driver setup** - Framework drivers spawned, configured, and torn down automatically
- 🎭 **API mocking & isolation** - Built-in mocking for deterministic tests
- ⚡ **Backend code execution** - Evaluate expressions and call functions in the app's native runtime
- 📱 **Native mobile automation** - Appium-driven UI interaction for Android + iOS
- 🖥️ **Browser-only mode** - Validate UI in Chrome against a dev server, no native binary
- 🔧 **Consistent cross-platform API** - Familiar WDIO patterns across all frameworks and platforms

## Development

### Requirements

To contribute, you need:

- Node.js 24 LTS
- pnpm 12

### Setup

```bash
pnpm install                               # Install dependencies
pnpm build                                 # Build all packages
pnpm turbo run test --filter=./packages/*  # Run the packages' tests
```

See [docs/setup.md](./docs/setup.md) for detailed setup instructions and [CONTRIBUTING.md](./CONTRIBUTING.md) for the full command reference.

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

## Architecture

Monorepo built with **Turborepo**, **pnpm workspaces**, and **TypeScript**. Each service integrates with WebdriverIO's test runner and provides framework-specific automation capabilities.

See [docs/architecture/](./docs/architecture/README.md) for how the services fit together, and [package-structure](./docs/architecture/package-structure.md) for package conventions.

## Documentation

| Document                                                                                                                                                                                    | Description                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [AGENTS.md](./AGENTS.md)                                                                                                                                                                    | AI assistant context and coding standards             |
| [CONTRIBUTING.md](./CONTRIBUTING.md)                                                                                                                                                        | Contribution guidelines                               |
| [ROADMAP.md](./ROADMAP.md)                                                                                                                                                                  | Framework support roadmap                             |
| [MAINTENANCE.md](./MAINTENANCE.md)                                                                                                                                                          | Version support and maintenance policy                |
| [SECURITY.md](./SECURITY.md)                                                                                                                                                                | Security policy and vulnerability reporting           |
| [docs/setup.md](./docs/setup.md)                                                                                                                                                            | Detailed setup instructions                           |
| [docs/architecture/](./docs/architecture/README.md)                                                                                                                                         | Service architecture overview and shared patterns     |
| [docs/releasing.md](./docs/releasing.md)                                                                                                                                                    | How packages are versioned and released               |
| [docs/e2e-testing.md](./docs/e2e-testing.md)                                                                                                                                                | E2E testing guide                                     |
| [Electron browser mode](./packages/electron-service/docs/browser-mode.md), [Tauri](./packages/tauri-service/docs/browser-mode.md), [Dioxus](./packages/dioxus-service/docs/browser-mode.md) | Browser-only test mode guides                         |
| [docs/visual-testing.md](./docs/visual-testing.md)                                                                                                                                          | Visual regression testing with `@wdio/visual-service` |

## License

MIT License - see [LICENSE](LICENSE) for details.

## Maintenance Policy

The current majors support WebdriverIO v9 and v10 until v9 leaves maintenance. There are no maintenance branches: a critical or security fix for the previous major is backported only on request. See [MAINTENANCE.md](./MAINTENANCE.md).

## Community & Support

- [WebdriverIO](https://webdriver.io) - Main WebdriverIO project
- [WebdriverIO Docs](https://webdriver.io/docs/gettingstarted) - Official documentation
- [WebdriverIO Community](https://github.com/webdriverio-community) - Community resources
- [Discord](https://discord.webdriver.io) - Join the WebdriverIO Discord for support
- [GitHub Issues](https://github.com/webdriverio/desktop-mobile/issues) - Bug reports and feature requests
- [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions) - Questions and ideas

## Related Projects

- [wdio-electron-service](https://github.com/webdriverio-community/wdio-electron-service) - Legacy Electron service repo
- [tauri-driver](https://github.com/tauri-apps/tauri/tree/dev/crates/tauri-driver) - Official Tauri WebDriver server
