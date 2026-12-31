# Configuration Reference

Complete guide to configuring @wdio/dioxus-service in your WebdriverIO setup.

## Service Configuration

Add the Dioxus service to your `wdio.conf.ts`:

```typescript
export const config = {
  services: [
    [
      '@wdio/dioxus-service',
      {
        // Service options go here
        captureBackendLogs: true,
        captureFrontendLogs: true,
      },
    ],
  ],
  // ... rest of config
};
```

## Service Options

### `appBinaryPath` (string, optional)

Path to the compiled Dioxus application binary.

**Example:**

```typescript
appBinaryPath: './target/dx/my_app/debug/linux/app/my_app',    // debug build (driver and bridge active)
appBinaryPath: './target/dx/my_app/release/linux/app/my_app',  // release build (driver and bridge inactive)
```

**Default:** none. A capability's `'dioxus:options'.application` takes precedence over it, and one of the two must be set.

**Note:** For testing, always use a debug build (`dx build --desktop` without `--release`) so the driver and bridge are compiled in. The examples on this page use the Linux path; [App Setup](./app-setup.md#step-3-build-in-debug-mode) lists the path on each platform.

---

### `appArgs` (string[], optional)

Command-line arguments to pass to the Dioxus application when launching. Each element is one argument, passed as is, with no shell parsing.

A capability's `'dioxus:options'.args` replaces this list, even when it's empty.

**Example:**

```typescript
appArgs: ['--debug', '--log-level', 'debug'];
appArgs: ['--window-size=1920,1080'];
```

**Default:** `[]`

---

### `embeddedPort` (number, optional)

Preferred port for the embedded WebDriver server.

- The service spawns your app on this port if it's free. Each further app it spawns (multiremote instances, or more than one capability) prefers the next port up.
- A port that's already in use is skipped for a free one, and the service connects to whichever port it chose.
- Set it in an instance's `wdio:dioxusServiceOptions` to give that instance its own preferred port.
- Can also be set via the `WDIO_EMBEDDED_PORT` environment variable.

**Example:**

```typescript
embeddedPort: 4445;
```

**Default:** `4444`

---

### `startTimeout` (number, optional)

Timeout in milliseconds for the Dioxus app to start and become ready.

**Example:**

```typescript
startTimeout: 60000; // 60 seconds
```

**Default:** `60000`

---

### `statusPollTimeout` (number, optional)

Timeout in milliseconds for each status request the service sends while it waits for the app to be ready. The requests repeat until one succeeds or `startTimeout` runs out. Raise it if the app is slow to answer, such as on a busy CI machine.

**Example:**

```typescript
statusPollTimeout: 10000;
```

**Default:** `5000`

---

### `windowLabel` (string, optional)

The window the session starts in. Set it here, or per capability in `wdio:dioxusServiceOptions` to override it. Windows are labelled in the order they open: `main`, then `window-1`, `window-2` and so on. The session waits up to 10 seconds for the window to open.

**Example:**

```typescript
windowLabel: 'window-1'; // Start in the second window the app opens
```

**Default:** the first window to open (`main`)

---

### `captureBackendLogs` (boolean, optional)

Capture what the app writes to stdout and stderr, such as its Rust logs, into the log file.

**Example:**

```typescript
captureBackendLogs: true;
```

**Default:** `false`

**Note:** See [Log Forwarding](./log-forwarding.md).

---

### `captureFrontendLogs` (boolean, optional)

Capture the webview's `console.*` calls, which the bridge forwards through the app's stdout.

**Example:**

```typescript
captureFrontendLogs: true;
```

**Default:** `false`

**Note:** See [Log Forwarding](./log-forwarding.md).

---

### `backendLogLevel` ('trace' | 'debug' | 'info' | 'warn' | 'error', optional)

Minimum log level to capture from the Rust backend. Logs below this level are ignored.

**Example:**

```typescript
backendLogLevel: 'debug'; // Capture debug and above
```

**Default:** `'info'`

**Note:** Only has effect if `captureBackendLogs: true`.

---

### `frontendLogLevel` ('trace' | 'debug' | 'info' | 'warn' | 'error', optional)

Minimum log level to capture from the frontend webview. Logs below this level are ignored.

**Example:**

```typescript
frontendLogLevel: 'debug';
```

**Default:** `'info'`

**Note:** Only has effect if `captureFrontendLogs: true`.

---

### `logDir` (string, optional)

Directory to write captured logs to in standalone mode, when `captureBackendLogs` or `captureFrontendLogs` is on. The test runner ignores it and writes to WebdriverIO's `outputDir`, or `logs/` in the working directory if that isn't set.

**Example:**

```typescript
logDir: './test-logs';
```

**Default:** `undefined`

---

### `env` (Record<string, string>, optional)

Additional environment variables to pass to the Dioxus application process.

**Example:**

```typescript
env: {
  RUST_LOG: 'debug',
  MY_APP_ENV: 'test',
}
```

**Default:** `{}`

---

### `mode` ('native' | 'browser', optional)

Controls how the service connects to your application.

- `'native'`, the default, launches your Dioxus app and connects to the WebDriver server inside it.
- `'browser'` opens `devServerUrl` in Chrome instead, and patches `invoke` so you can mock commands without the app.

**Example:**

```typescript
mode: 'browser';
```

**Default:** `'native'`

> All capabilities in a session must use the same mode. Mixing `'native'` and `'browser'` across capabilities throws a `SevereServiceError` at startup.

See [Browser Mode](./browser-mode.md) for setup, mocking, and limitations.

---

### `devServerUrl` (string, required in browser mode)

URL of the dev server to navigate to when `mode: 'browser'` is set. Validated with `new URL()` at startup.

**Example:**

```typescript
devServerUrl: 'http://localhost:8080';
```

**Default:** `undefined`

**Note:** Only used in browser mode. Set it per capability to open a different URL in each instance. With the service-level `devServer` option, every capability opens the managed dev server's URL instead. See [Browser Mode](./browser-mode.md).

---

### `clearMocks` (boolean, optional)

If `true`, all mock call history is cleared before each test, including calls made in its `beforeEach` hooks.

**Default:** `false`

---

### `resetMocks` (boolean, optional)

If `true`, all mocks are reset (implementation + history) before each test's `beforeEach` hooks. Mocks set up in those hooks keep their implementation, and their call history is cleared before the test.

**Default:** `false`

---

### `restoreMocks` (boolean, optional)

If `true`, all mocks are restored to their original implementations before each test's `beforeEach` hooks. Mocks created in those hooks stay in place, and their call history is cleared before the test.

**Default:** `false`

With `resetMocks` or `restoreMocks`, set up mocks in `beforeEach` or in the test. A mock set up in `before`, or in a root hook loaded through `mochaOpts.require`, is cleaned up before the first `beforeEach`.

To limit one of these to some commands, call `browser.dioxus.clearAllMocks(target)`, `resetAllMocks(target)` or `restoreAllMocks(target)` in a `beforeEach` hook instead. See [Targets](./api-reference.md#targets).

```typescript
beforeEach(async () => {
  await browser.dioxus.restoreAllMocks('read_*');
});
```

**Multiremote:** each instance applies the `clearMocks`, `resetMocks` and `restoreMocks` options from its own `wdio:dioxusServiceOptions` to its own mocks. An instance that doesn't set an option uses the service-level value.

---

## Capabilities Configuration

Configure Dioxus-specific capabilities in your `capabilities` array:

### Basic Configuration

```typescript
capabilities: [
  {
    browserName: 'dioxus',
    'dioxus:options': {
      application: './target/dx/my_app/debug/linux/app/my_app',
    },
  },
];
```

### Full Capability Configuration

```typescript
capabilities: [
  {
    browserName: 'dioxus',
    'dioxus:options': {
      application: './target/dx/my_app/debug/linux/app/my_app',
      args: ['--debug'],
    },
    'wdio:dioxusServiceOptions': {
      windowLabel: 'main',
      captureBackendLogs: true,
    },
  },
];
```

### `dioxus:options` Fields

| Field         | Type     | Required | Description                                               |
| ------------- | -------- | -------- | --------------------------------------------------------- |
| `application` | string   | Yes      | Path to the Dioxus app binary                             |
| `args`        | string[] | No       | Arguments passed to the app. Replaces `appArgs` when set. |

### Multiremote Configuration

```typescript
capabilities: {
  app1: {
    capabilities: {
      browserName: 'dioxus',
      'dioxus:options': {
        application: './target/dx/my_app/debug/linux/app/my_app'
      }
    }
  },
  app2: {
    capabilities: {
      browserName: 'dioxus',
      'dioxus:options': {
        application: './target/dx/my_app/debug/linux/app/my_app'
      }
    }
  }
}
```

## Complete Configuration Example

```typescript
// wdio.conf.ts
export const config = {
  runner: 'local',
  specs: ['./test/specs/**/*.spec.ts'],
  maxInstances: 1,

  services: [
    [
      '@wdio/dioxus-service',
      {
        embeddedPort: 4445,
        startTimeout: 60000,
        captureBackendLogs: true,
        captureFrontendLogs: true,
        backendLogLevel: 'debug',
        frontendLogLevel: 'debug',
        clearMocks: false,
        resetMocks: false,
        restoreMocks: false,
      },
    ],
  ],

  capabilities: [
    {
      browserName: 'dioxus',
      'dioxus:options': {
        application: './target/dx/my_app/debug/linux/app/my_app',
      },
    },
  ],

  logLevel: 'info',
  bail: 0,
  waitforTimeout: 10000,
  connectionRetryTimeout: 90000,
  connectionRetryCount: 3,

  framework: 'mocha',
  mochaOpts: {
    ui: 'bdd',
    timeout: 60000,
  },

  reporters: ['spec'],
};
```

## See Also

- [Quick Start](./quick-start.md) for getting started
- [App Setup](./app-setup.md) for setting up the Dioxus app
- [API Reference](./api-reference.md) for available functions
- [Log Forwarding](./log-forwarding.md) for logging configuration
