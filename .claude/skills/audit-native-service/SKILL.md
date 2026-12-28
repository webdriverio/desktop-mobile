---
name: audit-native-service
description: Checks one @wdio service against the repo's feature standard, and reports which features are proven, unproven, broken or missing, with evidence for each. Use when asked to audit a service, find its feature holes or test gaps, check whether it's ready for 1.0, check that its docs match what it does, or review a new service before its first release.
---

# Audit a Native Service

This checks one service against every feature in [service-features.md](../../../docs/architecture/service-features.md). To check one feature against every service, use [extend-feature-across-services](../extend-feature-across-services/SKILL.md) instead.

A method that exists and has unit tests can still not work. Look for proof that each feature works, and for ways it could fail, rather than for signs that someone built it.

The audit ends with a [report](#6-report). Don't fix anything, open issues or edit existing ones unless you were asked to.

## 1. List what to check

Build the list before you look at any tests, so that nothing is left out because it was never tested. Give each of these a row:

- Every feature in the standard, including the ones the service doesn't mention. Multiremote and parallel workers are separate rows.
- Every method and option in the service's types, `packages/native-types/src/<service>.ts`, including the options it inherits.
- Every other claim in its README and `docs/`, such as a platform it supports or something it sets up by itself.

Then list the modes and platforms it supports, from [Modes](../extend-feature-across-services/SKILL.md#modes). A row needs an answer for each.

Read the service's open issues now as well, including the shared ones that cover several services. Check each one against the code before you rely on it: part of it may be fixed already.

## 2. Find the proof

For each row, find the E2E test, then answer all three:

1. **Does it run in a required job?** Follow it from the spec to CI: the `specs`, `exclude` and `TEST_TYPE` cases in `e2e/wdio.<service>*.conf.ts`, then the `test-type` values that `ci.yml` passes, then the `needs` list of the `ci-status` job. A job missing from that list is allowed to fail, so it proves nothing for its platform.
2. **Would it fail if the feature did nothing?** Picture the method with an empty body, or the option ignored. These tests still pass:
   - ones that check that a method exists, or that a call doesn't throw
   - switching to the only window or context there is
   - setting an option to its default
   - finding a log line that another channel, or the command's own logging, also writes
3. **Does it pass only because of the fixture?** Look in `fixtures/e2e-apps/<service>` for anything that a user's app wouldn't have, such as a global or a handler that the service relies on. If there is, the docs have to ask for it.

A package test in `fixtures/package-tests/` shows that the published package installs and loads. It rarely proves a feature.

## 3. Try to break it

Read the code of every row, proven or not, from the public method or option to its effect. A test proves only the case it runs.

- **Options:** find where each one is read, at the service level and on a capability. One that's declared but never read does nothing.
- **Two of everything:** walk two workers, and then two instances, through the code. Look for a port, device, target, window or log file that both would pick. Then let one worker finish and a third start while the other is still running.
- **Standalone:** `session.ts` runs only some of the hooks. Whatever the others set up is missing there.
- **Modes it doesn't support:** it should say so with a clear error, not half work.
- **The other services:** compare the code with the service that does this best. A step that one takes and this one doesn't, such as passing the device's ID, is often the bug.

When the code leaves a question open, answer it with something you can run:

- **A short script** that calls the real function, for logic such as choosing a device or a target. Keep it outside the repo.
- **The logs of a real CI run**, for how the app or driver behaves. Each E2E job uploads them. Use a run that took in this service, since jobs are skipped when a PR doesn't touch it:

  ```sh
  gh run view <run> --json jobs -q '.jobs[] | "\(.name): \(.conclusion)"'
  gh api "repos/{owner}/{repo}/actions/runs/<run>/artifacts?per_page=100" -q '.artifacts[].name'
  gh run download <run> -n <artifact> -D <folder outside the repo>
  ```

- **The source of the dependency**, at the version the fixture uses.
- **The real app, built by CI.** Except for Electron and Android, the CI run also uploads the fixture app it built, so you can run it without building it. A React Native or Flutter iOS build runs in a simulator, and a React Native one loads its JavaScript from Metro, so you can change `App.tsx` without a rebuild.

Test a serious bug in the real app before you call it confirmed. If you can't, mark the verdict **unconfirmed** and say what would settle it. Stop and delete everything you started, such as simulators.

## 4. Give each row a verdict

| Verdict | Meaning | Evidence it needs |
| --- | --- | --- |
| Proven | A test in a required job shows its effect | The test, and the job |
| Unproven | The code looks right, but no such test exists | The code, and what the existing tests miss |
| Broken | It doesn't do what the standard or the docs say | The code path, and how you reproduced it |
| Missing | Not built | Where it should be |
| Doesn't apply | The framework has no such concept | The reason |
| Blocked | Needs an upstream fix first | The upstream issue, and the test that will notice the fix |

- If modes or platforms differ, give each its own verdict. One proven mode doesn't cover the rest.
- Only an E2E test in a required job makes a row "Proven". A unit test, a closed issue or a tick in the README doesn't. The exception is something that never reaches the app, such as `getMockName()` or a setup check: a unit or integration test in a required job is enough.
- Report what a user could hit. Leave out hypothetical edge cases, and code that you'd only have written differently.

## 5. Check the docs in both directions

- **Claims without proof:** anything the docs offer that isn't "Proven". They should say so, or link the issue.
- **Limits without docs:** anything you found that a user would trip over, such as code the app has to add, or a kind of script that can't run.

## 6. Report

Give the user, in this order:

1. **The answer in a few sentences:** how much is proven, and what matters most. For a 1.0 check, what blocks it: anything broken, missing or unproven in the standard. List apart any gap that [add-native-service lets 1.0 ship with](../add-native-service/SKILL.md#when-the-cost-gate--not-upstream--defers-a-standard-feature): committed follow-up work that's in the README and `ROADMAP.md`, and has an issue.
2. **New findings,** worst first: every gap that has no issue, whether it's broken, missing, unproven or undocumented. For a bug, say what a user would see, the cause as `file:line`, how you confirmed it, the smallest fix, and which other services share the code. For the rest, a line each is enough.
3. **The table:** a row for each feature, with its verdict, evidence, and issue if there is one. Group the methods and options that share a verdict.
4. **Issues to update:** ones that are partly done, wrong or missing something you found.
5. **What to do next,** in order: bugs, then missing features, then tests. Group small tests that need the same fixture change. If a fix belongs in shared code, or other services need it, hand it to [extend-feature-across-services](../extend-feature-across-services/SKILL.md).

Before you finish, check the report against the list from step 1. Every row has a verdict, and every gap has an issue or is in the new findings.
