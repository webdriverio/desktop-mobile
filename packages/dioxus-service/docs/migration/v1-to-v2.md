# Migration Guide: v1 → v2

What changes when you upgrade from v1 to v2, and what to do about it. Most of the behaviour changes are in the embedded driver, and bring it closer to Chrome via chromedriver.

## What's New in v2

For the full list of changes, see the [v2.0.0 release notes](../release-notes/v2.0.0.md). New features are additive. The sections below cover what you may have to change.

### WebdriverIO v10

v2 runs on WebdriverIO v10 as well as v9. Moving to v10 is optional. If you do, follow WebdriverIO's [v9 → v10 migration guide](https://webdriver.io/docs/v10-migration) for the changes in your own tests, such as strict `$`, the removed `multiremotebrowser` global and `executeAsync`, and Mocha 12.

On Linux, the v10 testrunner starts a display server itself (Weston if it's installed and Xvfb otherwise), so no `xvfb-run` wrapper is needed. If you are using WebdriverIO v9, keep wrapping your test runs with `xvfb-run`. See [Linux Without a Display](../quick-start.md#linux-without-a-display).

## Breaking Changes

### Requirements

#### WebdriverIO

v2 needs WebdriverIO 10.2.0+ on v10, or 9.33.0+ on v9.

#### Node.js

v2 needs Node.js 22 (22.23.4+), 24 (24.22.1+) or 26 (26.12.1+). Node.js 23.x and 25.x aren't supported. This matches WebdriverIO 10's Node.js support.

#### WebdriverIO packages are optional peers

The service used to bring its own copies of `webdriverio` and `@wdio/types`, but they are now optional peers.

- **Testrunner mode:** nothing new to install; the testrunner supplies them.
- **Standalone mode:** install `webdriverio` next to the service. With standard node_modules package resolution, this also provides `@wdio/types`.
- **pnpm (hoisting disabled), or Yarn Plug'n'Play:** in either mode, list `webdriverio` and `@wdio/types` as direct dependencies.

### Rust crates

#### Update the crates together

`wdio-dioxus`, `wdio-dioxus-bridge` and `wdio-dioxus-embedded-driver` 2.0 all need to be updated together, alongside `@wdio/dioxus-service`.

**Before (v1):**

```toml
[dependencies]
wdio-dioxus = "1"
```

**After (v2):**

```toml
[dependencies]
wdio-dioxus = "2"
```

`wdio-dioxus` brings the bridge and the embedded driver, so apps that depend on it need no other entry. If your app depends on `wdio-dioxus-embedded-driver` or `wdio-dioxus-bridge` directly, replace them with `wdio-dioxus = "2"` and change `wdio_dioxus_embedded_driver::install(config)` or `wdio_dioxus_bridge::install(config)` to `wdio_dioxus::install(config)`. Then run `cargo update` so the lockfile holds no 1.x copy.

#### Apps with their own window callback

On Windows, the embedded driver needs WebView2's focus emulation (see [Focus on Windows](#focus-on-windows)). If your app calls `window_state::register_window` from the bridge, call `wdio_dioxus::on_window` instead. Otherwise the app gets no focus emulation.

**Before (v1):**

```rust
config = config.with_on_window(|window, _dom| {
    #[cfg(debug_assertions)]
    wdio_dioxus_bridge::window_state::register_window(&window);
});
```

**After (v2):**

```rust
config = config.with_on_window(|window, dom| {
    #[cfg(debug_assertions)]
    wdio_dioxus::on_window(&window, dom);
});
```

See [Apps With Their Own Window Callback](../app-setup.md#apps-with-their-own-window-callback).

### Configuration and options

#### Removed options

`commandTimeout` has been removed from the service options. To bound each WebDriver request, set WebdriverIO's `connectionRetryTimeout`.

`rootDir` has been removed from the service and standalone session options. To specify the app binary, set `appBinaryPath` or a capability’s `'dioxus:options'.application`.
`'dioxus:options'.webviewOptions` has also been removed and has no WebdriverIO replacement. To set the native app’s initial window size, use Dioxus’s `Config::with_window` with `WindowBuilder::with_inner_size` in the app.

#### `'dioxus:options'.args` is now passed to the app

In v1, `'dioxus:options'.args` was ignored, so the app received `appArgs`. In v2, setting `args` overrides `appArgs` for that capability.

The lists are not merged: `args` must contain every argument you want to pass, and `args: []` launches the app with no arguments. Remove `args` to continue using `appArgs`.

For example:

```ts
services: [['@wdio/dioxus-service', { appArgs: ['--debug'] }]],
capabilities: [
  {
    'dioxus:options': {
      application: './target/debug/my_app',
      args: ['--verbose'],
    },
  },
],
```

v1 passes `--debug` to this app; v2 passes `--verbose`. To preserve v1’s behaviour, delete `args` from the capability.

See [`dioxus:options` Fields](../configuration.md#dioxusoptions-fields).

#### `driverProvider` per capability

`driverProvider` in a capability's `wdio:dioxusServiceOptions` now overrides the service-level value for that capability; v1 used only the first capability's setting.

v2 validates every capability before startup. Any capability resolving to `'external'`, including through inheritance, stops the run because `'external'` isn't available yet ([#713](https://github.com/webdriverio/desktop-mobile/issues/713)). Remove the setting to use the default `'embedded'`, or set `'embedded'` explicitly. Unknown values also stop the run.

#### `embeddedPort` is a preferred port

`embeddedPort` is now a preference, not a fixed assignment. The service skips busy ports, chooses a free port for each app and connects to it automatically. In v1, it used the port without checking it, so an app left over from an earlier run could answer instead.

No change is needed unless your own tooling connects to the server directly and assumes it uses exactly `embeddedPort`. See [`embeddedPort`](../configuration.md#embeddedport-number-optional).

### Mocking

#### The bulk mock methods take a target

The optional argument of `clearAllMocks()`, `resetAllMocks()` and `restoreAllMocks()` is renamed from `commandPrefix` to `target`. In v1 it matched the start of each command name. Now it matches whole names, so add a `*` to match part of one: `'read'` no longer covers `read_file`, but `'read_*'` does. It also no longer accepts a `dioxus.` prefix: pass `'read_file'`, not `'dioxus.read_file'`.

See [Targets](../api-reference.md#targets).

#### Each multiremote instance has its own mocks

Multiremote mocks are now isolated per instance. `clearAllMocks()`, `resetAllMocks()`, `restoreAllMocks()` and `isMockFunction(command)` on an instance cover only that instance's mocks; on the root, they cover every instance. Update tests that expected one instance's mock operations to affect another.

#### Mocks can't be created on the multiremote root

`browser.dioxus.mock()` now throws on the multiremote root. A root mock didn't record the calls each app made, so `expect(mock).not.toHaveBeenCalled()` passed when it shouldn't have. Create the mock on each instance instead:

```ts
for (const name of browser.instances) {
  await browser.getInstance(name).dioxus.mock('read_file');
}
```

#### `clearMocks`, `resetMocks` and `restoreMocks` take effect

`clearMocks`, `resetMocks` and `restoreMocks` did nothing in v1. They now run before each test, on every mock. Remove them if your tests rely on mocks carrying over between tests.

v1 also ignored `clearMocksPrefix`, `resetMocksPrefix` and `restoreMocksPrefix`, and v2 removes them. To clean up only some commands' mocks, call the bulk method with a [target](#the-bulk-mock-methods-take-a-target) in a `beforeEach` hook:

```ts
beforeEach(async () => {
  await browser.dioxus.restoreAllMocks('read_*');
});
```

#### `undefined` arguments in call data

Recorded calls now preserve `undefined` arguments, including nested ones, instead of converting them to `null`. Update assertions such as `expect(mock).toHaveBeenCalledWith(null)` to use `undefined`. `invoke('cmd')` with no arguments records `[undefined]`.

#### Calling `mock()` again returns the same mock

`browser.dioxus.mock(command)` on a command that's already mocked now resets the existing mock and returns it, where it made a new one. A handle from an earlier `mock()` call stays the live mock, so `clearMocks`, `resetMocks` and `restoreMocks` keep reaching it.

#### `withImplementation()`

`mock.withImplementation(implFn, callbackFn)` now runs the callback in the app's webview and passes it `dx`. In v1, the callback ran in the test process and the temporary implementation never reached the app. Use `dx` instead of `browser`, and do test-side work before or after the callback.

The temporary implementation stays in place until the callback completes, and `withImplementation()` resolves with its awaited result.

**Before (v1):**

```ts
await mock.withImplementation(impl, async () => {
  await browser.dioxus.execute(({ invoke }) => invoke('my_command'));
});
```

**After (v2):**

```ts
const result = await mock.withImplementation(impl, ({ invoke }) => invoke('my_command'));
```

See [`withImplementation`](../api-reference.md#withimplementationimplfn-callbackfn).

### Scripts and `execute()`

#### Elements in script results

With the embedded driver, DOM elements and shadow roots in `browser.execute()` and `browser.dioxus.execute()` results now come back as W3C element references instead of `{}`. Pass an element reference to `browser.$()` to get the element. If code relied on the old `{}` result, return a plain value instead, such as the element's ID.

Iterable objects with a numeric `length`, including `NodeList` and `HTMLCollection`, now come back as arrays rather than objects keyed by index. Update assertions that expect the old shape.

#### `execute()` return types

`browser.dioxus.execute()` is now typed as resolving with the script's awaited result, matching its runtime behaviour. Update TypeScript annotations or casts that accommodated the old nested `Promise` type. Use `invoke<Metrics>('get_metrics')` to specify a command's result type.

On the multiremote root, `execute()` is now typed as resolving with one result per instance, in instance order, again matching its existing runtime behaviour. Update annotations that relied on the old single-result type, or call it on an instance with `browser.getInstance('app1').dioxus.execute(...)`. Explicitly typed root APIs can use `DioxusServiceAPI<'root'>`.

### Embedded driver behaviour

These changes apply to the default embedded provider. The driver's [Keyboard Events](https://github.com/webdriverio/desktop-mobile/blob/wdio-dioxus-embedded-driver@v2.0.0/packages/dioxus-embedded-driver/README.md#keyboard-events) section covers the detailed behaviour.

#### Screenshots

Page and element screenshots now fail with `unsupported operation` instead of returning a blank image. This includes `browser.takeScreenshot()`, `saveScreenshot()`, element screenshots and visual-service commands. Wrap screenshot-on-failure hooks in `try`/`catch`, or skip screenshots for Dioxus.

#### Clear, Send Keys and Click

- **Send Keys** (`setValue()`, `addValue()`) now leaves `change` pending until focus leaves the field; in an input, Enter can commit it instead. Move focus, or press Enter in an input, before waiting for `change`.
- **Clear** (`clearValue()`) can fire `change` and leave the field blurred, and fires no `input`. Update tests that assert its event or focus behaviour.
- **Click** (`el.click()` with no options) now emits pointer and mouse events before `click` and can move focus, triggering `change` and `blur`. Update tests that expected only a `click` or no focus change.

#### Key codes and Shift

Key actions now send browser-style `key`, `code`, `keyCode` and modifier state. With Shift held, key actions and Send Keys also produce the shifted character. Update handlers and assertions that matched the old values.

For example, `a` has `keyCode: 65`, `!` has `code: 'Digit1'` with `shiftKey: true`, and `Key.Return` has `code: 'NumpadEnter'`, while `Key.Enter` keeps `code: 'Enter'`.

#### Key actions type text

Key actions can now type or delete in the focused field and fire `input`, where v1 left its value unchanged. Update tests that expected the value to stay the same. If the value changed, `change` fires when focus leaves the field.

#### Send Keys presses special keys

Special keys in `setValue()` and `addValue()` now act as keys instead of being inserted as text: Enter presses Enter, and Backspace deletes. Update tests that expected literal characters or an unchanged value.

Text sent to a non-editable element no longer becomes its `value`, and Send Keys to a file input fails with `invalid argument`.

#### Enter and Space

Enter in a form's input can now submit the form, and Enter or Space on a focused button can click it. A test that used Enter only to commit a value may now also submit or activate a button.

To prevent implicit submission, cancel Enter's `keydown` or the `submit`. To prevent button activation entirely, cancel Enter's `keydown` or Space's `keyup`.

#### Tab

Tab and Shift+Tab now move focus, and a tab character in Send Keys presses Tab instead of being inserted. Update tests that expected focus or the field's value to remain unchanged, or cancel the Tab `keydown` to keep focus where it is.

#### Release Actions

`releaseActions()` now releases held keys and pointer buttons together, latest press first, instead of releasing every key before any button. Update tests that assert the old event order.

#### Switching windows

The embedded driver can't switch windows, so `browser.dioxus.switchWindow()` now throws for any window but the session's own. It used to resolve without switching, so later commands still ran in the session's window. Remove calls that switch to other windows.

#### Focus on Windows

On Windows, WebView2 focus emulation now fires `focus` and `blur` when focus moves in a background window. Update tests that expected those handlers not to run.

Apps with their own `with_on_window` callback need a change to enable it: see [Apps with their own window callback](#apps-with-their-own-window-callback).

### Deeplinks

- **Multiremote:** `triggerDeeplink()` now throws when two instances run the same app, rather than letting the OS choose or start a copy. Test deeplinks without multiremote, or give each instance its own app. See [Multiremote](../deeplink-testing.md#multiremote).
- **Browser mode:** `triggerDeeplink()` now throws instead of opening the URL through the OS. Run deeplink tests in native mode.

### Browser mode

- `browser.dioxus.execute()` now throws, where it ran the script against the page's mocked commands. Use `browser.execute()` for frontend code, or `browser.dioxus.mock()` to stub a command. `switchWindow()` and `listWindows()` throw too.
- Each capability now opens its own `devServerUrl` instead of the first capability's. If you relied on sharing the first URL, remove the per-capability overrides and set the shared URL at service level.
- Capabilities must all use the same `mode`; mixing `'native'` and `'browser'` stops the run. Set `mode` consistently.
- `devServer` is a service-level option only. Move it out of `wdio:dioxusServiceOptions`. A standalone session still takes it in `startWdioSession()`'s second argument. A command or object `devServer` also needs `devServerUrl` at service level.

**Before (v1):**

```ts
capabilities: [
  {
    browserName: 'dioxus',
    'wdio:dioxusServiceOptions': { mode: 'browser', devServer: 'pnpm dev' },
  },
],
services: [['@wdio/dioxus-service', {}]],
```

**After (v2):**

```ts
capabilities: [{ browserName: 'dioxus', 'wdio:dioxusServiceOptions': { mode: 'browser' } }],
services: [['@wdio/dioxus-service', { devServer: 'pnpm dev', devServerUrl: 'http://localhost:8080' }]],
```

See [Auto-managing the dev server](../browser-mode.md#auto-managing-the-dev-server).

### Standalone mode

#### `createDioxusCapabilities()` takes the service options

[`createDioxusCapabilities()`](../api-reference.md#createdioxuscapabilitiesoptions) now takes one object of service options, with `appBinaryPath` in it, instead of the app path and a few options. Any service option can go in it, service-level ones included. It throws when `appBinaryPath` is missing outside browser mode, and in browser mode it leaves out `dioxus:options`. It no longer sets `args: []` when you pass no `appArgs`, so a global `appArgs` now reaches the app.

**Before (v1):**

```ts
const capabilities = createDioxusCapabilities('./target/debug/my_app', { appArgs: ['--test'] });
```

**After (v2):**

```ts
const capabilities = createDioxusCapabilities({ appBinaryPath: './target/debug/my_app', appArgs: ['--test'] });
```

#### Standalone service options

A standalone session's worker now gets the service-level options from [`startWdioSession()`](../api-reference.md#startwdiosessioncapabilities-globaloptions)'s second argument, with the `wdio:dioxusServiceOptions` in the capabilities merged over them, as the launcher always did. A `mode`, `devServerUrl` or `driverProvider` you passed there in v1, which reached only the launcher, now applies to the whole session.

`clearMocks`, `resetMocks` and `restoreMocks` now log a warning in standalone mode, where no test runs to apply them. Call `browser.dioxus.clearAllMocks()`, `resetAllMocks()` or `restoreAllMocks()` instead.

#### Sessions

- Native sessions now use WebdriverIO's request timeout and retry defaults instead of setting the timeout to four times `startTimeout` and retrying 10 times. To preserve the old timeout, pass `connectionRetryTimeout` in the second argument, set to four times the capability's previous `startTimeout`.
- `cleanupWdioSession()` now deletes the session itself. Use it instead of calling `browser.deleteSession()` separately.
- A standalone session can't reuse a command-form `devServer` at the same URL until the previous session's `cleanupWdioSession()` stops it. To share a server, start it yourself and pass `devServerUrl` without `devServer`.

For example, a capability with `startTimeout: 30_000` previously produced a 120-second request timeout. Preserve that with:

```ts
const browser = await startWdioSession(capabilities, { connectionRetryTimeout: 120_000 });
```

See [`startWdioSession`](../api-reference.md#startwdiosessioncapabilities-globaloptions).

## Verification

After updating, verify your migration:

1. **Check your `package.json`**: `@wdio/dioxus-service` is `^2`, and WebdriverIO is 9.33.0+ or 10.2.0+.
2. **Check your `Cargo.toml` and `Cargo.lock`**: `wdio-dioxus` is `"2"`, and `cargo tree -i wdio-dioxus-bridge` shows only 2.x.
3. **Check your config**: no `commandTimeout`, `rootDir`, `webviewOptions` or `driverProvider: 'external'`, and `devServer` only at service level.
4. **Run your tests**: failures from the embedded driver's new events, keys and focus moves point at the matching section above.
