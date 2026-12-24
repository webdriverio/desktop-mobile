# E2E Testing Guide

The E2E suite in `e2e/` runs each service against a real app from `fixtures/e2e-apps/`. It's slow, and each suite needs its app built first. CI runs the suites for the services a PR touches (`.github/workflows/_ci-e2e-*.reusable.yml`), so locally, run the ones for what you changed.

## Before You Run

1. Build the packages: `pnpm build`.
2. Build the fixture app for the suite, using the command in the table below.
3. Meet the platform requirements:
   - **Linux:** WebdriverIO starts a display server when none is running. The Tauri, Dioxus and Electrobun configs ask for Xvfb, and the Electron and browser-mode configs try Weston first, then Xvfb. Installing Xvfb (`sudo apt-get install -y xvfb`) covers every suite. On a desktop session WebdriverIO starts nothing, and the apps open on your screen. See [Headless and display servers](https://webdriver.io/docs/headless-and-display-servers). Tauri's `external` provider also needs WebKitWebDriver.
   - **macOS:** you may need to allow the app to run in System Settings → Privacy & Security.
   - **Mobile:** a booted Android emulator, or an iOS simulator on macOS, and the Appium drivers the suite uses. The CI workflows show the setup.

## Suites

Run each suite from the repo root.

| Service      | Fixture app                                           | Build                                                                 | Run                                                            |
| ------------ | ----------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| Electron     | `electron-builder`                                    | `pnpm turbo build --filter electron-builder-e2e-app`                  | `pnpm --filter @repo/e2e test:e2e:electron-builder`            |
| Electron     | `electron-forge`                                      | `pnpm turbo build --filter electron-forge-e2e-app`                    | `pnpm --filter @repo/e2e test:e2e:electron-forge`              |
| Electron     | `electron-script`                                     | `pnpm turbo build --filter electron-script-e2e-app`                   | `pnpm --filter @repo/e2e test:e2e:electron-script`             |
| Tauri        | `tauri`                                               | `pnpm turbo build --filter tauri-e2e-app`                             | `pnpm --filter @repo/e2e test:e2e:tauri-basic`                 |
| Dioxus       | `dioxus`                                              | `pnpm turbo build --filter dioxus-e2e-app`                            | `pnpm --filter @repo/e2e test:e2e:dioxus`                      |
| Electrobun   | `electrobun`                                          | `pnpm turbo build --filter electrobun-e2e-app`                        | `pnpm --filter @repo/e2e test:e2e:electrobun`                  |
| React Native | `react-native`                                        | See the [fixture README](../fixtures/e2e-apps/react-native/README.md) | `pnpm --filter @repo/e2e test:e2e:react-native`, or `:ios`     |
| Flutter      | `flutter`                                             | See the [fixture README](../fixtures/e2e-apps/flutter/README.md)      | `pnpm --filter @repo/e2e test:e2e:flutter`, or `:ios`          |
| Browser mode | `electron-browser`, `tauri-browser`, `dioxus-browser` | None; each is a static page                                           | `pnpm --filter @repo/e2e test:e2e:electron-browser`, and so on |

Most suites also have `:window`, `:multiremote`, `:standalone` and `:deeplink` variants, such as `test:e2e:tauri-basic:multiremote`. Tauri's other providers run as `test:e2e:tauri-basic-embedded` and `test:e2e:tauri-basic-crabnebula`. [`e2e/package.json`](../e2e/package.json) lists them all.

The React Native and Flutter fixtures commit only their source. Their native projects are generated at build time, as in `_ci-e2e-react-native.reusable.yml` and `_ci-e2e-flutter.reusable.yml`.

### Deep links

The Electron Builder, Electron Forge and Tauri deep-link tests need the app's protocol handler registered. Run `pnpm protocol-install:<app>` once, or run the suite with the root `pnpm e2e:<app>` script, such as `pnpm e2e:tauri-basic`, which registers it first. The scripts in `fixtures/e2e-apps/<app>/scripts/` skip a handler that's already registered. For Dioxus, see [deeplink-testing.md](../packages/dioxus-service/docs/deeplink-testing.md).

## Debugging

Suites that call `wdio run` directly, such as Dioxus, Electrobun and the mobile suites, take WebdriverIO's CLI flags:

```bash
pnpm --filter @repo/e2e test:e2e:dioxus --spec test/dioxus/api.spec.ts --logLevel debug
```

The Electron and Tauri suites run through `e2e/scripts/run-matrix.ts`, which reads `FRAMEWORK`, `APP`, `TEST_TYPE`, `DRIVER_PROVIDER` and the other variables defined in `e2e/config/envSchema.ts`. Their `test:e2e:*` scripts set them. Add `WDIO_VERBOSE=true` for WebdriverIO's verbose output, or `WDIO_MATRIX_DEBUG=true` for the runner's own.

### Common Issues

- **The tests hang:** another process may hold the driver's port (4444, or 4445 for Tauri's embedded driver). Find it with `lsof -i :4444` and stop it.
- **The app isn't found:** build the fixture app. Tauri's binary is in `fixtures/e2e-apps/tauri/target/debug/`, and Dioxus's in `fixtures/e2e-apps/dioxus/target/debug/`.
- **The Dioxus embedded driver doesn't start:** the bridge is compiled only into debug builds (`#[cfg(debug_assertions)]`), so build the fixture with `cargo build`, not `cargo build --release`.

## Adding E2E Tests

Put the spec in `e2e/test/<framework>/` and shared helpers in `e2e/lib/`. A suite's standard run picks up every spec in that directory, and its variants take theirs from subdirectories such as `multiremote/`. A change to `e2e/lib/` runs every service's E2E in CI.

If the spec adds or closes a gap in a feature the services share, update that feature's entry in [`service-parity.ts`](../test/scripts/service-parity.ts). CI fails if the entry lists a spec that no required job runs.
