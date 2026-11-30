# Monorepo Setup Guide

How to set up the WebdriverIO Desktop & Mobile monorepo for development.

## Prerequisites

- **Node.js 24 LTS**
- **pnpm 12** ([installation](https://pnpm.io/installation)). `package.json` pins the exact version.
- **Git**.
- The toolchains for the services you work on. See [Platform-Specific Setup](#platform-specific-setup).

## Initial Setup

```bash
git clone https://github.com/webdriverio/desktop-mobile.git
cd desktop-mobile
pnpm install   # also installs the Git hooks
pnpm build     # every package in packages/, in dependency order
pnpm turbo run test --filter=./packages/*
```

`pnpm build` doesn't build the fixture apps; see [e2e-testing.md](./e2e-testing.md) for those. Avoid the root `pnpm test`: it also runs the E2E and package tests, which need built apps.

## Development Workflow

```bash
# Build one package and the workspace packages it depends on
pnpm turbo run build --filter=@wdio/electron-service

# Rebuild a package when its source changes
pnpm --filter @wdio/electron-service dev

# Test one package, once or in watch mode
pnpm --filter @wdio/electron-service test
pnpm --filter @wdio/electron-service vitest

# Test every package, with coverage
pnpm test:coverage

# Lint, auto-fix, format, type-check
pnpm lint
pnpm lint:fix
pnpm format
pnpm typecheck
```

`pnpm --filter <package>` skips Turborepo, so it runs against the `dist/` of the package's workspace dependencies as last built. Turborepo caches builds, tests and type checks; add `--force` to bypass the cache.

When you commit, Husky runs Biome and ESLint on the staged files. When you push, it runs the type check and every package's tests.

## Adding a Package

[package-structure](./architecture/package-structure.md) has the layout and conventions. To add a service, follow the [add-native-service skill](../.claude/skills/add-native-service/SKILL.md).

## Dependency Management

```bash
pnpm --filter @wdio/electron-service add some-package
pnpm --filter @wdio/electron-service add -D some-dev-package
pnpm --filter @wdio/electron-service add @wdio/native-utils@workspace:*
```

Shared versions live in the catalogs in `pnpm-workspace.yaml`, which packages reference as `"vitest": "catalog:default"`. The package-test fixtures in `fixtures/package-tests/` are installed on their own, where catalogs don't resolve, so they use explicit versions.

### Catalogs

| Catalog   | Purpose                                                                                |
| --------- | -------------------------------------------------------------------------------------- |
| `default` | Stable production versions — the reliable baseline                                     |
| `next`    | Electron nightly and WebdriverIO's upcoming release — catches breakage before it ships |
| `minimum` | Lowest supported versions — ensures backward compatibility                             |

```bash
pnpm catalog:default   # Switch all packages to stable versions
pnpm catalog:next      # Switch all packages to upcoming versions
pnpm catalog:minimum   # Switch all packages to lowest supported versions
```

In `next`, Electron is `electron-nightly`: `pnpm catalog:next` replaces each package's `electron` dependency with it, and switching to another catalog puts `electron` back. `pnpm catalog:update --next` pins it to the newest nightly that's old enough for pnpm's `minimumReleaseAge`.

### Updating

```bash
# Update the default and next catalogs and npm dependencies interactively, then run update:tauri and update:cargo
pnpm update:dependencies

# Preview or target catalog updates
pnpm catalog:update:dry
pnpm catalog:update --default   # or --next, --minimum

# Sync the Tauri fixtures to the latest stable Tauri (npm + Cargo.toml) and run cargo update
pnpm update:tauri

# cargo update next to every committed Cargo.lock
pnpm update:cargo

# Move GitHub Actions uses: pins to their newest tags
pnpm update:actions

# update:dependencies, then update:actions
pnpm update:all

# Bump @releasekit/release and its workflow pins together. Not part of update:all.
pnpm update:releasekit
```

A catalog update shows the available updates, lets you select which to apply, updates `pnpm-workspace.yaml`, then runs `pnpm install`. In the `next` catalog, it pins each package that has a fixed version to its upcoming release, the newer of its `next` and `latest` tags, or to the newest version before that one if the release is too new for pnpm's `minimumReleaseAge`. WebdriverIO's packages follow `webdriverio`, and wait if one of them hasn't published its version yet. Every update is ticked.

### WebdriverIO Majors

The services support two WebdriverIO majors at once: their `webdriverio` and `@wdio/*` peer ranges allow the current major and the previous one. The `default` catalog holds the current major, and `minimum` holds the previous one.

CI runs on the current major, and `wdio-v9.yml` checks the previous one; the [workflows README](../.github/workflows/README.md) says when. To run a package test on the previous major locally, pass `--wdio-catalog=minimum`, as in `pnpm test:package:electron -- --wdio-catalog=minimum`.

[releasing.md](./releasing.md#a-new-webdriverio-major) lists what to change when a new WebdriverIO major ships.

## Troubleshooting

- **"Cannot find module" errors:** `pnpm clean` removes the build output, the Turborepo cache and `node_modules`, so reinstall and rebuild after it: `pnpm clean && pnpm install && pnpm build`.
- **Type errors after adding a dependency:** rebuild without the cache, `pnpm build --force`.
- **Tests fail on missing modules:** build the packages first, `pnpm build`.
- **Git hooks don't run:** reinstall them with `pnpm prepare`.

## Editor Setup

Install the Biome and ESLint extensions for your editor. Biome formats the code, and ESLint adds rules Biome doesn't have.

## Platform-Specific Setup

### Tauri and Dioxus

1. Install Rust with [rustup](https://rustup.rs/).
2. On Linux, install the WebKitGTK and GTK development packages. On Debian or Ubuntu:

   ```bash
   sudo apt-get install -y build-essential pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
   ```

   Tauri's [prerequisites](https://v2.tauri.app/start/prerequisites/) list the packages for other distributions.

The Tauri fixtures use the Tauri CLI from their `devDependencies`. The Dioxus E2E fixture builds with `cargo build`, but the Dioxus package tests build with the Dioxus CLI, `dx`; `fixtures/package-tests/dioxus-app/scripts/install-dx.sh` installs it. For app setup, see the [Tauri Plugin README](../packages/tauri-plugin/README.md) and [Dioxus App Setup](../packages/dioxus-service/docs/app-setup.md).

### Electrobun

Install [Bun](https://bun.sh/) to build the Electrobun fixtures.

### React Native and Flutter

The mobile E2E suites need an Android emulator, or Xcode and an iOS simulator on macOS, and Flutter needs the Flutter SDK. The fixtures' native projects are generated at build time; see [e2e-testing.md](./e2e-testing.md).

## Next Steps

- [CONTRIBUTING.md](../CONTRIBUTING.md) for contribution guidelines
- [architecture/](./architecture/README.md) for how the services fit together
- [AGENTS.md](../AGENTS.md), the repo's guidance for coding agents. Claude Code, Codex, Cursor and others read it, and Claude Code also loads the skills in `.claude/skills/`

## Getting Help

- **Issues**: Report bugs or request features on [GitHub Issues](https://github.com/webdriverio/desktop-mobile/issues)
- **Discussions**: Ask questions on [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions)
- **WebdriverIO**: See [WebdriverIO documentation](https://webdriver.io/)
