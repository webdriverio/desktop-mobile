# Feature inventory — converge on one surface

**Guiding principle: every service should expose as close to an identical API and feature surface as possible.** A user who knows `@wdio/electron-service` should be able to move to `@wdio/tauri-service`, `@wdio/react-native-service`, or a new service with minimal relearning. Mocking is the template — it's already standardised across every service, and new features should be designed the same way: one shape, same method names, same option names, same semantics.

So the default answer to "should this service have feature X?" is **yes, with the same surface as the others**. You only omit a standard feature when the framework genuinely lacks the underlying concept — and then you document it as a known gap, not a design choice. Framework-specific work is *additive* (extra methods on top of the shared surface), never a divergent reinvention of something that already has a standard shape.

## The standard `browser.<framework>.*` surface

| Method | Which services |
|---|---|
| `execute(script, …args)` | every service |
| `mock(target)` | every service |
| `clearAllMocks` / `resetAllMocks` / `restoreAllMocks` | every service |
| `isMockFunction` | every service |
| `triggerDeeplink(url)` | every service |
| `switchWindow` / `listWindows` | every desktop service |
| `switchContext` / `listContexts` | every mobile service |
| `emitEvent(...)` | where the framework has an event bus the test can reach |
| `mockAll(apiName)` / class mock | extension, for object-API frameworks (Electron) |

The window and context names are the one deliberate naming difference: desktop services switch windows, and mobile services switch Appium contexts (`NATIVE_APP` ↔ `WEBVIEW_*`).

[`test/scripts/service-parity.ts`](../../../test/scripts/service-parity.ts) records which of these features, plus log capture, browser mode, standalone sessions and multiremote, each service covers. For each one it names E2E specs that a required CI job runs, an open issue for what's missing, or why the framework has no such concept. `pnpm test:scripts` fails when a service or feature has no entry, or when CI doesn't run a listed spec. Don't copy per-service status into this file.

A gap in another service isn't a template. Electron follows the active window instead of offering `switchWindow`/`listWindows`, and Dioxus's embedded driver can't switch windows; a new desktop service should do both.

## Mocking — the two-tier doctrine

Mocking is always the **same Vitest-like surface** (`mock`, `clearAllMocks`, `resetAllMocks`, `restoreAllMocks`, `isMockFunction`) with the two-process inner/outer split (inner intercepts in-app, outer for assertions, one-way `update()` sync). What varies by framework is only the *inner* mechanism — two tiers:

- **Tier 1 — transparent JS-eval injection.** The service rewrites the target function in the app's scripting realm through an eval channel: a `@wdio/native-spy` outer mock in the test process + an inner script-builder recorder installed into the realm. Used by every desktop service (CDP `Runtime.evaluate` / Wry `execute`) **and** React Native (Hermes via Metro inspector, recorder under `globalThis.__WDIO_RN_MOCKS__`). The app needs no cooperation — the eval channel is enough.
- **Tier 2 — cooperative opt-in contract.** When the target can't be **transparently rewritten in place** (the channel can run code but offers no monkeypatch seam), the app/fixture exposes named hooks the test toggles (mock baked in, opt-in). This is Flutter's path: the Dart VM Service has an `evaluate` RPC but no in-place function replacement, so the *fixture* cooperates for `mock`. It's a **`mock`-only** boundary — **`execute` still works**, over that same `evaluate` RPC. Proven in the Flutter spike.

**Decision rule:** *can you transparently rewrite the target through an eval channel?* Yes → Tier 1; no → Tier 2 (an eval channel may still exist for `execute` — e.g. Dart's `evaluate` RPC — it just can't monkeypatch). This is a **`mock`-mechanism** split only; the user-facing surface is identical either way — never invent a different mocking idiom. See `docs/architecture/mock-architecture.md` for the inner/outer split.

## Mobile reinterpretations of the standard surface

Mobile ships the **same** Tier-1 standard surface, re-expressed in Appium terms (apart from the context names, match the existing method/option names):

- **`switchContext` / `listContexts` = Appium contexts.** `getContexts()` (normalised to id strings — Appium 2 returns plain strings *or* `{ id }` objects) and `switchContext`, over `NATIVE_APP` ↔ `WEBVIEW_*`. The mobile realisation of the multi-window surface.
- **`triggerDeeplink` = `mobile: deepLink`** (both drivers, since Appium 2) reading `appium:appPackage`/`appium:bundleId`; Android falls back to `mobile: shell` `am start` where the driver lacks `mobile: deepLink`. Contrast the desktop OS-protocol spawn (`rundll32`/`open`/`xdg-open`) — mobile does not use it.
- **Log capture = two channels, two gates.** `captureBackendLogs` gates the native device logs (`getLogs('logcat'|'syslog')`, drained per-`afterTest` so lines attribute to the test). `captureFrontendLogs` gates the JS console over CDP `Runtime.consoleAPICalled`. Each has its own level option, as on desktop.
- **Per-worker parallelism = a device pool. Multiremote needs more than that.** Where Wry services give each worker its own driver/port via `PortManager`/`DriverPool`, mobile claims one device per worker round-robin from a configured pool (`DeviceManager`). That covers parallel workers only. **Multiremote** needs N distinct devices in one worker, with `execute` and `mock` routed per instance. React Native and Flutter don't have it yet (#446), so don't copy them here: a new mobile service has to build it, or record the gap.
- **Find/tap is NOT uniform across mobile** (the one place mobile *doesn't* converge cleanly). A **native-widget** framework (RN) surfaces `testID` as `accessibilityId`/`resource-id`, so standard `browser.$` just works and the service adds nothing. A **self-rendered** framework (Flutter) paints a canvas its widgets don't reach the native a11y tree from — find/tap goes through the framework's own finder protocol (Flutter: `ByValueKey`/`ByText` in the `FLUTTER` context), and `getText` needs normalising (iOS `value` vs Android `text`). This is the Step 0 "sub-axis 1" split; the service may absorb the finder/context boilerplate but the mechanism stays framework-specific.

## Tier 1 — Standard surface (implement the same shape in every service)

These are the baseline. Match method names, option names, and semantics to the existing services exactly.

- **`execute(script, …args)`** — run a function in the app context with the framework API handle injected. CDP: `Runtime.evaluate`/`callFunctionOn`; Wry: WebDriver `execute` / the bridge `wdio://` invoke.
- **Mocking** — the canonical example of standardisation. Vitest-like surface (`mock`, `clearAllMocks`, `resetAllMocks`, `restoreAllMocks`, `isMockFunction`) over `@wdio/native-spy`, with the two-process inner/outer split (inner intercepts in-app, outer for assertions, one-way `update()` sync). New services reuse this design wholesale; the *inner* mechanism comes in two tiers (see "Mocking — the two-tier doctrine" above) — see also `docs/architecture/mock-architecture.md`. Do not invent a different mocking idiom. Teardown: never restore in-app mocks in `afterSession` — the runner has already deleted the session, so any app round-trip there fails. Clear the outer store there; if the app outlives the session (e.g. an embedded driver), reset its `window.__wdio_mocks__` at session start in `before` instead. Bulk ops: build `clear/reset/restoreAllMocks(target?)` on `runBulkMockOp` from `@wdio/native-utils`, and match with its `targetMatcher`. For matching done in the app, send `targetPattern(target).source`. Don't write your own loop or matcher. In each mock's `mockClear`/`mockReset`, run the outer-mock half only after the app call succeeds. `mockRestore` drops the store entry in `finally`, so a failed app call still drops it, unless the app-side mock survives a failed restore (see the exceptions in `docs/architecture/mock-store.md`).
- **Deeplink / protocol testing** — `triggerDeeplink(url)`; OS-level trigger (`rundll32`/`xdg-open`/`open`) is portable, only the app-side handler differs.
- **Multi-window** — `switchWindow(label)` / `listWindows()` is the standard. Wry tracks a label registry in the bridge (`window_state`); a CDP service maps it onto CDP targets. Implement this shape whenever the framework has addressable windows/targets.
- **Log capture** — backend (main/native) + frontend (renderer/webview), gated by `captureBackendLogs` / `captureFrontendLogs` with per-stream level options. `logForwarder`/`logParser` stay framework-local (formats differ); only `shouldLog` is shared.
- **Browser mode** — test the frontend in plain Chrome against a dev server; launcher detects `mode: 'browser'` and skips binary/driver setup.
- **Standalone / session mode** — `session.ts` exporting `create<Framework>Capabilities`, `startWdioSession`, `cleanupWdioSession`. Same trio in every service. `startWdioSession(capabilities, globalOptions?)` takes one capabilities object and the service-level options, plus `connectionRetryTimeout` (and the Appium address on mobile). `init()` merges the service options in the capabilities over the service-level ones with `standaloneServiceOptions()` from `@wdio/native-utils`, as the testrunner does, and gives the result to the launcher and the worker. Desktop capability builders take one object of the service's per-capability options (`create<Framework>Capabilities(options)`), leaving out any options that only apply globally; mobile builders take `(platformName, options?)`.
- **Multiremote + per-worker parallelism** — **universal.** Every service supports driving multiple app instances at once and parallel workers. Wry services give each worker its own driver/port via `@wdio/native-core`'s `PortManager`/`DriverPool`; CDP services attach per-instance. Handle the capability shapes and per-instance connection params with `@wdio/native-core`'s `normaliseInstanceCaps` (launcher) and `forEachInstance` (worker); see the multiremote wiring notes in [SKILL.md](SKILL.md) Phase 1.
- **Headless / CI execution** — **universal.** Every service must run headless on CI across all supported platforms — services exist to run in CI. Windows and macOS need no special handling; Linux needs a virtual display. **WDIO provides this, not the service**: WebdriverIO v10's display server (`@wdio/display-server`) starts Weston or Xvfb in the launcher before any service's `onPrepare`, so the drivers and apps a launcher spawns inherit it. The Tauri and Dioxus E2E suites only run on Xvfb, so those configs set `displayServer: 'xvfb'` (see `e2e/lib/display.ts`). The Electron, Tauri and Dioxus docs set nothing, since their Linux package tests also run on Weston. Electrobun's service forces X11 itself, since its app never starts under headless Weston. Services that need no display (React Native, Flutter) set `displayServerEnabled: false`. Standalone runs skip the testrunner, so they start the display themselves with `startDisplayDaemonFromConfig`. On WebdriverIO v9 the display only covers the workers, so v9 users of a launcher-spawning service wrap the run in `xvfb-run`.
- **Config option naming** — keep user-facing options consistent across services (`appBinaryPath`/`application`, `captureBackendLogs`, `mode`, `devServerUrl`, etc.). A new option that has an analogue elsewhere should reuse the existing name.
- **Zero-config setup / toolchain-lifecycle ownership** — DX parity is standard: `@wdio/electron-service` auto-manages Chromedriver so the user configures nothing, and every service should drive as much of its own setup as feasible (**opt-in, idempotent**). Shipped: mobile auto-installs the Appium driver against a server↔driver version matrix, allocates the per-worker realm port, and runs a **preflight doctor** that fails fast with actionable toolchain errors instead of a cryptic Appium timeout (`ensureAppiumDriver`/`autoInstallDriver`, #378); RN owns the Metro dev-server lifecycle (#406); Flutter auto-allocates `dartVmServicePort` (#405); the desktop analog is browser mode's `devServerCommand` auto-start (#417). Skip where there's no canonical toolchain to manage — the *goal* (the user configures nothing) is the standard, the mechanism is framework-specific.

## Tier 2 — Conditional only on the framework having the concept

Still aim to ship these with the standard surface; the *only* gate is whether the framework has the underlying capability. If it does, match the existing API; if it doesn't, record a documented gap.

- **`emitEvent`** — implement it (matching Electron/Tauri's shape) when the framework has an event bus. Omit + document only if it has none (Dioxus).

## Tier 3 — Framework-specific (additive extensions and internal mechanisms)

These are genuinely bound to one framework's model. They sit *on top of* the shared surface — they never replace a standard API. Build an analogue only if your framework has the same concept.

- **API-surface extensions**: Electron `mockAll(apiName)` + class mocking (`classMock.ts`, `mockFactory.ts`) — richer because Electron exposes object/class APIs, not a single invoke bus. The core `mock()` lifecycle is still the standard; this is extra.
- **Provider/driver mechanisms**: Tauri's CrabNebula provider + Edge WebDriver management; Dioxus's embedded WebDriver server crate + `wdio://` bridge IPC. Internal plumbing, not user-facing API.
- **Platform/runtime specifics**: Electron fuses (`fuses.ts`), AppArmor (`apparmor.ts`), Chromedriver version matching (`electronVersion.ts`).
- **Auto binary-path detection** — the *mechanism* is framework-specific (Electron reads Forge/Builder config), but the *user-facing option* (`appBinaryPath`/`application`) is standard. Port auto-detection only when the framework has one canonical build tool with a stable output layout; otherwise expose the standard explicit-path option and skip the detection machinery (guessing wrong is worse than asking — see #295/#303 for the case study). The *API stays consistent* either way.

## Not service features (docs only)

**Visual regression testing and video recording are not features of any service here** — and not something to implement. They're demonstrated in the `docs/` set as *usage examples* showing how a service composes with **third-party WDIO packages we don't control** (e.g. `@wdio/visual-service`, `wdio-video-reporter`). They work because the service produces a standard WebdriverIO session, not because of any code we ship. Include the demonstrating docs in a new service's doc set, but never list them as service features or build anything for them.

## Applying this to a new service

Whatever the archetype, ship the **entire standard surface** (Tier 1) matching the existing method and option names — execute, mocking, deeplink, multi-window, log capture, browser mode, standalone, multiremote, plus headless. Then:

- **Multi-window/targets**: implement `switchWindow`/`listWindows`. For a CDP framework with multiple addressable targets (per-tab/OOPIF webviews), realise this surface over those targets — same API, mapped onto target routing, not a new idiom.
- **`emitEvent`**: include it if the framework exposes an event bus; otherwise document the gap.
- **Auto binary detection**: implement the *mechanism* only if the framework has one canonical build tool with a stable output layout; otherwise expose the standard explicit-path option (`appBinaryPath`/`application`) and skip detection. The user-facing API stays the same either way.
- **Don't reinvent**: mocking, execute, and log capture come straight from the shared design — copy the shape.
- **Don't port** (Tier 3): another framework's platform/runtime specifics (Electron fuses/AppArmor/Chromedriver-versioning, Tauri CrabNebula, Dioxus bridge crate) unless your framework has the same concept.
