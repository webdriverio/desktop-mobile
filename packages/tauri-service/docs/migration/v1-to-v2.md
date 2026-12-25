# Migration Guide: v1 → v2

What changes when you upgrade from v1 to v2, and what to do about it. Most of the behaviour changes are in the embedded driver, and bring it closer to Chrome via chromedriver.

## What's New in v2

For the full list of changes, see the [v2.0.0 release notes](../release-notes/v2.0.0.md). New features are additive. The sections below cover what you may have to change.

### WebdriverIO v10

v2 runs on WebdriverIO v10 as well as v9. Moving to v10 is optional. If you do, follow WebdriverIO's [v9 → v10 migration guide](https://webdriver.io/docs/v10-migration) for the changes in your own tests, such as strict `$`, the removed `multiremotebrowser` global and `executeAsync`, and Mocha 12. Two of v10's changes show in a Tauri app:

- **Linux display:** the v10 testrunner starts a display server itself (Weston if it's installed and Xvfb otherwise), so no `xvfb-run` wrapper is needed. If you are using WebdriverIO v9, keep wrapping your test runs with `xvfb-run`. See [Linux Without a Display](../quick-start.md#linux-without-a-display).
- **Async `browser.execute()`:** `browser.execute(async () => …)` is now awaited on Tauri's macOS and Linux drivers.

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

#### The service no longer exports `browser`

Import `browser` from `@wdio/globals` instead. The service no longer depends on `@wdio/globals`, so standalone scripts don't need it installed.

```ts
import { browser } from '@wdio/globals';
```

If the old import was the only thing loading the `browser.tauri` types, add the service to `types` in your `tsconfig.json`:

```json
{
  "compilerOptions": {
    "types": [
      "node",
      "@wdio/globals/types",
      "@wdio/tauri-service"
    ]
  }
}
```

#### Update the service, the plugin and the embedded driver together

`@wdio/tauri-service`, `@wdio/tauri-plugin`, `tauri-plugin-wdio` and `tauri-plugin-wdio-webdriver` 2.0 all need to be updated together.

**Before (v1):**

```toml
# src-tauri/Cargo.toml
[dependencies]
tauri-plugin-wdio = "1"
tauri-plugin-wdio-webdriver = "1"
```

```json
{
  "devDependencies": {
    "@wdio/tauri-plugin": "^1.5.1",
    "@wdio/tauri-service": "^1.5.1"
  }
}
```

**After (v2):**

```toml
# src-tauri/Cargo.toml
[dependencies]
tauri-plugin-wdio = "2"
tauri-plugin-wdio-webdriver = "2"
```

```json
{
  "devDependencies": {
    "@wdio/tauri-plugin": "^2.0.0",
    "@wdio/tauri-service": "^2.0.0"
  }
}
```

Leave out `tauri-plugin-wdio-webdriver` if you use the `external` or `crabnebula` provider.

#### Tauri and Rust versions

- `tauri-plugin-wdio` needs `tauri` 2.10+ and Rust 1.77.2+.
- `tauri-plugin-wdio-webdriver`, the embedded driver, needs `tauri` 2.13+ and Rust 1.92+. Apps on the default `embedded` provider update `tauri` to 2.13.

#### `@tauri-apps/api` is a peer of `@wdio/tauri-plugin`

`@wdio/tauri-plugin` now uses the app's `@tauri-apps/api` (2.10+) instead of bringing its own, and no longer brings `@tauri-apps/plugin-log`. Install `@tauri-apps/api` in the app if it isn't there already, and add `@tauri-apps/plugin-log` yourself if your app imports it.

### Configuration and options

#### `driverProvider: 'official'` is removed

Use `'external'`, which `'official'` already mapped to. Unknown values now stop the run, where they used to fall back to `tauri-driver`.

**Before (v1):**

```ts
services: [['@wdio/tauri-service', { driverProvider: 'official' }]],
```

**After (v2):**

```ts
services: [['@wdio/tauri-service', { driverProvider: 'external' }]],
```

#### Removed options

`commandTimeout` has been removed from the service options and from `createTauriCapabilities()`. To bound each WebDriver request, set WebdriverIO's `connectionRetryTimeout`.

`rootDir` has been removed from the service options, `wdio:tauriServiceOptions` and `startWdioSession()`'s second argument.

**Before (v1):**

```ts
export const config = {
  services: [['@wdio/tauri-service', { commandTimeout: 60000, rootDir: './app' }]],
};
```

**After (v2):**

```ts
export const config = {
  connectionRetryTimeout: 60000,
  services: ['@wdio/tauri-service'],
};
```

[`tauri:options.webviewOptions`](../configuration.md#webviewoptions-windows-external-provider) no longer takes `width` or `height`, which never had an effect. Remove them.

#### `appArgs` and `env` reach the app with every provider

With the `external` and `crabnebula` providers, [`appArgs`](../configuration.md#appargs-string-optional) and [`env`](../configuration.md#env-recordstring-string-optional) now reach the app. Remove any you set but didn't want applied.

`tauri:options.args`, when set, now overrides `appArgs` with the `embedded` provider too. The lists are not merged: make `args` the app's full argument list, or remove it to use `appArgs`.

#### Driver options are service-level only

`tauriDriverPort`, `autoDownloadEdgeDriver` and `edgeDriverVersion` no longer type-check in `wdio:tauriServiceOptions`, where they had no effect. Delete them there, or move them to the service options if you want them applied. A standalone session still takes them in `startWdioSession()`'s second argument.

**Before (v1):**

```ts
capabilities: [
  {
    'wdio:tauriServiceOptions': { tauriDriverPort: 4500 },
  },
],
```

**After (v2):**

```ts
services: [['@wdio/tauri-service', { tauriDriverPort: 4500 }]],
```

#### `embeddedPort` is a preferred port

[`embeddedPort`](../configuration.md#embeddedport-number-optional) is now a preference, not a fixed assignment. The service skips busy ports, chooses a free port for each app and connects to it automatically.

No change is needed unless your own tooling connects to the server directly and assumes it uses exactly `embeddedPort`.

#### The embedded WebDriver server starts only when `TAURI_WEBDRIVER_PORT` is set

`tauri_plugin_wdio_webdriver::init()` now starts the WebDriver server only when the app is launched with `TAURI_WEBDRIVER_PORT` set, so `tauri dev` and a debug build opened on its own no longer open a port. The service sets it, so tests run through `@wdio/tauri-service` need no change. If you connect to the server yourself, start the app with it set, and connect through `127.0.0.1` or `localhost`:

```bash
TAURI_WEBDRIVER_PORT=4445 cargo tauri dev
```

`init_with_port(port)` still starts the server whenever the app runs. The `DEFAULT_PORT` constant is removed.

#### A failing `onPrepare` or `onWorkerStart` stops the run

A launcher failure, such as an app binary that isn't found or a driver that doesn't start, now stops the run, where WebdriverIO used to log it and carry on.

### Mocking

#### The bulk mock methods take a target

The optional argument of `clearAllMocks()`, `resetAllMocks()` and `restoreAllMocks()` is renamed from `commandPrefix` to `target`. In v1 it matched the start of each command name. Now it matches whole names, so add a `*` to match part of one: `'read'` no longer covers `read_file`, but `'read_*'` does.

See [Targets](../api-reference.md#targets).

#### The `*MocksPrefix` options are removed

`clearMocks`, `resetMocks` and `restoreMocks` now cover every mock. To clean up only some commands' mocks, call the bulk method with a [target](#the-bulk-mock-methods-take-a-target) in a `beforeEach` hook:

**Before (v1):**

```ts
services: [['@wdio/tauri-service', { restoreMocks: true, restoreMocksPrefix: 'read' }]],
```

**After (v2):**

```ts
beforeEach(async () => {
  await browser.tauri.restoreAllMocks('read_*');
});
```

#### Mocks see the commands the app invokes

In native mode, a mock now also applies to the commands the app invokes itself, through `@tauri-apps/api`'s `invoke()`, `window.__TAURI__.core.invoke` or `emit()`. Those calls used to reach Rust.

A test that leaves a mock registered while it drives the app now gets the mock's value in the app. Restore the mock (`mockRestore()` or `browser.tauri.restoreAllMocks()`) before the app's own call should reach Rust.

#### Bulk mock failures

A failed bulk mock operation now attempts every mock, then throws one error listing every failure, where it stopped at the first.

- In `afterTest` (`clearMocks`, `resetMocks`, `restoreMocks`), WebdriverIO reports the error as an `AfterTest` hook failure and doesn't fail the test.
- `clearAllMocks()`, `resetAllMocks()` and `restoreAllMocks()` reject, so they fail the test that calls them.

#### `undefined` arguments in call data

Recorded calls now preserve `undefined` arguments, including nested ones, instead of converting them to `null`. Update assertions such as `expect(mock).toHaveBeenCalledWith(null)` to use `undefined`. `invoke('cmd')` with no arguments records `[undefined]`.

#### Browser-mode mocks get only the args

In browser mode, a mock now gets only the args, as in native mode, and no longer Tauri's `InvokeOptions`. Each call records `[args]`, so drop the trailing `null` from assertions.

**Before (v1):**

```ts
expect(mock).toHaveBeenCalledWith({ name: 'Ada' }, null);
```

**After (v2):**

```ts
expect(mock).toHaveBeenCalledWith({ name: 'Ada' });
```

#### `withImplementation()`

The temporary implementation stays in place until the [`withImplementation()`](../api-reference.md#withimplementationimplfn-callbackfn) callback completes, including any promise it returns. The callback takes only `{ core: { invoke } }`, as an `execute()` script does, and `browser.tauri.execute()` and `withImplementation()` are typed as resolving with its awaited result. Remove extra callback parameters, and casts that worked around the old nested `Promise` type.

### Scripts and `execute()`

#### A `browser.tauri.execute()` script's first argument

A [`browser.tauri.execute()`](../api-reference.md#browsertauriexecutescript-args) script's first argument is typed as `{ core: { invoke } }`. `TauriAPIs` no longer declares `app`, `window` or `event`, which were never passed. `core.invoke` takes a command and at most an args object.

**Before (v1):**

```ts
await browser.tauri.execute(async (tauri) => tauri.app?.getVersion());
```

**After (v2):**

```ts
await browser.tauri.execute((tauri) => tauri.core.invoke('plugin:app|version'));
```

#### Elements in script results

DOM elements and shadow roots in `browser.execute()` and `browser.tauri.execute()` results now come back as W3C element references instead of `null` or `{}`. Pass an element reference to `browser.$()` to get the element. If code relied on the old result, return a plain value instead, such as the element's ID.

Iterable objects with a numeric `length`, including `NodeList`, now come back as arrays rather than objects keyed by index. Update assertions that expect the old shape.

This applies to `browser.execute()` with the `embedded` provider, and to `browser.tauri.execute()` with every provider, with these exceptions:

- CrabNebula's macOS driver still returns an element as `{}` ([#1060](https://github.com/webdriverio/desktop-mobile/issues/1060)).
- On Linux, WebKitWebDriver returns a shadow root as an element reference ([#1052](https://github.com/webdriverio/desktop-mobile/issues/1052)).
- With the `external` and `crabnebula` providers, a script for another window, chosen with `windowLabel`, still returns `{}` for elements.

With the `external` and `crabnebula` providers, `browser.tauri.execute()` now runs in the session's current window, or the frame chosen with `switchToFrame()`. A script's error comes through without the `Promise error: Failed to execute script:` prefix, so update tests that match it.

#### `browser.tauri.execute()` follows the session's window

`browser.tauri.execute()` and `browser.tauri.mock()` target the window the WebDriver session is in. `browser.switchToWindow()` moves them, as `browser.tauri.switchWindow()` does, and so does the service when it moves the session to the window with focus before an element command. In v1 they stayed in the `windowLabel` window, or the last one `switchWindow()` chose, so a script could run in one window while `browser.$()` searched another.

When the app closes or hides the window the session is in, such as a splash screen, switch to another window before your next command.

Mocks stay in the window they were registered in. To run a script in another window without moving the session, pass the window to the call:

```ts
import { withExecuteOptions } from '@wdio/tauri-service';

await browser.tauri.execute(({ core }) => core.invoke('get_settings'), withExecuteOptions({ windowLabel: 'settings' }));
```

### Embedded driver behaviour

These changes apply to the default `embedded` provider. The crate's [Keyboard Events](https://github.com/webdriverio/desktop-mobile/blob/tauri-plugin-wdio-webdriver@v2.0.0/packages/tauri-plugin-webdriver/README.md#keyboard-events) section covers the detailed behaviour.

#### Clear, Send Keys and Click

- **Send Keys** (`setValue()`, `addValue()`) now leaves `change` pending until focus leaves the field; in an input, Enter can commit it instead. Move focus, or press Enter in an input, before waiting for `change`. Pointer actions such as `browser.action()` don't move focus.
- **Clear** (`clearValue()`) can fire `change` and leave the field blurred, and fires no `input`, so an app that updates its state only on `input`, such as Vue's `v-model`, doesn't see the field emptied. It refuses a disabled, read-only or non-editable element, including a web component's host, with `invalid element state`: target the inner input instead.
- **Click** (`el.click()` with no options) now emits pointer and mouse events before `click` and can move focus, triggering `change` and `blur`. Update tests that expected only a `click` or no focus change.

#### Key codes and Shift

Key actions now send browser-style `key`, `code`, `keyCode` and modifier state. With Shift held, key actions and Send Keys also produce the shifted character. Update handlers and assertions that matched the old values.

For example, `a` has `keyCode: 65` (was 97), `!` has `code: 'Digit1'` with `shiftKey: true`, and `Key.Enter` keeps `code: 'Enter'`.

#### Key actions type text

A field edited by `browser.keys()` now fires `change` when focus leaves it, if its value changed. A newline or `\b` in `browser.keys()` or `setValue()` presses Enter or Backspace, so a newline commits an input's `change`.

#### Enter and Space

Enter in a form's input can now submit the form, and Enter or Space on a focused button can click it. A test that used Enter only to commit a value may now also submit or activate a button.

To prevent implicit submission, cancel Enter's `keydown` or the `submit`. To prevent button activation entirely, cancel Enter's `keydown` or Space's `keyup`.

#### Tab

Tab and Shift+Tab now move focus, and a tab character in Send Keys presses Tab instead of being inserted. Update tests that expected focus or the field's value to remain unchanged, or cancel the Tab `keydown` to keep focus where it is.

#### Release Actions

`releaseActions()` now releases held keys and pointer buttons together, latest press first, instead of releasing every key before any button. Update tests that assert the old event order.

#### Focus on Windows

On Windows, WebView2 focus emulation now fires `focus` and `blur` when focus moves in a background window. Update tests that expected those handlers not to run.

### Deeplinks

#### `triggerDeeplink()` emits the deep-link plugin's event

With the `embedded` provider, and CrabNebula on macOS, `triggerDeeplink()` now emits the deep-link plugin's `deep-link://new-url` event, which the app's `onOpenUrl` / `on_open_url` handlers receive. It no longer writes `window.receivedDeeplinks` or `window.deeplinkCount`: read what your handler records instead. See [How the Deeplink Reaches Your App](../deeplink-testing.md#how-the-deeplink-reaches-your-app).

The app's capabilities need `wdio:allow-emit-deep-link`, which `wdio:default` includes. If you list the plugin's permissions one by one, add it:

**Before (v1):**

```json
{
  "permissions": [
    "core:default",
    "wdio:allow-execute"
  ]
}
```

**After (v2):**

```json
{
  "permissions": [
    "core:default",
    "wdio:allow-execute",
    "wdio:allow-emit-deep-link"
  ]
}
```

#### Multiremote deeplinks

With the `external` provider, and CrabNebula on Windows and Linux, `triggerDeeplink()` now throws when two multiremote instances run the same app, rather than letting the OS start another copy. Use the `embedded` provider, or test deeplinks without multiremote. See [Multiremote](../deeplink-testing.md#multiremote).

### Standalone mode

#### `createTauriCapabilities()` takes the service options

[`createTauriCapabilities()`](../api-reference.md#createtauricapabilitiesoptions) now takes one object of service options, with `appBinaryPath` in it, instead of the app path and a few options. Any service option can go in it. It throws when `appBinaryPath` is missing outside browser mode, and in browser mode it leaves out `tauri:options`.

**Before (v1):**

```ts
const capabilities = createTauriCapabilities('./path/to/app', { appArgs: ['--debug'] });
```

**After (v2):**

```ts
const capabilities = createTauriCapabilities({ appBinaryPath: './path/to/app', appArgs: ['--debug'] });
```

#### Mock options in standalone mode

`clearMocks`, `resetMocks` and `restoreMocks` now log a warning in standalone mode, where no test runs to apply them. Call `browser.tauri.clearAllMocks()`, `resetAllMocks()` or `restoreAllMocks()` instead.

#### Sessions

- Sessions now use WebdriverIO's request timeout and retry defaults instead of setting the timeout to four times `startTimeout` and retrying 10 times. To preserve the old timeout, pass `connectionRetryTimeout` in the second argument, set to four times the capability's previous `startTimeout`.
- [`cleanupWdioSession()`](../api-reference.md#cleanupwdiosessionbrowser) now deletes the session itself. Use it instead of calling `browser.deleteSession()` separately.
- A standalone session can't reuse a command-form `devServer` at the same URL until the previous session's `cleanupWdioSession()` stops it. To share a server, start it yourself and pass `devServerUrl` without `devServer`.

For example, a capability with `startTimeout: 30_000` previously produced a 120-second request timeout:

**Before (v1):**

```ts
const browser = await startWdioSession(capabilities, { rootDir: process.cwd() });
// ...
await browser.deleteSession();
```

**After (v2):**

```ts
const browser = await startWdioSession(capabilities, { connectionRetryTimeout: 120_000 });
// ...
await cleanupWdioSession(browser);
```

See [`startWdioSession`](../api-reference.md#startwdiosessioncapabilities-globaloptions).

### Browser mode

- Each capability now opens its own `devServerUrl` instead of the first capability's. If you relied on sharing the first URL, remove the per-capability overrides and set the shared URL at service level.
- Capabilities must all use the same `mode`; mixing `'native'` and `'browser'` stops the run. Set `mode` consistently.
- `devServer` is a service-level option only. Move it out of `wdio:tauriServiceOptions`. A standalone session still takes it in `startWdioSession()`'s second argument. A command or object `devServer` also needs `devServerUrl` at service level.

**Before (v1):**

```ts
capabilities: [
  {
    'wdio:tauriServiceOptions': { mode: 'browser', devServer: 'pnpm dev', devServerUrl: 'http://localhost:1420' },
  },
],
services: ['@wdio/tauri-service'],
```

**After (v2):**

```ts
capabilities: [{ 'wdio:tauriServiceOptions': { mode: 'browser' } }],
services: [['@wdio/tauri-service', { devServer: 'pnpm dev', devServerUrl: 'http://localhost:1420' }]],
```

See [Auto-managing the dev server](../browser-mode.md#auto-managing-the-dev-server).

### Multiremote

#### Each instance has its own mocks

Multiremote mocks are now isolated per instance. `clearAllMocks()`, `resetAllMocks()`, `restoreAllMocks()` and `isMockFunction()` on an instance cover only that instance's mocks; on the root, they cover every instance. Update tests that expected one instance's mock operations to affect another.

#### Mocks can't be created on the multiremote root

`browser.tauri.mock()` now throws on the multiremote root. A root mock didn't record the calls each app made, so `expect(mock).not.toHaveBeenCalled()` passed when it shouldn't have. Create the mock on each instance instead:

```ts
for (const name of browser.instances) {
  await browser.getInstance(name).tauri.mock('read_file');
}
```

#### Instance options take effect

- `clearMocks`, `resetMocks` and `restoreMocks` set in an instance's `wdio:tauriServiceOptions` now apply to that instance's mocks. An instance that doesn't set one uses the service-level value.
- A `windowLabel` set in an instance's `wdio:tauriServiceOptions` now sets that instance's default window.

#### The root's `execute()` and `listWindows()`

On the multiremote root, `execute()` is now typed as resolving with one result per instance, in instance order, matching its existing runtime behaviour. `listWindows()` now resolves with one list per instance, such as `[['main'], ['main', 'settings']]`, where it listed one app's windows.

Update code that read either result as one value, or call the method on an instance with `browser.getInstance('app1').tauri.listWindows()`. Explicitly typed root APIs can use `TauriServiceAPI<'root'>`.

When an instance fails, the root's `execute()`, `emitEvent()` and `listWindows()` now wait for the others, then reject with an error naming each instance that failed.

#### One `driverProvider` per run

Capabilities or instances that resolve to different `driverProvider` values now stop the run. Set [`driverProvider`](../configuration.md#driverprovider-embedded--external--crabnebula-optional) once in the service options, or to the same value everywhere. An unset `driverProvider` is `'embedded'`.

## Verification

After updating, verify your migration:

1. **Check your `package.json`:** `@wdio/tauri-service` and `@wdio/tauri-plugin` are `^2`, WebdriverIO is 9.33.0+ or 10.2.0+, and Node.js is 22.23.4+, 24.22.1+ or 26.12.1+.
2. **Check your `Cargo.toml`:** `tauri-plugin-wdio` and `tauri-plugin-wdio-webdriver` are `"2"`, and `tauri` is 2.13+ (2.10+ without `tauri-plugin-wdio-webdriver`).
3. **Check your config:** no `'official'`, `commandTimeout`, `rootDir` or `webviewOptions` `width`/`height`, and no `devServer` or `tauriDriverPort` in `wdio:tauriServiceOptions`.
4. **Run your tests:** failures from the embedded driver's new events, keys and focus moves, from mocks reaching the app's own calls, or from element results point at the matching section above.
