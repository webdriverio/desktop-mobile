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
pnpm turbo run test --filter=./packages/*
```

[docs/setup.md](docs/setup.md) covers the toolchains each service needs and the everyday commands. [docs/architecture/](docs/architecture/README.md) explains how the services fit together.

## Making a Change

### 1. Create a Branch

Name it after the kind of change: `feat/`, `fix/`, `docs/`, `refactor/`, `test/` or `chore/`.

### 2. Make Your Changes

- New logic needs unit tests. Each package's `vitest.config.ts` sets its coverage thresholds.
- Update the docs your change affects. Don't edit `CHANGELOG.md`: ReleaseKit generates it.
- The linters check formatting and most rules. [AGENTS.md](./AGENTS.md#code-conventions-the-linters-dont-check) lists the conventions they don't check, such as returning a `Result` from operations that can fail and preferring `undefined` to `null`.
- A feature added to one service takes the same shape in the others; see [AGENTS.md](./AGENTS.md#how-the-services-fit-together).

### 3. Commit Your Changes

Commits follow [Conventional Commits](https://www.conventionalcommits.org/), and ReleaseKit versions the packages from them:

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

## Fork PR macOS CrabNebula verification

The macOS CrabNebula E2E leg needs `CN_API_KEY`, which GitHub withholds from forks — so on a fork PR
it is skipped, and a required **`CrabNebula / macOS`** check blocks merge until a maintainer verifies it.

**Contributors:** if your fork PR changes Tauri, that check stays _pending_ until a maintainer reviews
the diff and runs it — nothing for you to do. Keep `pnpm-lock.yaml`, `build.rs`, and `.github` changes
minimal and clearly explained to make review quick; pushing a new commit re-opens the check.

**Maintainers:** verifying runs the fork's untrusted code **with the key**, so review the diff first
(the `Fork Risk Scan` status arms this, with detail in the Security tab) — look for non-registry
dependencies, unexpected `preinstall`/`postinstall` scripts or a `.pnpmfile.cjs`, `build.rs` /
`[build-dependencies]` additions, `.github` edits, and env-read → network shapes. Then apply one label:

- **`crabnebula:run`** (preferred) — mirrors the reviewed head onto an internal branch and runs macOS
  CrabNebula with only `CN_API_KEY` (no other secrets), posting the result back as `CrabNebula / macOS`.
- **`crabnebula:verified`** — manual attestation, e.g. after running the E2E locally with the key. ⚠️ Do
  **not** verify by opening an internal PR from the fork's code: that runs with the full secret set
  (`TURBO_TOKEN`, `DEPLOY_KEY`), not just `CN_API_KEY`.

A new push clears both labels, so re-verify after any change. If `CN_API_KEY` ever leaks, rotate it.

## Service-Specific Notes

- **Electron:** the package tests cover Electron Forge, Electron Builder and unpackaged apps, each as CJS and ESM.
- **Tauri and Dioxus:** test on Windows, macOS and Linux. Keep `wdio_dioxus::install(config)` and the Tauri plugins' APIs compatible, since apps call them directly. Build E2E fixtures in debug mode: the WebDriver server and bridge are compiled only into debug builds.
- **Shared packages:** keep them framework-agnostic, and consider the effect on every service.

## Maintenance and Releases

There are no maintenance branches. Changes target `main`. A critical or security fix for the previous major is backported only on request. See [MAINTENANCE.md](./MAINTENANCE.md). Maintainers release from `main`; [docs/releasing.md](./docs/releasing.md) has the process.

## Getting Help

- **Questions**: Ask on [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions)
- **Bugs**: Report on [GitHub Issues](https://github.com/webdriverio/desktop-mobile/issues)
- **Discord**: Join the [WebdriverIO Discord](https://discord.webdriver.io) for real-time support
- **Something to work on**: [help:wanted](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aissue+is%3Aopen+label%3Ahelp%3Awanted) and [help:beginner-friendly](https://github.com/webdriverio/desktop-mobile/issues?q=is%3Aissue+is%3Aopen+label%3Ahelp%3Abeginner-friendly) issues; add a `scope:` label, such as `scope:tauri`, to narrow them

Thank you for contributing! 🎉
