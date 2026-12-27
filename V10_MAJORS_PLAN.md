# WDIO v10 support majors: PR sequence

Local working plan. Delete it when the majors ship.

- Milestone: https://github.com/webdriverio/desktop-mobile/milestone/10
- Tracking issue: #297
- Milestone scope (descoped 2026-10-21): only breaking changes, decisions that are breaking one way, and v10 support. Non-breaking fixes ship in minors and patches, outside the milestone.

## Where things stand (2026-11-12)

- **Prerelease shipped:** `-next.0` of every package went out with #789 (2026-11-08), the Dioxus group included (releasekit#810 fixed by releasekit#855, so releasekit raises the Dioxus crates' requirements on each other). #1074 is the standing PR for `-next.1`.
- **CI is down:** `wdio-bot` was compromised on 2026-11-11 (#1091; payload commits `1f1d7678`, `bdbaaebc`, `5fb63a6e` on `main`, net change zero, and none ran). The org disabled Actions on this repo; the parent is back. Everything below waits for it.
- **Open PRs to land before the cut:**
  - Coverage gaps: #1086 (#987, #995), #1088 (#990), #1089 (#993), #1090 (#996; also fixes two manifests, so it releases native-types and native-utils).
  - Behaviour: #1094 (Element Clear matches chromedriver), #1096 (#1079), #1097 (#1080).
  - Types: #1098's PR (multiremote root API types; breaking).
  - Docs: #1087 (support policy, docs sweep), #1092 (release notes and migration guides).
- **Checked 2026-11-12:** `pnpm release:dry-run` passes for native-core and every Dioxus artefact, and `cargo publish --dry-run` passes for both Tauri crates, all at `-next.0`. The `deprecated` grep is clean. WebdriverIO 9.33 and 10.2 have the new Node floors.
- **Left before the cut:** land the PRs above once CI is back; re-run the v9 workflow; the cut (`release:stable` on the standing PR).
- **After the cut:** #742, #620 (tauri 2.1.0), #297 §7 (electron 11.x), #1095, the WebdriverIO docs PR, and the remaining gap issues (#988, #992, #997, #998, #999).

## Release model (decided 2026-10-24)

1. **v10 compatibility goes straight into the majors**, not 1.x minors.
2. **`main` is the majors line.** Breaking PRs merge when they're ready; nothing is held open. Nothing stable releases until the cut. A 1.x fix in the meantime follows the support policy: backported from the last tag, on request.
3. **A prerelease checkpoint after phase 3.**
   - It's part of the majors' release: `release:prerelease` publishes `-next.0` of the npm packages and the Tauri crates. If that leaves a fresh standing PR to carry the stable cut, that's fine.
   - Leave the Dioxus group out of it. Cargo only matches a prerelease against a requirement that names the same version, so the crates' internal `^1` requirements break (releasekit#810), and #789 already has Dioxus crate changes queued.

## The sequence

Lanes in the same phase run in parallel; PRs within a lane go in order. S, M and L are rough sizes.

### Phase 1: land what's already written

Both touch files that every later PR touches, so they go first.

- [x] **P1 #744** (merged 2026-10-24): finish mock and driver teardown after a failure. Not breaking, but its stricter `beforeTest` goes in the migration notes.
  - Follow-up, not blocking: native-spy's `mockReset` calls `mockClear` through the mock object, which each service replaces with an app call. That's why six places temporarily swap `mockClear` back during a reset (Dioxus, Electrobun, Electron ×2, Tauri ×2), and why React Native skips the reset. Clearing internally in native-spy removes all of it.
- [x] **P2 #724** (merged 2026-10-24): `@wdio/logger` as a peer. P9 does the rest of the peers.

### Phase 2: v10 compatibility (#297 §2)

**Testing model (decided 2026-10-25):** CI runs one WebdriverIO version, with no permanent second leg. Until P11 that's v9, so each fix here is proven on v9 by the normal CI, and on v10 by P11's PR, or earlier by a throwaway PR that stacks the open fixes on `pnpm catalog:next --wdio-only`. After P11 it's v10, and v9 gets checked before the cut (phase 5). A "legacy version" smoke job was considered and rejected: every service would need one, and WebdriverIO users move to new majors quickly.

Every fix must also work on v9.

- [x] **P3 #793** `test: make the E2E suite switchable between WebdriverIO v9 and v10` (S), trimmed 2026-10-25.
  - `switch-catalog.ts --wdio-only` switches only `webdriverio` and `@wdio/*`. `minimum` moves from v8 to `^9.0.0`.
  - E2E specs and confs that work on both majors: `multiRemoteBrowser` + `getInstance()` in the Dioxus multiremote specs, and `e2e/lib/wdioCompat.ts` (`isMultiremote()`, `attachToElement`). The display-server keys need no change, since v10 still reads `autoXvfb`.
- [x] **P4 #792** `fix: support v10's multiremote flag and command options` (M), merged 2026-10-25. Typechecks against both v9 and v10. On v10 the only failures were P5's four `executeAsync` calls, since fixed.
  - A native-utils helper that reads `isMultiRemote ?? isMultiremote`, used at all 48 reads in 11 files. Find them with grep: casts and `'isMultiremote' in` checks hide some from tsc.
  - `commandOverride.ts`: pass `{ attachToElement: true }`. In the dioxus, electron and tauri browser-mode `url` overrides, drop the `false`.
  - Local structural types for multiremote capabilities in native-types (`electron.ts`, `tauri.ts`, `react-native.ts`, `flutter.ts`) and in electron-service (`capabilities.ts`, `launcher.ts`). Remove the boolean `addCommand` signature.
  - Docs: `multiRemoteBrowser` in the RN and Flutter READMEs.
- [x] **P5 #794** `fix(tauri,electron): stop calling executeAsync, which WebdriverIO v10 removed` (S–M), merged 2026-10-25.
  - Browser-mode `withImplementation` uses `browser.execute(async …)`, as the v10 migration guide recommends.
  - The window-label lookup and Tauri's patched `execute` call the `executeAsyncScript` protocol command. The patched `execute` converts element arguments itself.
  - native-types drops `executeAsync`. No new native-utils API.
- [x] **P6 #795** `fix(electrobun): keep Linux apps on X11, starting Xvfb only without an X display` (S), merged 2026-10-25.
  - Reuses `DISPLAY` when set; otherwise runs under `xvfb-run`, including when only Wayland is set. Every Linux spawn gets the X11 env.
  - Weston check (branch deleted): the app never comes up under headless Weston, while an X display works.
- [x] **P7 #796** `fix(tauri): run macOS async scripts through the polling sync path` (S), merged 2026-10-25. Instead of porting DirectEval's reclaim recovery, macOS `execute_async_script` hands the script a `done` callback through a promise and runs it with `execute_script`, which awaits and polls (about 100 lines deleted). Checked against the real WebView with a throwaway spec. Migration note: on v10, async `execute` is awaited on WebKit drivers.

### Phase 3: packaging (breaking, #297 §1 and §3)

All of these touch every `package.json` and the lockfile, so they go one at a time.

- [x] **P8 #797** `build!: require Node.js 22.19 on every package` (S), merged 2026-10-25. The runtime-dependency audit found nothing held back.
  - Set `engines.node` to `>=22.19.0` (P8b raises it) on every published package, `@wdio/tauri-plugin` and `@wdio/dioxus-bridge` included.
  - Audit runtime deps held back by the old floor. Dependabot ignores every major, so nothing raises them automatically.
  - This commit makes every package major (0.x packages minor, `-next` packages the next prerelease).
- [x] **P8b #916** `build!: require Node.js 22.23.4, 24.22.1 or 26.12.1 on every package` (S), opened 2026-10-30, reviewed 2026-10-31 (ready). Mirrors webdriverio/webdriverio#16211: the first Node releases whose CA store drops the compromised eMudhra intermediate CAs.
  - `engines.node` becomes `>=22.23.4 <23 || >=24.22.1 <25 || >=26.12.1` on every published package. The root and `@wdio/bundler` keep `>=24.11.0`; pnpm only warns when a workspace package's `engines` doesn't match.
  - CI's `setup-node` steps pass `check-latest: true`, since the runner's cached Node 24 can be older than 24.22.1. The Arch package-test images pin 24.22.1.
  - Upstream, v9 gets the same floors on 22, 24 and 26 (webdriverio/webdriverio#16218, merged to `v9` 2026-10-25) but keeps 18.20.8 and 20.20.2. Neither upstream change is released yet: `webdriverio` 10.1.0 and 9.32.0 still declare their old floors.
- [x] **P9 #798** `build!: take webdriverio and @wdio/* as optional peers` (S–M), merged 2026-10-25.
  - The peers are optional, because required ones were auto-installed at v10 in v9 projects. Clean installs with npm and pnpm, on v9 and v10, end up with one copy of each package.
  - native-utils' logger peer (#724) is now optional too, and native-types declares the peers its types import. Unused `@wdio/spec-reporter` and `@wdio/globals` dependencies are dropped.
  - Standalone mode needs `webdriverio` (plus `@wdio/globals` for Electron and Tauri) installed by the user.
  - Keep the peers optional when v9 support ends: narrow the range to `^10.0.0`, but don't make them required. Checked 2026-10-25: required `^10.0.0` peers duplicated every package for a project on 10.0.0 once 10.1.0 existed (npm and pnpm). The problem is being behind the newest release, not v9.
- [x] **P10 #799** `build(tauri)!: one tested tauri floor, ^2.10` (M), merged 2026-10-25.
  - `tauri-plugin-wdio` now requires tauri 2.10. `@wdio/tauri-plugin` takes `@tauri-apps/api` as a peer (`^2.10.0`), and its unused `@tauri-apps/plugin-log` dependency is dropped.
  - A nightly "Tauri floor" job in Crate Drift pins the tauri 2.10.0 family and checks both crates (Linux + Windows target, macOS).
- [x] **P11 #808** `chore: develop against WebdriverIO v10` (M), opened 2026-10-25. A pure version flip; its PR is where P4–P7 get proven on v10.
  - Move the default catalog to 10.x. `@wdio/appium-service` to v10. Regenerate the lockfile.
  - The tauri standalone `api.spec.ts` and `logging.spec.ts` use `@wdio/xvfb`, which has no v10 release. Keep it if it works next to v10; otherwise move to `@wdio/display-server`.
  - Keep the `xvfb-run` wraps (they pass on v10), so a red P11 means the version change.
  - Done in #808: `e2e/lib/wdioCompat.ts` is deleted and the confs pass the literal (tsx doesn't typecheck). native-utils keeps its cast: the bundler _does_ fail on type errors, and the v9 check builds the packages against v9's types, so package source must compile on both majors' types until v9 support goes.
  - E2E green on all platforms on v10.
- [x] **P11b #809** `ci: use WebdriverIO v10's display server` (S–M), merged 2026-10-27. The v9 pre-cut check reverts this commit to restore the workaround. All the display changes:
  - 2026-10-26: rebased onto main after #829 (re-land of #817, which merged into #803's branch after #803 squash-merged: Electron 45 native-spy receiver fix + Biome 2.6 YAML/MD format). WebKitGTK configs keep `displayServer: 'xvfb'` but drop the 16-bit/1280x1024 pins (no evidence for the pixbuf claim; Docker distros and Electrobun pass at 24-bit).
  - Tauri and Dioxus: drop the `xvfb-run` wraps and `autoXvfb: false`, and set `displayServer: 'xvfb'` (the Tauri fixture's `clipboard` crate is X11-only).
  - Checked for Tauri 2026-10-25: v10's display server with `displayServer: 'xvfb'` and no wrap passes all three providers. Under Weston, Tauri works apart from the X11-only `clipboard` crate; `WEBKIT_DISABLE_DMABUF_RENDERER` made no difference, so Electrobun's Weston hang is specific to Electrobun. Dioxus wasn't tested, so this PR's CI is its test.
  - Drop the Ubuntu 26.04 Xvfb workaround (#762): the `start-xvfb` action and its uses, and the caveat in `docs/visual-testing.md`. RN and Flutter keep `autoXvfb: false`. A v9 run here still needs the workaround until webdriverio/webdriverio#15685 is fixed, so the phase 5 throwaway branch puts it back.
  - Docs: Tauri and Dioxus note `displayServer: 'xvfb'` for apps with X11-only dependencies.
  - Follow-up #840, merged 2026-10-28: the Ubuntu Docker Dioxus package test runs again on Weston, so the Dioxus docs need no `displayServer` setting. #874 tidies its comments and stops uploading its logs twice.

→ **Checkpoint:** the `-next.0` prerelease (Release model, point 3).

### Phase 4: removals and behaviour changes (breaking)

Four lanes, in parallel.

**TypeScript lane** (these share files, so they go in order):

- [x] **P12 #801** `refactor(native-types,electron)!: remove the deprecated mock overloads` (S), merged 2026-10-25. Types only: the implementation never read the inline `returnValue`, and string `isMockFunction` always returned `false`.
- [x] **P13 #802** `refactor(tauri,native-types)!: remove driverProvider 'official' and the unused command helpers` (M), merged 2026-10-25. The `executeTauriCommand` family had no callers and was never exported, so it went outright. The launcher now rejects any unknown `driverProvider`.
- [x] **P13b #804** `refactor(tauri)!: pick the triggerDeeplink path from the worker's provider` (S), merged 2026-10-25. Closes #701. Breaking only for CrabNebula multiremote on Windows/Linux (injection → OS command).
- [x] **P13c #806** `fix(tauri): treat an unset driverProvider as embedded in the worker` (S), merged 2026-10-25, before #804. Stale-mock clearing and the patched execute now see the default provider. #811 drops the then-redundant `?? 'embedded'` in `triggerDeeplink`.
- [x] **#814** `fix(electron)!: fail before() when the CDP bridge can't connect` (S), rewritten 2026-10-26: the Windows user-data-dir workaround is dropped in favour of upstream webdriverio#16242 (pick up via the next v10 release; live with the Windows multiremote flake until then).
- [x] **#805 → #826** `fix(tauri)!: deliver triggerDeeplink to the app's deep-link handler`, merged 2026-10-28. Emits `deep-link://new-url` in the app; the fixture takes deep links from `on_open_url`; deeplink docs rewritten. CI checks the OS route on Linux/Windows.
- [x] **#841 → #857** `fix(tauri)!: emit triggerDeeplink's event on the app's main thread`, merged 2026-10-28. Adds `tauri-plugin-wdio`'s `emit_deep_link` command, so the plugin and the service ship it in the same major. Apps need `wdio:allow-emit-deep-link` (in `wdio:default`) instead of `core:event:allow-emit`.
- [x] **P14 #807** `fix(tauri,dioxus)!: allocate embedded instance ports with get-port` (M), opened 2026-10-25. #656's port item, covering multiremote and multi-capability runs in both services; `embeddedPort` becomes a preference. Merges cleanly with #804 and #806. The rest of #656 stays internal and comes after the cut.

**Tauri Rust lane** (`tauri-plugin-wdio-webdriver`; #620 also edits all these files, so it waits for the cut):

- [x] **P15 #827** #738 `fix(tauri)!: fire change when focus leaves, not during Clear and Send Keys` (M), opened 2026-10-26; special-keys + full embedded E2E green locally on macOS. The approach is in the 2026-10-24 comment on #738:
  - Clear blurs, firing `change` first if the value changed.
  - Send Keys records the field and its value from before the edit.
  - When focus leaves, the driver fires `change` itself, from a capture-phase `blur` listener on the field's root, so `change` precedes `blur` however focus leaves (2026-10-28, `9a8861bc`).
  - Click moves focus before clicking, as a mousedown does (nearest focusable ancestor, else off the field). Labels and non-focusable targets fire `change` and `blur`, as in Chrome.
  - Clear refuses non-editable elements (`invalid element state`) and leaves empty ones alone.
  - The page-side helpers live in each crate's `element-events.js` (identical copies), unit-tested and compared in `test/scripts/element-events.spec.ts` (`314e5b8e`).
  - Value controls and radio arrow keys keep firing `change` at once.
- [x] **P16 #828** #756 `fix(tauri)!: send browser key codes for printable keys` (S–M), opened 2026-10-26, stacked on #827 (retarget + rebase once #827 merges). Letter, digit and punctuation `keyCode` and `code` change to the values browsers send; the Enter swap stays and gets documented. Different functions from P15 (`key_input.rs`), so the two can run in parallel.

**Dioxus lane** (embedded driver crates):

- [x] **R1** goosewobbler/releasekit#810, then a releasekit bump PR here. This blocks the Dioxus cut.
  - #719 makes the bridge 2.0.0, and P19 and P20 make the embedded driver 2.0.0. `wdio-dioxus` and the embedded driver require `^1`, so once the release commit bumps the versions, `main` stops building.
  - The `>=1.0.0-next.0, <3` workaround doesn't work: #742 calls new bridge code, so an app whose lockfile keeps bridge 1.x would fail to compile.
  - **`wdio-dioxus` releases as 2.0.0 (decided).** It's bundled with the other Dioxus packages, so it gets 2.0.0 with them. The standing PR shows its version; if that isn't 2.0.0, investigate and fix.
- [x] **P17** #711 (S–M): CI builds the package-test app the way the quick start says (`dx build` + `asset!()`). #812, merged 2026-10-27. cargo-binstall is pinned only by its action tag (`version: ${{ github.action_ref }}`), so Dependabot bumps it; the distro containers get the runner's binstall through `test.sh`.
  - #834 and #837 (docs): remove the Dioxus and Tauri platform-support pages, moving their content into the quick starts and fixing the CI examples. Also before the upstream docs PR. Whichever of them and #809 merges second needs a rebase, since #809 edits both pages.
- [ ] **P18** #742, which closes #741 (L). **Moved after the cut (decided 2026-10-29): it ships in a 2.x minor, and #739 goes first.** A 2.x minor needs releasekit#810 or two releases for the bridge requirement.
  - Still to do: element screenshots (rect capture on macOS; crop by rect × `devicePixelRatio` on Windows and Linux), a guard so the Windows `webview2-com`/`windows` versions can't drift from wry's (the #684 class), and the switch to the `wdio_dioxus::on_window` hook.
  - Page screenshots already pass on all three OSes in CI.
- [x] **P19** #739 `fix(dioxus)!: placeholder screenshots throw` (S), now instead of P18 (decided 2026-10-29). Page and element screenshots fail with `unsupported operation`.
- [x] **P20** #790 → #871 (contributor PR, stacked on #827; my commit `e7c7916f` ports the shared helpers, value controls and Enter). Retarget to `main` and rebase once #827 merges.
  - Clear fires no events today.
  - Send Keys fires `change` while the element keeps focus.
  - Element Click (`el.click()`) never moves focus, so it has to focus the element first.
- [x] **P21** #719 `refactor(dioxus)!: remove with-bridge` (merged 2026-10-25).

### Phase 5: before the cut

- [ ] **P22** docs and migration notes (M). The full list lives in #297 §6 (updated 2026-10-25, including the optional-peer edge cases); work from that, not this file:
  - A note per service:
    - v9 and v10 are both supported, with a link to the upstream v9→v10 guide (strict `$`, `multiremotebrowser`, `executeAsync`, Mocha 12).
    - The Node floor: 22.23.4+, 24.22.1+ or 26.12.1+, not 23 or 25 (P8, P8b). It applies to v9 users too. WebdriverIO v9 itself still allows Node 18.20.8 and 20.20.2, so v9 users on 18 or 20 have to move to 22, 24 or 26. On Node 26, v9 also needs 9.30.0+ (webdriverio/webdriverio#15265); the peer range allows any 9.x.
    - The removed APIs and their replacements.
    - The `@wdio/*` packages are now optional peers. Testrunner users need nothing new. Standalone mode needs `webdriverio` installed next to the service, plus `@wdio/globals` for Electron and Tauri. With pnpm hoisting off or Yarn Plug'n'Play, list `webdriverio`, `@wdio/types` and `@wdio/globals` directly.
    - Async `execute` is awaited on WebKit drivers.
  - Every service: a failed bulk mock operation (`clearMocks`/`resetMocks`/`restoreMocks` in `beforeTest`, or the `*AllMocks` APIs) now fails the test, after every mock has been attempted and cleaned up, with one error listing every failure. Electrobun, React Native and Flutter used to only log a warning (#744).
  - Tauri: `change` timing (P15), the key codes (P16) and the port allocation (P14).
  - Dioxus: screenshots that throw (P19), the Clear, Send Keys and Click event changes (P20), and `wdio-dioxus = "2"`.
  - Supported versions in `README.md`, the Node callouts in `docs/setup.md` and `CONTRIBUTING.md`, and the support policy.
  - Hand-written `docs/release-notes/<version>.md` for the majors.
- [x] v9 green before the cut (#1011 covers this): run `wdio-desktop-mobile-example` on v9, or a throwaway PR here with `pnpm catalog:minimum --wdio-only` plus the #762 workaround put back.
- [x] Check that `webdriverio` has released the new Node floors (v10: #16211, v9: #16218). If not, the cut briefly requires more than WebdriverIO does (P8b).
- [x] Re-run `git grep -i deprecated -- 'packages/*/src/**'`.
- [x] Raise the Dioxus crates' requirements on each other to `2.0.0`, as releasekit doesn't (releasekit#810), then check with `cargo publish --dry-run`. `wdio-dioxus` calls the bridge's new `on_window`, and the embedded driver relies on the focus emulation it turns on (#965), so a `1.0.0-next.0` requirement would let a 1.x bridge without them resolve.
- [x] `scripts/release-dry-run.ts`, then compare the versions with the table below.

### Phase 5b: test coverage gaps (from the v10 coverage review, 2026-11-03)

Outside the milestone (non-breaking, tests and CI only), but they decide whether the majors' fixes are pinned. Land them before the cut so a revert fails a check.

- [x] **#1000** make the v10 checks fail when the fix they cover is reverted (e.g. specs that passed without the launcher pointing the session at its chosen port).
- [x] **#984 → #1011** repeatable WebdriverIO v9 run: packages and E2E on v9 (closed 2026-11-05; package tests replaced E2E on v9). In the milestone, and it satisfies the "v9 green before the cut" item below.
- [x] Closed: #984, #985 (#1004; the Dioxus minimize check waits on #979), #986 (#1003), #989 (#1010), #991 (#1009), #994 (#1008).
- [ ] Closing with open PRs: #987 and #995 (#1086), #990 (#1088), #993 (#1089), #996 (#1090; the per-crate `rust-version` build moved to #1084).
- [ ] After the cut, not in #297 §8: #988, #992, #997, #998, #999.
  - #999 lists the unit-test gaps: React Native and Flutter `beforeTest` failure paths (#744), and a type-only file under `e2e/test/` for the removed types (#801, #802, #832, #860).

### Phase 6: cut and after

- [ ] Cut: the standing PR with `release:stable`, then wait for the tags.
- [ ] webdriverio docs PR, after P17, #834 and #837:
  - Bump `docsSha` for Electron, Tauri and Dioxus.
  - `create-wdio` banner: `wdio-dioxus = "2"` and `wdio_dioxus::install`; drop the provider question; use the `dx` binary path.
  - `infra/docs/src/dioxusDocs.ts`: point `plugin-setup` at `app-setup.md`. Unmap `edge-webdriver-windows`, `coexistence` and `platform-support`, and remove them from `website/_sidebars.json` and `url-baseline.txt`. The download helper doesn't check for errors, so a deleted file gets published as "404: Not Found".
  - `infra/docs/src/tauriDocs.ts`: unmap `platform-support` the same way (#837).
- [ ] tauri 2.1.0: #620 (fixes #612), labelled `bump:minor`, rebased onto P15 and P16. Then #674.
- [ ] electron-service 11.x: #297 §7.
  - Relax the Electron ≥ 26 guard and the Chromium-version error, gated on the installed WebdriverIO major.
  - The User Managed docs, and the arm64 package-test rows.
  - Dropping the `wdio:electronVersion` casts waits for the major that drops v9.
- [ ] Internal follow-ups, in minors: the rest of #656, and dead code.
- [ ] Delete this file.

## Expected versions at the cut

| Package                                                           | Released now                                  | At the cut      | Made major by                 |
| ----------------------------------------------------------------- | --------------------------------------------- | --------------- | ----------------------------- |
| `@wdio/electron-service`                                          | 10.4.1                                        | 11.0.0          | P8                            |
| `@wdio/tauri-service`                                             | 1.5.1                                         | 2.0.0           | P8                            |
| `@wdio/tauri-plugin` / `tauri-plugin-wdio`                        | 1.5.1                                         | 2.0.0           | P8, P10                       |
| `tauri-plugin-wdio-webdriver`                                     | 1.5.1                                         | 2.0.0           | P15, P16                      |
| `@wdio/dioxus-service`                                            | 1.1.0                                         | 2.0.0           | P8                            |
| `@wdio/dioxus-bridge` / `wdio-dioxus-bridge`                      | 1.1.0                                         | 2.0.0           | P8, P21                       |
| `wdio-dioxus-embedded-driver`                                     | 1.1.0                                         | 2.0.0           | P19, P20                      |
| `wdio-dioxus`                                                     | 1.1.0                                         | 2.0.0           | bundled with the Dioxus group |
| `wdio-dioxus-driver`                                              | 1.1.0                                         | 1.1.x           | —                             |
| `@wdio/electrobun-service`                                        | 0.3.1                                         | 0.4.0           | P8                            |
| `@wdio/react-native-service`                                      | 1.0.0-next.3                                  | next prerelease | P8                            |
| `@wdio/flutter-service`                                           | 1.0.0-next.4                                  | next prerelease | P8                            |
| native-core / -utils / -types / -spy / -cdp-bridge / -mobile-core | 1.3.1 / 2.8.1 / 2.6.1 / 1.4.1 / 1.3.1 / 1.2.1 | next major each | P8                            |

## Decisions

- **2026-10-21:**
  - Finish tauri 1.5.1 first.
  - Keep Dioxus's external provider (#713, out of the milestone).
  - Placeholder screenshots throw in 2.0 (#739).
  - Wire up `windowLabel` (#740).
  - #656's port change goes in this major.
  - #620 ships after the cut, as tauri 2.1.0.
  - #744 goes out with the majors.
- **2026-10-24:**
  - The release model above.
  - #756: change the letter, digit and punctuation key codes, and keep the Enter swap.
  - #297 §7 ships after the cut.
  - The Dioxus counterpart of #738 is #790, in the milestone.
  - `wdio-dioxus` releases as 2.0.0.
  - `@wdio/tauri-plugin` and `@wdio/dioxus-bridge` take the same Node floor as the other packages (P8, raised by P8b).
- **2026-10-25:** CI tests one WebdriverIO version (v9 until P11, then v10), and v9 is checked before the cut in the example repo or a throwaway PR. No permanent second leg and no legacy-version smoke job.
