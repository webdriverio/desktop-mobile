# CI and Release

## How CI finds the service

`scripts/detect-changes.ts` lists the services from `packages/*-service`, and matches changed files to them by name. You add nothing to it, as long as every file has the framework's name where it looks:

- `packages/<framework>-*`
- `e2e/test/<framework>/` and `e2e/wdio.<framework>*.conf.ts`
- `fixtures/e2e-apps/<framework>*/` and `fixtures/package-tests/<framework>*/`
- `.github/workflows/_ci-*-<framework>-*.reusable.yml`

A file it can't place runs every service's tests, and the run's summary names it. In [`test/scripts/detect-changes.spec.ts`](../../../test/scripts/detect-changes.spec.ts), add the service to `SERVICES` and give it some paths.

## E2E jobs

1. Copy the workflows of the closest service: one that builds the fixture app, and one that runs the suite.
2. Add the jobs to `ci.yml`. They run only when the service is affected:

   ```yaml
   if: fromJSON(needs.detect-changes.outputs.runs)['<framework>'] && needs.detect-changes.outputs.run_lint_only != 'true'
   ```

3. Add **every new job** to the `needs` of `ci-status`, the builds as well as the tests. If a build fails, the tests after it are skipped, and `ci-status` passes a skipped job.
4. Upload the logs, so that a failure can be read later. For a build job, upload the app too, so that it can be run elsewhere.
5. Check that the suite ran. Open the job's log and find the new specs in it: a script that ends early, or a config that matches no files, can pass.

Run every variant that the plan has a test for, such as `multiremote`, `standalone` and `deeplink`. Each `TEST_TYPE` in the config needs an entry in the job's `test-type` list, or it never runs.

The config starts from the closest service's too. Set `displayServerEnabled: false` on mobile. [service-features](../../../docs/architecture/service-features.md#headless-and-ci) covers displays on Linux.

### Android

One job on `ubuntu-latest` builds the app and runs the tests.

- Turn on KVM. When you free disk space, keep `/usr/local/lib/android`.
- `android-emulator-runner` runs each line of its script in a new shell, so a variable set on one line is gone on the next. Keep anything that needs it on one line.
- It starts one emulator. The [mobile design](../../../docs/design/mobile-service-convergence.md) has a way to start a second on the same runner.

### iOS

Two jobs on `macos-latest`. Building the app on the runner that tests it makes Appium's first session time out.

- Pack the `.app` with `tar`, as uploading it directly loses its links and permissions. Name it by `run_id` alone, or a rerun of only the failed jobs can't find it.
- Never rely on one simulator name, since runner images drop old devices. Look for the one you want, fall back to the newest iPhone, and use its UDID from there on.
- Run `xcrun --show-sdk-version` before the first session, as the first call is slow.

### Installing Appium drivers

Installing one that's already there fails, so check `appium driver list --installed` first.

## Package tests

A package test installs the packed service into `fixtures/package-tests/<framework>-app` and runs one small spec. It does nothing until all of these are done:

- [ ] `scripts/test-package.ts` has the service, with the shared packages it depends on
- [ ] The root `package.json` has a `test:package:<framework>` script
- [ ] A CI job in `ci-status` runs it. On mobile, that's the end of the E2E job, where a device is already running

Mobile fixtures use ES modules only.

The Docker tests for each Linux distribution (`_ci-package-docker-*`) are only for services whose apps use the system's webview, as its packages differ between distributions. An app that brings its own renderer doesn't need them.

## Release

[releasing.md](../../../docs/releasing.md) explains how releases work, and [how a new package gets its first version](../../../docs/releasing.md#first-release-of-a-new-package). For a new service:

1. **Ask the wdio npm admin to create each npm package,** and to set up trusted publishing for `webdriverio/desktop-mobile` and `release.yml`. The workflow can't create one, and the release fails without it. This waits on someone else, so open the issue early (#328 is an example). A new crate needs nothing.
2. **`releasekit.config.json`:** add the scope to `scopeLabels`. If the service has several packages, also add a group. Packages that users don't install themselves go in `skipPackages`.
3. **`release.yml` and `_release.reusable.yml`:** add the scope to the list of choices, and a build command for it. An unknown scope stops the release. A service with crates or a Dart package needs those toolchains set up too.
4. **`.github/releasekit/release-notes.liquid`:** if the app adds a package of its own, list it in `own_releases`.
5. **Labels:** create `scope:<framework>`, and add it to the PR template.
6. **Make the packages public:** remove `private`, `publish = false` and `publish_to: none`, but keep them in the fixtures.

Don't write release notes or a changelog, as ReleaseKit does both.
