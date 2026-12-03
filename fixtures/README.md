# Test Fixtures

| Directory                  | What it holds                                                                                                             | Used by                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `e2e-apps/`                | The apps the E2E suite runs against, one or more per service. The Electron apps are ESM only                              | `e2e/`; see the [E2E Testing Guide](../docs/e2e-testing.md)      |
| `package-tests/`           | Small apps that install the packed services on their own, as a user would. The Electron apps come in CJS and ESM variants | `pnpm test:package:<service>`, through `scripts/test-package.ts` |
| `config-formats/`          | Electron Builder and Electron Forge configs in each supported format                                                      | `@wdio/electron-service` unit tests                              |
| `package-scenarios/`       | `package.json` and dependency setups for finding the app and its build tool                                               | `@wdio/electron-service` unit tests                              |
| `build-cjs/`, `build-esm/` | Sample packages the bundler's tests build                                                                                 | `@wdio/bundler` tests                                            |

The package-test apps are installed outside the workspace, so they use explicit versions, never `catalog:`.
