# GitHub Actions Workflows

This directory contains the CI/CD workflows for the WebdriverIO Desktop & Mobile Testing repository.

## Release Workflow

The `release.yml` workflow handles both manual and automated releases using the reusable `_release.reusable.yml` workflow.

### Scopes

- **`electron`** - Releases `@wdio/electron-service`
- **`tauri`** - Releases `@wdio/tauri-service`, `@wdio/tauri-plugin` (NPM + crates.io)
- **`shared`** - Releases `@wdio/native-types`, `@wdio/native-utils` independently

### Version Types

- `patch`, `minor`, `major` - Stable releases
- `prepatch`, `preminor`, `premajor`, `prerelease` - Pre-releases

### Manual Trigger

1. Go to Actions → Release
2. Click "Run workflow"
3. Select scope, version type, and dry run option
4. For dry runs, set `dry_run: true` to preview without publishing

### Autorelease

Automated releases trigger when CI completes on `main` with release labels on merged PRs. The `release-preview.yml` workflow runs on PRs to show what will be released.

**Release Labels:**

- **Scope labels** (prefix `scope:`):
  - `scope:electron` - Release Electron packages
  - `scope:tauri` - Release Tauri packages

- **Bump labels** (prefix `bump:`):
  - `bump:patch`, `bump:minor`, `bump:major`

- **Release type labels** (prefix `release:`):
  - `release:prerelease` - Use with bump labels for prerelease versions
  - `release:stable` - Graduates a prerelease to its stable version; bump labels are ignored

**Examples:**

- `scope:electron` + `bump:major` → Electron packages at major bump
- `scope:tauri` + `bump:minor` → Tauri packages at minor bump

**Default behavior:** If only scope is specified, uses `minor` bump.

**Preview workflow:** When a PR has release labels, the `release-preview.yml` workflow shows what packages would be released and their new versions.

## Dry Runs

Always run with `dry_run: true` first to verify:

- Correct packages will be released
- Version numbers are as expected
- Changelog entries are correct

## Required Secrets

| Secret            | Required       | Purpose                          |
| ----------------- | -------------- | -------------------------------- |
| `DEPLOY_KEY`      | All releases   | SSH key for pushing tags/commits |
| `CRATES_IO_TOKEN` | Tauri releases | Publishing Rust crates           |
| `OLLAMA_API_KEY`  | Optional       | LLM-enhanced release notes       |

## Required Variables

| Variable       | Required             | Purpose                                                                                                          |
| -------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `OLLAMA_MODEL` | Every releasekit run | The release notes model, e.g. `minimax-m3.1-flash:cloud`. Change it in the repository settings to switch models. |

## Architecture

```
release.yml
    ├── gate (autorelease only)
    └── _release.reusable.yml
            ├── Checkout (SSH or read-only)
            ├── Setup Node.js/pnpm
            ├── Install dependencies
            ├── Setup Rust (tauri scope only)
            ├── Install GTK (tauri scope only)
            ├── Build packages (by scope)
            ├── Configure Git
            ├── Run releasekit (version + publish)
            └── Summary (outputs results)
```

### Branch Targeting

The `--branch` flag is passed to releasekit to ensure pushes go to the correct branch, not the hardcoded `main` in `releasekit.config.json`.

### LLM Enhancement

Release notes can be enhanced with LLM (Ollama). If `OLLAMA_API_KEY` is not set or authentication fails (401/403), the workflow falls back to raw changelog entries gracefully.

The model comes from the `OLLAMA_MODEL` repository variable: `releasekit.config.json` reads it as `{env:OLLAMA_MODEL}`. releasekit needs it only when it writes release notes, so the steps that do pass the variable, and a local run that writes notes needs it exported. The release preview skips release notes, so it runs without it.

## Fork PRs That Change Tauri

The macOS CrabNebula E2E suite needs `CN_API_KEY`, which GitHub withholds from forks. On a fork PR that changes Tauri, `crabnebula-verify.yml` posts a required `CrabNebula / macOS` status, which blocks the merge until a maintainer verifies the PR.

Verifying runs the fork's code with the key, so review the diff first. `fork-risk-scan.yml` scans every fork PR without running its code. Its `Fork Risk Scan` status gives only the number of findings; the findings themselves are in the Security tab. Look for:

- dependencies from outside the registries
- unexpected `preinstall` or `postinstall` scripts, or a `.pnpmfile.cjs`
- new `build.rs` files or `[build-dependencies]`
- changes to `.github/`
- code that reads environment variables and sends them over the network

Then add one label:

- **`crabnebula:run`**, the usual choice. `crabnebula-mirror.yml` squashes the reviewed head onto `main` in a new internal branch, keeping `main`'s `.github/`, and `crabnebula-mirror-run.yml` runs the macOS CrabNebula suite there with `CN_API_KEY` as its only secret, reports the result as `CrabNebula / macOS` and deletes the branch. A PR that changes only workflows gives the run nothing to test, so the status asks for `crabnebula:verified` instead.
- **`crabnebula:verified`**, your word that the PR passes, for example after running the suite locally with the key.

Don't verify by opening an internal PR from the fork's code. That run gets every secret, including `TURBO_TOKEN` and `DEPLOY_KEY`, not just `CN_API_KEY`.

A new push removes both labels, so verify again after any change. If `CN_API_KEY` leaks, rotate it.

## Other Workflows

- **`ci.yml`** - Build, test, lint
- **`crate-drift.yml`** - Nightly build of our Rust crates' current source against fresh dependencies
- **`upstream-fixes.yml`** - Weekly check for closed upstream issues that our workarounds and blocked issues still mention
- **`release-preview.yml`** - Preview release outcome on PRs with release labels
- **`wdio-v9.yml`** - Checks the maintenance WebdriverIO major, v9: builds, type-checks and unit-tests the packages on the `minimum` catalog nightly and on PRs that touch them, and runs the Linux package tests with the fixtures on `minimum` weekly, when dispatched, on a PR with the `ci:wdio-v9` label, or when a release label (`release:prerelease`, `release:stable` or `release:immediate`) is added to a PR
