# CI Flake Log

A running record of **transient / environmental CI failures** — the ones that pass on
re-run and aren't caused by the PR under test — plus the **silent-reliability traps** that
make CI lie (spurious reds from poisoned caches, false greens from truncated scripts). The
goal is to categorise them, track how often each class recurs, and drive the classes down
over time to raise the **first-time pass rate** of CI.

The [triage-ci-failure skill](../.claude/skills/triage-ci-failure/SKILL.md) has the steps for finding out why a job
failed, and for updating this log. Each class has an ID: `F` for a transient failure, `E` for one that a retry won't
clear, and `C` for a cache or silent-pass trap. Each time one was seen is in
[ci-flake-occurrences.md](./ci-flake-occurrences.md).

## A. Transient reds (retry usually clears)

### F1: Tauri macOS DirectEval flake (#540)

- **Signature:** `Error: Script execution timed out` (~26 s gap between `runJavaScript` calls on the idle headless run loop); earlier variant `A JavaScript exception occurred (code 4): Completion handler … no longer reachable`
- **Jobs typically hit:** `E2E - Tauri [macOS-ARM] - standalone / deeplink`, `Package - Tauri [macOS-ARM]`
- **Status / fix:** **Fixed** in #553; #540 and #569 are closed

### F2: Electron E2E teardown/hang

- **Signature:** `Timeout reached, continuing the build`; session healthy through `deleteSession()`, dies at teardown
- **Jobs typically hit:** `E2E - Electron [Windows / Linux] - forge / builder / script`
- **Status / fix:** Unfixed — needs a session-close/teardown investigation

### F3: Docker distro transient

- **Signature:** bridge `Error: Timeout`, mirror/network drop (Void: `[reposync] failed to fetch …` for both mirrors, a download error, or a stall until the 45-minute job timeout; a `[reposync]` error for one mirror alone isn't the failure, so read on to the error after it), or job log unavailable (`status 404`)
- **Jobs typically hit:** `Package - Tauri / Dioxus (Docker) [Void / Fedora]`
- **Status / fix:** Ambient (distro mirror / network / bridge timing). Void lists two mirrors, and xbps skips one whose index fails to sync (#1029)

### F4: Flutter iOS teardown exit-1

- **Signature:** test **passes** (`✓ should …`) then process exits `1` at teardown
- **Jobs typically hit:** `E2E - Flutter [iOS] - standard`
- **Status / fix:** Unfixed — teardown exit-code

### F5: Electrobun macOS CEF new-browser-info timeout

- **Signature:** `cef/libcef/browser/browser_info_manager.cc:858 Timeout of new browser info response for frame …` (multi-view)
- **Jobs typically hit:** `E2E - Electrobun [macOS-ARM] - standard`
- **Status / fix:** CEF isolation gaps (upstream); umbrella #320

### F6: Electron-forge packaging no-binary

- **Signature:** forge packaging produces no binary (prune-related, flaky)
- **Jobs typically hit:** `Package / E2E - Electron [*] - forge`
- **Status / fix:** Mitigated by prune-disable (#521); watch for recurrence

### F7: Runner disk-full / teardown race

- **Signature:** `ENOSPC`; Windows process-teardown races
- **Jobs typically hit:** any
- **Status / fix:** Ambient runner capacity

### F8: Dependabot red-on-first-run

- **Signature:** dependency-bump PRs go red, clear on re-run
- **Jobs typically hit:** various
- **Status / fix:** Ambient; re-run

### F9: Android launcher dialog covers the app

- **Signature:** `Error: element ("~counter") still not displayed after 30000ms`, and in the package test `✖ should find a native element via accessibility id`. Specs that only use `execute` or `mock` pass. Tell: in the `e2e-logs-react-native-*` artifact, `page-source.log` holds only a dialog that says `Pixel Launcher isn't responding`, or names another system app, such as `googlesdksetup`
- **Jobs typically hit:** `E2E - React Native [Android] - standard` (either architecture)
- **Status / fix:** Partly fixed, #1369. The emulator's launcher hangs, and Android's dialog stays on top of the app for the rest of the job, so spec retries fail too. #1360 turns these dialogs off after the emulator boots, but one can still get past it, as on #1367

### F10: Unit/integration suite hang (SIGINT/130)

- **Signature:** tests pass, then `ELIFECYCLE Command failed with exit code 130` / `Failed: @wdio/<svc>#test:unit` — the suite is killed (step timeout), not a failing assertion; suspect an integration-test port/teardown hang
- **Jobs typically hit:** `Unit [*]`
- **Status / fix:** Ambient; **green on main** (`fileParallelism: false` port isolation)

### F11: RN iOS E2E intermittent spec fail

- **Signature:** 1 of N specs intermittently fails (most pass); exact spec varies — signature TBD, refine on recurrence
- **Jobs typically hit:** `E2E - React Native [iOS] - standard (old / new-arch)`
- **Status / fix:** Intermittent; RN iOS mobile-E2E timing (simulator / WDA / Appium)

### F12: Tauri Windows cold `tauri-driver` install

- **Signature:** `Installing tauri-driver via cargo...` → `Attempt 1/3 failed … Command timed out after 300000ms` → on retry `Error: Failed to bind: can not listen to address: 127.0.0.1:4444`
- **Jobs typically hit:** `E2E - Tauri [Windows] - standalone` (official provider; embedded + CrabNebula green in the same job)
- **Status / fix:** Unfixed. The official provider auto-installs `tauri-driver` with an uncached `cargo install` inside the 300 s per-spec timeout. The retry doesn't reap the timed-out attempt: the log shows two launchers starting `tauri-driver` on 4444. Fix candidates: install `tauri-driver` in a cached step before the specs; kill the attempt's process tree on timeout

### F13: Electron Windows multiremote shared profile

- **Signature:** one multiremote instance has no CDP bridge (`CDP bridge is not available, API is disabled`; since #814 `CDP bridge could not connect to the main process`) after `Retrying 1/3` at session start, while the other instance works. Tell: in the `e2e-logs-windows-*` artifact, the failing worker's `multiremote-*/` folder holds one `wdio-chrome-0-N-<ms>` profile, a passing worker's holds two
- **Jobs typically hit:** `E2E - Electron [Windows] - builder / forge`
- **Status / fix:** Upstream. `@wdio/utils` names each Windows Chrome profile `wdio-chrome-<worker>-<Date.now()>`, so two instances started in the same millisecond share one, and the second Electron quits on its single-instance lock (webdriverio/webdriverio#16241). **Fixed** by webdriverio/webdriverio#16242 in WebdriverIO 10.2.0, which the catalog has

### F14: Tauri Windows embedded window outer size

- **Signature:** `✖ should set the outer size in logical pixels without shrinking the viewport` — `expect(received).toBeLessThanOrEqual(expected)`, `Expected: <= 1`, `Received: 104` or `208`, in all three spec retries. The external provider passes in the same job
- **Jobs typically hit:** `E2E - Tauri [Windows] - window` (embedded provider)
- **Status / fix:** Cause in #1021: the embedded driver's Set Window Rect returns once the native window has resized, before the WebView2 viewport has, so the page can still report the old size. Unfixed; rerun clears

### F15: Tauri Windows CrabNebula late plugin

- **Signature:** `Tauri plugin not available. Make sure @wdio/tauri-plugin is installed and registered in your Tauri app.` on the first test of a spec in the first batch, on all three attempts. The worker log (`crabnebula-standard-tauri\<spec>-0-N.log`) shows the plugin check returning `false` for about 55 s. The external and embedded passes in the same job pass
- **Jobs typically hit:** `E2E - Tauri [Windows] - standard` (CrabNebula provider)
- **Status / fix:** Unfixed, cause unknown. `window.wdioTauri` appears about 55 s late in one or two of the five apps that start together, while specs in later batches find it at once. Waiting longer in the service would hide the delay. Rerun clears

### F16: Unit tests time out on macOS Intel

- **Signature:** `TestTimeoutError: Test timed out in …`, in a test that differs from run to run (`@wdio/bundler`, `@wdio/native-cdp-bridge`, `@wdio/tauri-service`)
- **Jobs typically hit:** `Unit [macOS-Intel]`
- **Status / fix:** **Fixed** #1311: at most two test tasks run at once there. A rerun of an older run still fails, as it doesn't have the fix. If the log shows `--concurrency=2`, it's something else

### F17: Flutter iOS event not shown yet

- **Signature:** `✖ should emit an event the app reflects into the UI` — `Expected: "greeting:\"hi\""`, `Received: ""`, in all three spec retries
- **Jobs typically hit:** `E2E - Flutter [iOS] - standard`
- **Status / fix:** Unfixed, seen once. Likely a race in the test: `emitEvent.spec.ts` reads the text once, about 10 ms after the event, which may be before Flutter redraws. Fix candidate: wait for the text to change

**Allow-listed (expected red, not counted against pass rate):**

- **WebView2 150 elevated-host regression (#542 / WebView2Feedback #5645)** — runner Edge
  149→150 broke Windows CDP E2E for **official Tauri + Electrobun** providers (session
  timeout; by-design elevated-host hardening). Our **embedded** Tauri driver is immune.
  `E2E - Electrobun [Windows]` is `continue-on-error`; stopgap = fixed-version-149 pin.

## B. Deterministic failures — retry does NOT help; apply the fix

Retrying these only burns CI time: they fail the same way until the documented fix lands.
Not the PR's fault, but not flakes either.

### E1: Electron Windows vite 8 / Rolldown build (vite#10802)

- **Signature:** `RolldownError: … "fileName" … neither absolute nor relative paths … src/renderer/index.html` from `[plugin vite:build-html]`
- **Fix (do not retry):** **Fixed** PR #561 — canonicalise the package-test temp base on Windows (`realpathSync.native(tmpdir())`) so `config.root` matches vite's realpath'd input

### E2: Cargo.lock drift

- **Signature:** uncommitted lock → CI re-resolves → `time 0.3.48` broke `cookie` (E0119)
- **Fix (do not retry):** **Fixed** #391 — commit locks + pin `time 0.3.47`; new crates must commit their lock

### E3: Docker `npm install` arborist crash

- **Signature:** `npm install` dies (`node.target` null) over the pnpm symlink farm; recurs for every new docker fixture
- **Fix (do not retry):** `rm -rf node_modules package-lock.json` before install (#385) — a re-run just fails the same way

### E4: Dioxus Docker bridge "timeout"

- **Signature:** bridge command `Error: Timeout` that is actually a **missing guest-JS bundle** (not GL/network)
- **Fix (do not retry):** build/copy the guest-JS bundle into the fixture — a re-run just fails the same way

## C. Cache-correctness & silent-pass traps (CI lies — spurious red or false green)

### C1: Poisoned Turbo **remote** cache

- **Signature:** `bundler injectDependencyPlugin`-undefined build failure restored from a bad remote cache entry
- **Resolution:** **Fixed** #505 — `shx rm -rf dist` before rollup; residual tracked #509

### C2: Turbo stale cache via `tsconfig extends`

- **Signature:** shared `tsconfig.base` change served stale build caches (Turbo ignores `extends`)
- **Resolution:** **Fixed** #519 — add to `globalDependencies`; beware `$TURBO_EXTENDS$` with root `<pkg>#build` overrides

### C3: Turbo output-path trap

- **Signature:** moved a build artifact → **full cache hit restores nothing** (job green, output missing)
- **Resolution:** Update `turbo.json` `outputs` + consumer paths together (#304)

### C4: Inline docker script truncation (**false green**)

- **Signature:** unescaped `"` in `bash -c "…"` truncates the script → exits 0 running nothing; tell: same-second pass, 0-byte logs
- **Resolution:** Tauri `test.sh` still affected — fix pending

### C5: android-emulator-runner line-by-line

- **Signature:** `script:` runs each line as a separate `sh -c`; shell vars don't persist
- **Resolution:** rc-capture logic must be one line (#430)

## Priority to raise first-time pass rate

Ranked by recurrence × fixability observed so far:

1. **F9 (Android launcher dialog)** — the most frequent: 13 of the 89 jobs that finished on 25–31 December. #1360 made it rarer, and #1369 has the rest.
2. **F2 (Electron Windows E2E teardown)** — recurs on every full-matrix run; no owner.
3. **C4 (inline docker false green)** — silent, actively hiding failures; cheap to fix.
4. **F5 / F3 / F4** — lower-frequency transients, partly upstream (CEF, Docker distros).
5. **E3 / E4 (deterministic)** — not flakes; fix when a docker fixture next trips them, don't retry.
