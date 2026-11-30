# Releasing

How packages are versioned and published, for maintainers. Contributors only need conventional commits: see [CONTRIBUTING.md](../CONTRIBUTING.md#3-commit-your-changes).

Releases are automated via GitHub Actions using a **standing release PR** (ReleaseKit's `standing-pr` strategy): changes merged to `main` accumulate in an always-open PR from `release/next`, and merging that PR publishes everything queued in it.

## Standing Release PR (default)

1. Merge your PR to `main` normally — no release labels needed
2. The `standing-pr.yml` workflow rebuilds the standing release PR with the queued version bumps (derived from conventional commits) and changelogs
3. When ready to release, merge the standing PR — the publish runs automatically with the versions from its manifest

**Adjusting the queued release:** labels on the **standing PR itself** override its contents — `bump:patch`/`bump:minor`/`bump:major` force a bump magnitude, `scope:*` limits which packages release, `release:stable`/`release:prerelease` set the channel. Labels on feeder PRs are advisory only.

**Preview:** The `release-preview.yml` workflow comments on PRs showing what their merge would queue.

## Immediate Release (bypass the standing PR)

For changes that must publish on merge without waiting for the standing PR:

1. Add `release:immediate` to your PR, plus a scope label (`scope:tauri`, `scope:electron`, …) and a bump label (`bump:patch`, `bump:minor`, `bump:major`)
2. After CI passes on the merge, the gate dispatches a direct scoped release
3. The standing PR is reconciled afterwards so it no longer contains the just-released changes

**Examples:**

- `release:immediate` + `scope:electron` + `bump:major` → Electron packages at major bump
- Add `release:prerelease` to publish the immediate release as a prerelease (e.g., 11.0.0-next.0)

## Manual Release

For scoped releases without labels or for dry runs:

1. Go to Actions → Release in GitHub
2. Click "Run workflow"
3. Select scope, version type, and dry run option (leave `standing_pr_number` blank; enable `reconcile_after` to rebuild the standing PR afterwards)
4. Monitor the workflow execution

## First Release of a New Package

A brand-new package has no tag yet, so ReleaseKit treats its `package.json` version as the floor and bumps **up** from it. Stage the manifest deliberately so the first publish lands where you intend:

- **User-facing service on a `1.0.0-next` prerelease line** (a new `@wdio/*-service`): set `version` to `0.0.1`, then run a **Manual Release** with version type **prerelease** and bump **`major`** → publishes `1.0.0-next.0`. (Bump **`prerelease`** would give `1.0.0-next.1` — it only increments an existing counter.)
- **Shared/internal package going straight to stable `1.0.0`** (a new `@wdio/native-*`): set `version` to `1.0.0-next.0`, then release with version type **stable** → ReleaseKit graduates it to `1.0.0`, ignoring the bump. (A bare `1.0.0` overshoots — a `major` bump publishes `2.0.0`.)

After the first publish the new tag drives every later version and the manifest floor stops mattering: further prereleases increment (`next.1`, `next.2`, …) and `release:stable` graduates the line to `1.0.0`.

See ReleaseKit's [versioning docs](https://github.com/goosewobbler/releasekit/blob/main/packages/version/docs/versioning.md#first-releases-no-prior-tag) for the underlying rules.

## Labels

| Label                                                                                                                                                                                                                                                                                                         | Effect                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Scope labels — `scope:<framework>` (`electron`, `tauri`, `dioxus`, `electrobun`, `react-native`, `flutter`) for a framework's whole package family; `scope:native-<pkg>` (`native-utils`, `native-types`, `native-spy`, `native-core`, `native-cdp-bridge`, `native-mobile-core`) for a single shared package | Package set (immediate release, or scope override on the standing PR)           |
| `bump:patch` / `bump:minor` / `bump:major`                                                                                                                                                                                                                                                                    | Version bump (immediate release, or bump override on the standing PR)           |
| `release:immediate`                                                                                                                                                                                                                                                                                           | Bypass the standing PR — direct release on merge (requires scope + bump labels) |
| `release:prerelease`                                                                                                                                                                                                                                                                                          | Prerelease modifier (use with bump labels)                                      |
| `release:stable`                                                                                                                                                                                                                                                                                              | Graduates a prerelease to its stable version; bump labels are ignored           |

## Release Notes Policy

GitHub release notes are published per **user-installed** package — not per internal dependency. Packages that users only consume transitively are versioned and tagged but skipped from release notes (configured via `publish.githubRelease.skipPackages` in `releasekit.config.json`).

| Framework  | Packages with release notes                                     | Skipped                                                                                   |
| ---------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Electron   | `@wdio/electron-service`                                        | `@wdio/native-utils`, `@wdio/native-spy`, `@wdio/native-types`, `@wdio/native-core`       |
| Tauri      | `@wdio/tauri-service`, `tauri-plugin`, `tauri-plugin-webdriver` | —                                                                                         |
| Dioxus     | `@wdio/dioxus-service`, `wdio-dioxus`                           | `wdio-dioxus-bridge`, `wdio-dioxus-embedded-driver`, `wdio-dioxus-driver`                 |
| Electrobun | `@wdio/electrobun-service`                                      | `@wdio/native-cdp-bridge`, `@wdio/native-utils`, `@wdio/native-spy`, `@wdio/native-types` |

Tauri's plugins and Dioxus's `wdio-dioxus` get their own release notes because apps install them directly: the plugins as Cargo dependencies with capability and permission setup, `wdio-dioxus` as a Cargo dependency. Their breaking changes need their own changelog entries. The packages these pull in, such as the Dioxus bridge and embedded driver, are skipped, as Electron's internal packages are.

## A New WebdriverIO Major

When a new WebdriverIO major ships:

1. Move `default` to the new major and `minimum` to the one before it, and move the services' peer ranges with them. Dropping the oldest major is a breaking change for the services.
2. Match the packages' Node `engines` to the new `webdriverio`'s.
3. Rename `wdio-v9.yml`, its workflow name, its `v9` job names and the `ci:wdio-v9` label after the new previous major.
4. Drop the job-wide Xvfb (`.github/workflows/actions/start-xvfb`) if the new previous major starts its own display, as v10 does.
5. Update the two checks on the `minimum` catalog in `test/scripts/switch-catalog.spec.ts`: the major it holds, and the WebdriverIO packages it may lack.
