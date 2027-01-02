---
name: plan-native-service
description: Plans a new @wdio/<framework>-service before any of it is built. Works out how to drive the framework, tests the risky parts in a spike, gives every standard feature a decision, and drafts the issue to build from. Use when asked to add support for a new desktop or mobile framework, to start a service from ROADMAP.md, or to find out whether a framework can be automated.
---

# Plan a Native Service

This plans a new service. [build-native-service](../build-native-service/SKILL.md) then builds it from the plan.

Several features were missing from earlier services because nobody had decided anything about them: the plan listed packages and PRs, and multiremote wasn't in it. So the main result here is a table with a decision for **every** standard feature.

The plan ends as a [draft issue](#7-write-it-up). Don't write production code, and don't open issues until the user agrees to them.

## 1. Read what exists

- [ROADMAP.md](../../../ROADMAP.md) has the framework's planned approach, and `docs/design/` may have a design. Where a design settles something, follow it. It still needs the feature table, since a design can leave features out too.
- [service-features.md](../../../docs/architecture/service-features.md) is the standard the service has to meet.
- [The architecture docs](../../../docs/architecture/README.md) show how each existing service reaches its app, and [docs/adr/](../../../docs/adr/) why.
- The open issues of the service closest to this one. Its gaps are the ones you'd copy.
- The framework's own source. Clone the release you'll support, outside this repo, and keep it open: most questions below are answered there, not in its docs.

## 2. Work out how to drive the app

Answer these for **each platform**. One framework can need a different answer on each, as Electrobun does.

**What drives the UI?**

| The app | Drive it with | Closest service |
| --- | --- | --- |
| Runs on Chromium, or WebView2 with a DevTools port | Chromedriver or msedgedriver, with CDP for what they can't reach | Electron, Electrobun |
| Uses WebKitGTK that WebKitWebDriver can start | WebKitWebDriver | Electrobun on Linux |
| Uses a system webview that no driver can reach, such as WKWebView | A WebDriver server inside the app | Tauri if the framework has plugins, Dioxus if not |
| Runs on Android or iOS | Appium | React Native, Flutter |
| Draws its own desktop UI, with no DOM | Nothing here does this yet. It needs its own driver, so the spike decides whether there's a service at all | None |

On mobile, also ask whether the widgets are native. If they are, `browser.$` works as it is. If the framework draws them itself, as Flutter does, it needs its own finders.

**How do `execute` and `mock` reach the app's code?** Look for a way to run code where the app's own functions live, then use the [mock tiers](../../../docs/architecture/service-features.md#mocking) to choose. Being able to run code isn't enough for Tier 1: it has to be able to replace a function.

**What does the app have to add?** A plugin, a crate or a Dart package is a package this repo has to publish. Also note whether it works only in debug builds.

**Is it a service that others will extend?** A base, such as the generic mobile service, defines the API for the services built on it, and may have no app code to reach. Plan how they'll extend it, and how the existing services move onto it without a breaking change. The parity test expects every service to have `execute` and mocks, so a base without them needs a change there too.

## 3. Test the unknowns

Build a throwaway app and scripts in `/spike/`, which is gitignored. Answer each question with something that ran, on each platform you can, and note the framework source that explains it as `file:line`:

- [ ] A driver finds and clicks an element, headless, as in CI.
- [ ] A script runs in the app and returns a value, and a function that the app calls gets replaced.
- [ ] **Two copies run at once,** each driven separately. Look for a fixed port, a shared profile or data folder, and a single-instance lock. Parallel workers and multiremote both depend on this, and it's the hardest thing to add later.
- [ ] A deeplink reaches the running app, not a new copy of it.
- [ ] A second window, or a webview context on mobile, can be listed and driven.
- [ ] Both log channels can be read: the native process or device, and the webview or JavaScript console.
- [ ] The app builds and starts in a CI runner, in a reasonable time.

Mark anything you couldn't run **unconfirmed**, and make it an early step of the build.

When something doesn't work, find the cause before you call it blocked. Search the framework's issues, open and closed, as a closed one often explains today's behaviour. [file-upstream-gap](../file-upstream-gap/SKILL.md) covers how to prove it.

## 4. Decide on every feature

Make the table from [service-features.md](../../../docs/architecture/service-features.md) as it is now, not from memory or from another service. Give a row to every method in its API table, every heading under **Features** and **Features that depend on the framework**, and every option. Multiremote and parallel workers are separate rows.

| Decision | Meaning | What the row needs |
| --- | --- | --- |
| Build | It will work as the standard says | How, the E2E test that will prove it, and the PR it's in |
| Doesn't apply | The framework has no such concept | The reason |
| Blocked | It needs an upstream fix first | The upstream issue, and the test that will notice the fix |

- Cover each platform and [mode](../extend-feature-across-services/SKILL.md#modes) the service will support. Where one differs, say so in the row.
- For a base, decide each row twice: for the base used by itself, and for the services that extend it. Say which side owns the work.
- There's no "later". Slow CI, needing a second device, or another service lacking the feature isn't a reason to leave it out. If you think a feature should wait, mark it "Build" and [ask the user](#7-write-it-up). If they agree, it gets an issue, and the service stays below 1.0 until it's done.
- Name a test that would fail if the feature did nothing. "Doesn't throw" isn't one. If you can't think of a test, you don't yet know how the feature will work.
- The fixture app is part of the plan: list what it needs for those tests, such as a URL scheme, a second window or a function to mock.

**The version follows from the table.** 1.0 means that every feature works on every platform the service supports. Make the first release `1.0.0-next.0` if you can build everything, or `0.1.0` if upstream blocks a lot of it.

## 5. Settle the design

- **Names:** the framework's name in lowercase with hyphens is used everywhere, such as `packages/<framework>-service`, `e2e/test/<framework>/` and `scope:<framework>`, since CI finds a service's files by it. The API uses camel case: `browser.reactNative` and `wdio:reactNativeServiceOptions`. [package-structure](../../../docs/architecture/package-structure.md#naming) covers packages and crates.
- **Options:** reuse the names that other services have. `driverProvider` values follow [ADR 0001](../../../docs/adr/0001-driver-provider-naming.md).
- **Shared code:** list the helpers you'll use, from [the table in the extend skill](../extend-feature-across-services/SKILL.md#3-design-it-once). If this service would be the third to need the same logic, plan to extract it first ([ADR 0003](../../../docs/adr/0003-copy-first-rule-of-three.md)).

## 6. Split it into PRs

Base every PR on `main`, and keep `main` releasable: the service's own packages stay private until the last PR. A new shared package is public from the PR that extracts it, since the next release of the existing services depends on it.

1. **Shared code,** if anything has to be extracted. The existing services move onto it in the same PR.
2. **Skeleton:** launcher, worker, session and types, with `execute`, the fixture app, and an **E2E job that's required in CI** on the platform that's cheapest to run. State is kept per instance from the start.
3. **Features,** in groups that make sense to review together. Each comes with its E2E test and docs. Do parallel workers and multiremote first, as they shape the rest.
4. **Other platforms,** one PR each if they need their own CI setup, as Android and iOS do.
5. **Release:** package tests, the remaining docs, release setup and the [audit](../audit-native-service/SKILL.md).

The E2E job comes before the features on purpose. In earlier services it came last, so features were finished without proof that they worked.

If getting the app to build and run in CI is the biggest risk, run the spike's app in CI from a throwaway branch before the skeleton PR. The skeleton still includes the required E2E job.

## 7. Write it up

Draft one tracking issue with these parts. A design that's too long for it goes in `docs/design/`.

1. **Approach:** the answers from step 2, by platform, and which service to start from.
2. **Features:** the table from step 4.
3. **PRs:** a checklist, in order. Every "Build" row is in one of them.
4. **Spike findings:** what you ran, what it showed, and what's still unconfirmed.
5. **Blocked by upstream:** each gap with its cause and the framework's issue. If it has none, draft one with the [file-upstream-gap skill](../file-upstream-gap/SKILL.md).

Show the user the draft, with the decisions that are theirs:

- anything you'd leave out or do later, with what it would cost to do now
- platforms to support, and the first version
- names that will be hard to change
- upstream issues to open

Before you finish, compare the table with service-features.md again. Every method, feature and option has a row, and every row has what its decision needs.
