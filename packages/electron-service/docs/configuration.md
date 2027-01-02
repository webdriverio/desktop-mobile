# Configuration

This document covers all configuration options for the WDIO Electron Service, including service options and Chromedriver configuration.

## Service Configuration

Set options on the service, or per capability in `wdio:electronServiceOptions`. A capability's value takes precedence over the service's. Some options work only at the service level; their sections say so.

For example, this WebdriverIO configuration:

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  services: [
    [
      'electron',
      {
        appBinaryPath: '/foo/bar/myApp',
      },
    ],
  ],
  capabilities: [
    {
      browserName: 'electron',
      'wdio:electronServiceOptions': {
        appBinaryPath: '/foo/bar/myOtherApp',
        appArgs: ['foo', 'bar'],
      },
    },
  ],
  // ...
};
```

...would result in the following configuration object:

```json
{
  "appBinaryPath": "/foo/bar/myOtherApp",
  "appArgs": [
    "foo",
    "bar"
  ]
}
```

## Service Options

The service supports the following configuration options:

### `appArgs`:

An array of string arguments to be passed through to the app on execution of the test run. Electron [command line switches](https://www.electronjs.org/docs/latest/api/command-line-switches) and some [Chromium switches](https://peter.sh/experiments/chromium-command-line-switches) can be used here.

Setting `appArgs` replaces the default `['--no-sandbox']`. To keep the app running without the sandbox, include `--no-sandbox` in your list.

The app receives both `goog:chromeOptions.args` and `appArgs`, so a flag in both lists is passed twice. In [browser mode](./browser-mode.md), `appArgs` aren't passed to Chrome; set Chrome flags in `goog:chromeOptions.args`.

Type: `string[]`
Default: `['--no-sandbox']`

### `appBinaryPath`:

The path to the Electron binary of the app for testing. In most cases the service will determine the path to your app automatically [(check here)](#automatic-detection-of-app-binary), but if this fails for some reason, e.g. your app is in a different repository from your tests, then it is recommended to set this value manually.

If you manually set the path to the Electron binary, the path will be in different formats depending on the build tool you are using, how that tool is configured, and which OS you are building the app on.

**Note:** `appBinaryPath` tells the service where your app is, but not which Chromedriver to run against it — that is still derived from the `electron` dependency in your `package.json`. If your app is built elsewhere and the tests have no local Electron install, set `browserVersion` or `wdio:chromedriverOptions.binary` as well, or the run will fail with _"Could not determine the Electron version under test"_. See [Chromedriver Configuration](#chromedriver-configuration).

Here are some examples of binary paths using default build configurations for a hypothetical app called `myApp` which is built in the `workspace/myApp` directory:

#### macOS (Arm)

```ts
'/workspace/myApp/dist-electron/mac-arm64/myApp.app/Contents/MacOS/myApp'; // Electron Builder
'/workspace/myApp/out/myApp-darwin-arm64/myApp.app/Contents/MacOS/myApp'; // Electron Forge
```

#### macOS (Intel)

```ts
'/workspace/myApp/dist-electron/mac/myApp.app/Contents/MacOS/myApp'; // Electron Builder
'/workspace/myApp/out/myApp-darwin-x64/myApp.app/Contents/MacOS/myApp'; // Electron Forge
```

#### macOS (Universal)

```ts
'/workspace/myApp/dist-electron/mac-universal/myApp.app/Contents/MacOS/myApp'; // Electron Builder
'/workspace/myApp/out/myApp-darwin-universal/myApp.app/Contents/MacOS/myApp'; // Electron Forge
```

#### Linux

```ts
'/workspace/myApp/dist-electron/linux-unpacked/myApp'; // Electron Builder
'/workspace/myApp/out/myApp-linux-x64/myApp'; // Electron Forge
```

#### Linux (Arm)

```ts
'/workspace/myApp/dist-electron/linux-arm64-unpacked/myApp'; // Electron Builder
'/workspace/myApp/out/myApp-linux-arm64/myApp'; // Electron Forge
```

#### Windows

```ts
'C:\\workspace\\myApp\\dist-electron\\win-unpacked\\myApp.exe'; // Electron Builder
'C:\\workspace\\myApp\\out\\myApp-win32-x64\\myApp.exe'; // Electron Forge
```

#### Windows (Arm)

```ts
'C:\\workspace\\myApp\\dist-electron\\win-arm64-unpacked\\myApp.exe'; // Electron Builder
'C:\\workspace\\myApp\\out\\myApp-win32-arm64\\myApp.exe'; // Electron Forge
```

Electron Builder names other architectures' folders the same way, such as `win-ia32-unpacked` and `linux-armv7l-unpacked`. Setting its `defaultArch` changes the names: see [Which build is used](#which-build-is-used).

Note:

- The above examples assume electron-builder's `"directories": { "output": "dist-electron" }` config (default is `"dist"`). Your actual binary path depends on your electron-builder configuration.
- Electron Forge uses a standardised output directory which can be represented as `out/{appName}-{OS}-{arch}`

Type: `string`

### `appEntryPoint`:

The path to the unpackaged entry point of the app for testing, e.g. your `main.js`. You will need Electron installed to use this feature. The `appEntryPoint` value overrides `appBinaryPath` if both are set.

**Warning - Deeplink Testing:**

`appEntryPoint` cannot be used for protocol handler testing on Windows or Linux. Protocol handlers on these platforms require an OS-registered executable binary to function correctly with the `browser.electron.triggerDeeplink()` method. You must use a packaged binary instead (either by setting `appBinaryPath` or letting the service auto-detect it). macOS works with both packaged binaries and script-based apps.

See the [Deeplink Testing guide](./deeplink-testing.md) for complete setup instructions.

Type: `string`

### `electronBuilderConfig`:

Path to a custom electron-builder configuration file. This is useful when you have multiple configurations (e.g., `electron-builder-staging.config.js`) that extend a common base configuration, and you need to tell the service which one to use for binary path detection.

When this option is provided, the service will load this specific configuration file and resolve any `extends` chain to determine the output settings.

Type: `string`
Example: `'config/electron-builder-staging.config.js'`

### `rootDir`:

Where the service looks for your app's `package.json`, searching upward from it. It reads the `electron` dependency there to choose the Chromedriver version, and the Electron Forge or electron-builder config to [find your app binary](#automatic-detection-of-app-binary). Set it when your WebdriverIO config isn't next to your app's `package.json`, as in a monorepo, or in [standalone mode](./standalone-mode.md), which has no WebdriverIO config.

Service level only. In standalone mode, pass it in `startWdioSession()`'s second argument.

Type: `string`
Default: WebdriverIO's `rootDir`, else the current working directory

### `devServer`:

Starts the dev server for browser mode before the run, waits until `devServerUrl` responds, and stops it afterwards. Ignored outside browser mode. Service level only: one dev server serves every capability.

Type: `string | { command, cwd?, env?, timeoutMs?, reuseExistingServer? } | () => Promise<{ url, close }>`

See [Auto-managing the dev server](./browser-mode.md#auto-managing-the-dev-server) for the three forms.

### `devServerUrl`:

The URL of the Vite (or webpack) dev server to navigate to when `mode` is `'browser'`. Must be a valid URL; the service throws a `SevereServiceError` at startup if the value is missing or malformed.

Type: `string`

Required when: `mode: 'browser'`

Example: `'http://localhost:5173'`

See the [Browser Mode Guide](./browser-mode.md) for full setup instructions.

### `mode`:

Controls which test execution mode the service uses.

Type: `'native' | 'browser'`

Default: `'native'`

- **`'native'`** (default) — launches your packaged Electron app via Chromedriver, establishes a CDP bridge to the main process, and provides the full `browser.electron.*` API surface.
- **`'browser'`** — skips binary detection, Chromedriver setup, and the CDP bridge entirely. The service sets `browserName` to `'chrome'` and navigates to `devServerUrl`. IPC calls are intercepted at the `window.electron.ipcRenderer` JavaScript boundary, making it suitable for fast renderer-only tests against a running dev server.

All capabilities in a session must use the same mode; mixing modes across capabilities throws a `SevereServiceError`.

Can be set at the global service level or overridden per capability via `wdio:electronServiceOptions`.

See the [Browser Mode Guide](./browser-mode.md) for a complete walkthrough.

### `clearMocks`:

Calls `mockClear()` on every mock before each test, clearing their call history, including calls made in the test's `beforeEach` hooks.

Type: `boolean`
Default: `false`

### `resetMocks`:

Calls `mockReset()` on every mock before each test's `beforeEach` hooks, clearing their call history and resetting their implementations. Mocks set up in those hooks keep their implementation, and their call history is cleared before the test.

Type: `boolean`
Default: `false`

### `restoreMocks`:

Calls `mockRestore()` on every mock before each test's `beforeEach` hooks, removing them and restoring the original functions. Mocks created in those hooks stay in place, and their call history is cleared before the test.

Type: `boolean`
Default: `false`

With `resetMocks` or `restoreMocks`, set up mocks in `beforeEach` or in the test. A mock set up in `before`, or in a root hook loaded through `mochaOpts.require`, is cleaned up before the first `beforeEach`.

To limit one of these to some mocks, call `clearAllMocks(target)`, `resetAllMocks(target)` or `restoreAllMocks(target)` in a `beforeEach` hook instead. See [Targets](./api-reference.md#targets).

**Multiremote:** an option set in an instance's `wdio:electronServiceOptions` overrides the service-level setting for that instance's mocks.

### `cdpBridgeTimeout`:

Timeout in milliseconds for the node debugger port to open, and for each request to the debugger. `0` keeps the default.

Type: `number`
Default: `10000` (10 seconds)

### `cdpBridgeWaitInterval`:

Interval in milliseconds between attempts to connect to the node debugger once its port is open.

Type: `number`
Default: `100`

### `cdpBridgeRetryCount`:

Number of times to retry connecting to the node debugger once its port is open.

Type: `number`
Default: `3`

**Multiremote:** the three `cdpBridge*` options apply to every instance from the service level. A value in an instance's `wdio:electronServiceOptions` is ignored.

### `apparmorAutoInstall`:

Control automatic installation of AppArmor profiles on Linux if needed. This helps resolve Electron startup issues on Ubuntu 24.04+ and other AppArmor-enabled Linux distributions where unprivileged user namespace restrictions prevent Electron from starting.

- `false` (default): Never install; warn and continue without AppArmor profile
- `true`: Install only if running as root (no sudo)
- `'sudo'`: Install if root or via non-interactive sudo (`sudo -n`) if available

Type: `boolean | 'sudo'`

Default: `false`

**Note:** This feature requires appropriate system permissions. When enabled, the service will attempt to create and load a custom AppArmor profile for your Electron binary if the system has AppArmor restrictions that would prevent Electron from starting.

### `captureMainProcessLogs`:

Enable capture of Electron main process console logs. When enabled, console output from `console.log()`, `console.warn()`, `console.error()`, etc. in the main process will be forwarded to WDIO logs with the `[Electron:MainProcess]` prefix.

Uses Chrome DevTools Protocol (CDP) `Runtime.consoleAPICalled` events to capture logs in real-time. Requires the `EnableNodeCliInspectArguments` Electron fuse to be enabled.

Type: `boolean`
Default: `false`

Example:

```ts
export const config = {
  services: [
    [
      'electron',
      {
        captureMainProcessLogs: true,
        mainProcessLogLevel: 'info',
      },
    ],
  ],
};
```

### `captureRendererLogs`:

Enable capture of Electron renderer process console logs. When enabled, console output from `console.log()`, `console.warn()`, `console.error()`, etc. in renderer processes (browser windows) will be forwarded to WDIO logs with the `[Electron:Renderer]` prefix.

Uses Puppeteer CDP sessions to capture logs from all renderer targets. Unlike main process logs, renderer logs work independently and do NOT require the `EnableNodeCliInspectArguments` fuse or main process CDP bridge.

Type: `boolean`
Default: `false`

Example:

```ts
export const config = {
  services: [
    [
      'electron',
      {
        captureRendererLogs: true,
        rendererLogLevel: 'info',
      },
    ],
  ],
};
```

### `mainProcessLogLevel`:

Minimum log level for main process logs. Only logs at or above this level will be captured and forwarded.

Log level priority (from lowest to highest): `trace` < `debug` < `info` < `warn` < `error`

Type: `'trace' | 'debug' | 'info' | 'warn' | 'error'`
Default: `'info'`

Example:

```ts
export const config = {
  services: [
    [
      'electron',
      {
        captureMainProcessLogs: true,
        mainProcessLogLevel: 'warn', // Only capture warn and error logs
      },
    ],
  ],
};
```

### `rendererLogLevel`:

Minimum log level for renderer process logs. Only logs at or above this level will be captured and forwarded.

Log level priority (from lowest to highest): `trace` < `debug` < `info` < `warn` < `error`

Type: `'trace' | 'debug' | 'info' | 'warn' | 'error'`
Default: `'info'`

Example:

```ts
export const config = {
  services: [
    [
      'electron',
      {
        captureRendererLogs: true,
        rendererLogLevel: 'debug', // Capture debug, info, warn, and error logs
      },
    ],
  ],
};
```

### `logDir`:

Directory path for log file output in standalone mode. When using `startWdioSession()` without the WDIO test runner, logs will be written to timestamped files in this directory instead of being forwarded to the WDIO logger.

In test runner mode (normal WDIO usage), this option is ignored and logs are forwarded to the WDIO logger under your configured `outputDir`.

Type: `string`
Default: `undefined` (no file logging)

Example:

```ts
import { startWdioSession } from '@wdio/electron-service';

const browser = await startWdioSession({
  browserName: 'electron',
  'wdio:electronServiceOptions': {
    appBinaryPath: '/path/to/binary',
    captureMainProcessLogs: true,
    captureRendererLogs: true,
    logDir: './logs', // Logs written to ./logs/wdio-{timestamp}.log
  },
});
```

## Log Capture

[Log Forwarding](./log-forwarding.md) covers the log output, multiremote and what each kind of capture needs.

## Automatic detection of App binary

The service will automatically determine the path to the Electron binary of your app based on the configuration of supported build tools.

If you want to manually set this value, you can specify the [`appBinaryPath`](#appbinarypath) option.

### Which build is used

If your output directory holds builds for more than one architecture, the service launches the first one it finds. It tries the machine's own architecture, then the ones it can run under emulation or in 32-bit mode, then the rest:

| Machine running the tests | Order                       |
| ------------------------- | --------------------------- |
| Windows x64               | `x64`, `ia32`, `arm64`      |
| Windows ARM64             | `arm64`, `x64`, `ia32`      |
| Linux x64                 | `x64`, `arm64`, `armv7l`    |
| Linux ARM64               | `arm64`, `x64`, `armv7l`    |
| Apple Silicon Mac         | `arm64`, `universal`, `x64` |
| Intel Mac                 | `x64`, `universal`, `arm64` |

For example, on a Windows ARM64 machine with both `win-unpacked` and `win-arm64-unpacked`, the service uses `win-arm64-unpacked`.

If the machine can't run any of the builds, the service still launches the first one it finds, and logs a warning.

- **Node.js architecture:** the machine's architecture comes from the Node.js running the tests. An x64 Node.js under Rosetta or Windows emulation gets the x64 build, so use a native Node.js to test the native one. An emulated Node.js can also log the warning for a build the machine runs natively.
- **Electron Builder's `defaultArch`:** only the platform's `defaultArch`, `x64` unless you set it, gets a folder name without the architecture. With `win.defaultArch: 'arm64'`, the ARM64 build goes in `win-unpacked` and the x64 one in `win-x64-unpacked`, and the service follows the same rule.

To use a different build, set [`appBinaryPath`](#appbinarypath).

### Build tool compatibility

CI tests the service against electron-builder 26 and Electron Forge 7. Other 26.x and 7.x versions should work, as their output folders haven't changed. If the service can't find your build, open an issue with your build tool's config.

### Supported config locations:

##### Electron Builder

- `package.json` (config values are read from `build`)
- `electron-builder.{json,json5,yaml,yml,toml,js,ts,mjs,cjs,mts,cts}`
- `electron-builder.config.{json,json5,yaml,yml,toml,js,ts,mjs,cjs,mts,cts}`
- Custom config file specified via [`electronBuilderConfig`](#electronbuilderconfig)

**Note:** The service supports the [`extends`](https://www.electron.build/configuration/configuration#extends) option in electron-builder configurations. It will recursively resolve and merge extended configurations to determine the final build settings.

##### Electron Forge

- `package.json` (config values are read from `config.forge`)
- `forge.config.js`
- `custom.config.js` (e.g. when `"config": { "forge": "./custom-config.js" }` is specified in package.json)

---

## Chromedriver Configuration

The service needs Chromedriver. The Chromedriver version needs to be appropriate for the version of Electron that your app was built with, you can either let the service handle this (default) or manage it yourself.

### Service Managed

If you are not specifying a Chromedriver binary then the service will download and use the appropriate version for your app's Electron version. The Electron version of your app is determined by the version of `electron` or `electron-nightly` in your `package.json`, however you may want to override this behaviour - for instance, if the app you are testing is in a different repo from the tests. You can specify the Electron version manually by setting the `browserVersion` capability, as shown in the example configuration below:

This is **required**, not merely an override, when the project running the tests has no `electron` dependency of its own — otherwise the run fails with _"Could not determine the Electron version under test"_. Setting `appBinaryPath` alone is not enough. If the version is a fork or nightly that the service cannot map to a Chromium version, use [User Managed](#user-managed) instead. See [Troubleshooting](./troubleshooting.md#could-not-determine-the-electron-version-under-test).

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  services: ['electron'],
  capabilities: [
    {
      browserName: 'electron',
      browserVersion: '28.0.0',
    },
  ],
  // ...
};
```

### User Managed

In order to manage Chromedriver yourself you can install it directly or via some other means like [`electron-chromedriver`](https://github.com/electron/chromedriver), in this case you will need to tell WebdriverIO where your Chromedriver binary is through its custom [`wdio:chromedriverOptions`](https://webdriver.io/docs/capabilities#webdriverio-capabilities-to-manage-browser-driver-options) capability.

For example, in order to use WDIO with an Electron v19 app, you will have to download Chromedriver `102.0.5005.61` from https://chromedriver.chromium.org/downloads. You should then specify the binary path in the WDIO config as follows:

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  services: ['electron'],
  capabilities: [
    {
      browserName: 'electron',
      'wdio:chromedriverOptions': {
        binary: '/Users/wdio/Downloads/chromedriver', // path to Chromedriver you just downloaded
      },
    },
  ],
  // ...
};
```
