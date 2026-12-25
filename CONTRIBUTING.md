# Contributing to WebdriverIO Desktop & Mobile Testing Services

Thank you for your interest in contributing! This document covers how to make a change and get it merged.

## Code of Conduct

Please be respectful and constructive in all interactions. See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## Getting Started

You need Node.js 24 LTS, pnpm 12 and Git, plus Rust for the Tauri and Dioxus crates. Fork the repository, then:

```bash
git clone https://github.com/YOUR_USERNAME/desktop-mobile.git
cd desktop-mobile
pnpm install
pnpm build
pnpm test
```

[docs/setup.md](docs/setup.md) covers the toolchains each service needs and the everyday commands. [docs/architecture/](docs/architecture/README.md) explains how the services fit together.

## Making a Change

### 1. Create a Branch

Name it after the kind of change: `feat/`, `fix/`, `docs/`, `refactor/`, `test/` or `chore/`.

### 2. Make Your Changes

- New logic needs unit tests. Each package's `vitest.config.ts` sets its coverage thresholds. Most services also have integration tests, run with `pnpm --filter <package> test:integration`. If you change how a service drives an app, run that service's E2E suite and consider updating the suite for your change: [docs/e2e-testing.md](docs/e2e-testing.md) covers building the fixture apps and running the suites.
- Update the docs your change affects. Don't edit `CHANGELOG.md`: ReleaseKit generates it.
- A feature added to one service takes the same shape in the others; see [AGENTS.md](./AGENTS.md#how-the-services-fit-together).

### 3. Commit Your Changes

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). ReleaseKit reads them to choose each package's next version and write its changelog, e.g. `fix` makes a patch release and `feat` a minor one. When a PR is squash-merged, its title becomes the commit message, so CI checks that the title follows the same format.

```
<type>(<scope>): <description>
```

- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`.
- **Scope** by framework, not package name: a change to a service, its plugin, fixtures and E2E tests is one unit of work. Omit the scope for cross-cutting changes.

  ```bash
  git commit -m "fix(dioxus): embedded port conflict on linux"
  git commit -m "refactor: extract shared diagnostics to native-utils"
  ```

- **Breaking changes** take a `!` after the type, as in `fix(electron)!:`, or a `BREAKING CHANGE:` footer. That makes the package's next release a major (a minor for a 0.x package), so a breaking PR stays open until a major is planned.

### 4. Open a Pull Request

Husky runs Biome and ESLint on your staged files when you commit, and the type check and package tests when you push. CI runs the rest, including the E2E suites for the services you changed. Fill in the [PR template](./.github/PULL_REQUEST_TEMPLATE.md), and a maintainer will review it.

## Fork PRs that change Tauri

The macOS CrabNebula E2E suite needs a secret that GitHub withholds from forks. On a fork PR, its required `CrabNebula / macOS` check stays pending until a maintainer reviews your diff and runs the suite. Each new push resets the check. The [workflows README](./.github/workflows/README.md#fork-prs-that-change-tauri) explains how maintainers verify these PRs.

## Service-Specific Notes

- **Electron:** the package tests cover Electron Forge, Electron Builder and unpackaged apps, each as CJS and ESM.
- **Tauri and Dioxus:** test on Windows, macOS and Linux. Keep `wdio_dioxus::install(config)` and the Tauri plugins' APIs compatible, since apps call them directly. Build E2E fixtures in debug mode: the WebDriver server and bridge are compiled only into debug builds.
- **Shared packages:** keep them framework-agnostic, and consider the effect on every service.

## Maintenance and Releases

There are no maintenance branches. Changes target `main`. A critical or security fix for the previous major is backported only on request. See [MAINTENANCE.md](./MAINTENANCE.md). Maintainers release from `main`; see [docs/releasing.md](./docs/releasing.md) for the process.

## Getting Help

- **Questions**: Ask on [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions)
- **Bugs**: Report on [GitHub Issues](https://github.com/webdriverio/desktop-mobile/issues)
- **Discord**: Join the [WebdriverIO Discord](https://discord.webdriver.io) for real-time support
- **Something to work on**: [help:wanted](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aissue+is%3Aopen+label%3Ahelp%3Awanted) and [help:beginner-friendly](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aissue+is%3Aopen+label%3Ahelp%3Abeginner-friendly) issues; add a `scope:` label, such as `scope:tauri`, to narrow them

Thank you for contributing! 🎉
