---
name: build-native-service
description: Builds a new @wdio/<framework>-service from an agreed plan, one PR at a time - skeleton, app-side plumbing, E2E in CI, features with proof, and the first release. Use when asked to build, scaffold or continue a new service that has a plan or tracking issue. Without a plan, use plan-native-service first. To add to an existing service, use extend-feature-across-services.
---

# Build a Native Service

This builds a new service from the plan that [plan-native-service](../plan-native-service/SKILL.md) produced: a tracking issue with a decision for every standard feature, and the PRs in order.

**Check the plan first.** Compare its feature table with [service-features.md](../../../docs/architecture/service-features.md) as it is now. If there's no plan, or a feature has no decision, go back to the planning skill. Then find the next unfinished PR and build only that one.

If something in the plan turns out to be wrong, update the issue. If that means leaving out a feature or doing it later, ask the user first.

| PR | Steps |
| --- | --- |
| Skeleton | [1](#1-skeleton), [2](#2-plumbing), [3](#3-fixture-app-and-e2e) |
| Features | [4](#4-features) |
| Another platform | [2](#2-plumbing), [3](#3-fixture-app-and-e2e) |
| Release | [5](#5-release) |
| Every PR | [Before each PR](#before-each-pr) |

## 1. Skeleton

Start from the closest service in the plan, but check each file against the shared packages as you copy it. The older services keep copies of things that are now shared, and gaps that have open issues. Copy the shape, not the gaps.

[package-structure](../../../docs/architecture/package-structure.md) has the layout, `package.json` and exports, and [service-architecture](../../../docs/architecture/service-architecture.md) says what the launcher and the worker each do. Beyond those:

- **Keep it private.** Set `"private": true` in each of the service's `package.json` files, `publish = false` in each `Cargo.toml` and `publish_to: none` in each `pubspec.yaml`, so that none of it is released before the last PR. Don't do this to a new shared package that existing services use, or their next release can't be installed. It needs its npm package and [release setup](ci-and-release.md#release) before the PR that extracts it merges.
- **Base class:** extend `BaseLauncher` from `native-core` on desktop and `MobileBaseLauncher` from `native-mobile-core` on mobile.
- **Types:** put them in `packages/native-types/src/<framework>.ts`, export them from its `index.ts` and add them to the `WebdriverIO` namespace there, as the other services do. The parity test reads `<Framework>ServiceAPI` and `<Framework>MockInstance`, so use those names and declare every method in them.
- **Capabilities type:** `<Framework>Capabilities` is a plain interface. The bundler can't build one that extends `Capabilities.RequestedStandaloneCapabilities`, so combine them in a type alias.
- **Options:** merge service-level and capability options in one place, and read only the merged ones.

### State for each instance

Keep the connection, mocks, current window and options for each instance from the first commit, even though multiremote comes in a later PR. Adding that afterwards means rewriting the worker.

- **Launcher:** read capabilities with `normaliseInstanceCaps()`, which handles all three shapes. For a WebDriver server you started, set `hostname` and `port` on the `connectionTarget` it returns, not on the capabilities, where WebdriverIO ignores them in multiremote. For Chromedriver, which WebdriverIO starts itself, the debugger address does go in the capabilities.
- **Worker:** run the setup with `forEachInstance()`, and install the root API separately with `runOnEachInstance()`.
- **`onPrepare` or `onWorkerStart`:** a value set in `onPrepare` reaches every worker, and one set in `onWorkerStart` reaches only that worker. Start an app or driver in `onWorkerStart`, and stop it in `onWorkerEnd`, unless one can serve the whole run. Remove its temporary files when you stop it.
- **Mobile:** `MobileBaseLauncher` gives a worker one device, and multiremote needs one for each instance ([#446](https://github.com/webdriverio/desktop-mobile/issues/446)). Check whether that's done before you build on it.

### Standalone sessions

`session.ts` calls the launcher and worker hooks itself, so wire up each new one there. On mobile, `createMobileSession()` does it.

If startup fails, delete the session with `safeDeleteSession()`, then call `failStartup()` with the steps that stop processes. It rethrows the original error along with any from those steps. Bound the launcher's `onComplete` with `boundedOnComplete()`. All three are in `native-utils`.

## 2. Plumbing

How the service reaches the app. Read the one that fits:

- [plumbing-cdp.md](plumbing-cdp.md): Chromium and WebView2 apps, such as Electron and Electrobun
- [plumbing-wry.md](plumbing-wry.md): a WebDriver server and plumbing inside the app, such as Tauri and Dioxus
- [plumbing-mobile.md](plumbing-mobile.md): Appium, such as React Native and Flutter

Ports, drivers and processes follow the shared patterns in [docs/architecture/](../../../docs/architecture/README.md#shared-patterns). For a platform or mode that the service doesn't support, throw a `SevereServiceError` in `onPrepare` that says so. Pass the platform in, so that tests can cover each branch on any machine.

## 3. Fixture app and E2E

Build the fixture app from [fixture-apps.md](fixture-apps.md), with everything the plan's tests need. Then set up its E2E job from [ci-and-release.md](ci-and-release.md#e2e-jobs).

The job is **required from its first PR**: add it to the `needs` of `ci-status` in `ci.yml`. Don't use `continue-on-error`. If a platform is blocked upstream, leave its job out, and have the service refuse to run there.

## 4. Features

For each feature in the PR, in every mode and on every platform the plan lists:

1. Write the E2E test from the plan, and see it fail.
2. Build the feature with the shared helper, if there is one. Use the same names, options, results and errors as the other services.
3. See the test pass, then check that it fails again if you empty the method or ignore the option.
4. Add unit tests, including one that changes one multiremote instance and checks that the other is unaffected.
5. Document it in the service's README or `docs/`, with anything that the app has to add. Don't call it supported anywhere until its test runs in the required job.
6. Tick it off in the tracking issue.

Every option in the types has to do something. Add an option to the types in the PR that makes it work, not before.

**When upstream blocks a feature,** follow the [file-upstream-gap skill](../file-upstream-gap/SKILL.md): keep its issue open, and add a test that asserts today's broken behaviour, so that it fails when the fix arrives. Throw a clear error if a user calls it, and list it in the README.

**When you find a bug in the service you copied from,** it's probably still there. Fix it in its own PR, or open an issue.

## 5. Release

1. Run the [audit-native-service skill](../audit-native-service/SKILL.md) on the service. Fix what it finds, or ask the user about it. Do this before the release setup, so there's time to fix things.
2. Add the package test, and the release setup, from [ci-and-release.md](ci-and-release.md#package-tests).
3. Finish the docs: the service's README and `docs/`, the READMEs of its crates and plugins, and the root `README.md`, [ROADMAP.md](../../../ROADMAP.md), [e2e-testing](../../../docs/e2e-testing.md) and [the architecture overview](../../../docs/architecture/README.md).
4. Make the packages public, with the version from the plan.
5. Open an issue for telling people about it: the framework's own testing docs, and a page on webdriver.io next to the other services' (#30 and #458 are examples).

### Find every place that lists the services

Some places name each service, and nothing fails if you miss one. List them with the closest service, and check each result:

```sh
git grep -l <closest-service> -- ':!packages/<closest-service>*' ':!fixtures/*/<closest-service>*' ':!e2e/test/*' ':!*CHANGELOG*'
```

## Before each PR

- [ ] The checks in [AGENTS.md](../../../AGENTS.md#before-you-push) pass, and so do the tests of any other service whose shared code you changed
- [ ] `FRAMEWORK_SPECIFIC` and `GAPS` in [`test/service-api-parity.spec.ts`](../../../test/service-api-parity.spec.ts) match, with an issue for every gap
- [ ] The new files' names contain the framework's name, and [`test/scripts/detect-changes.spec.ts`](../../../test/scripts/detect-changes.spec.ts) covers them
- [ ] Every new crate commits its `Cargo.lock`
- [ ] Every feature in the PR has an E2E test in a required job, and nothing in the docs goes further than the tests do
- [ ] The tracking issue is up to date

## Common mistakes

- **Starting from the wrong service.** A Chromium app doesn't need a driver crate, and a WebKit one can't use CDP. The plan settles this in its first step.
- **Extracting too early.** Two services that look alike may differ where it matters. Compare what they do first ([ADR 0003](../../../docs/adr/0003-copy-first-rule-of-three.md)).
- **Mocking a thin wrapper in unit tests.** If a service module only wraps `native-core`, mock `@wdio/native-core`. Otherwise the test starts real processes.
- **Not awaiting `LogWriter.close()`.** It's async, so await it in `onComplete`. A test that fakes the stream has to call `end`'s callback, or it hangs.
- **Tests of environment variables in Rust** affect each other when they run in parallel. Keep them in one test, or restore the value.
