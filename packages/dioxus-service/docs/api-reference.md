# API Reference

Complete API reference for @wdio/dioxus-service.

## browser.dioxus API

The following methods are available on the `browser.dioxus` object when connected to a Dioxus app.

### `browser.dioxus.execute(script, ...args)`

Run JavaScript in the app's webview, with access to the app's Rust commands through `invoke`. A function script is serialised and runs in the app, not in the test process, so it can't read the test's variables or call WebdriverIO commands; pass values in as `args`. Requires the bridge, which `wdio_dioxus::install(config)` installs in your app. See [App Setup](./app-setup.md).

**Parameters:**

- `script` (Function | string) - JavaScript code to execute. A function, or a string holding a function's source, gets a `DioxusAPIs` object (`dx`) and then `args`. Any other string runs as an async function body, with `args` in `arguments`, and returns the value of a single expression
- `...args` (any[]) - Additional arguments passed to the script. A function or symbol throws, as neither can be sent to the app

**Returns:** `Promise<ReturnValue>`

**`DioxusAPIs` (`dx`) object:**

```typescript
interface DioxusAPIs {
  invoke<T = unknown>(command: string, args?: unknown): Promise<T>;
  // Present when the bridge's log forwarding is wired in
  log?: {
    trace?: (msg: string) => Promise<void>;
    debug?: (msg: string) => Promise<void>;
    info?: (msg: string) => Promise<void>;
    warn?: (msg: string) => Promise<void>;
    error?: (msg: string) => Promise<void>;
  };
}
```

**Example:**

```typescript
// Execute with destructured DioxusAPIs
const platform = await browser.dioxus.execute(({ invoke }) => {
  return invoke('get_platform_info');
});

// Execute with full DioxusAPIs object
const greeting = await browser.dioxus.execute(async (dx) => {
  return dx.invoke('greet', { name: 'World' });
});

// Execute with arguments
const greetingFor = await browser.dioxus.execute((dx, name) => dx.invoke('greet', { name }), 'World');

// Execute string of code
const href = await browser.dioxus.execute('window.location.href');
```

**Multiremote:** On the root, `execute` runs the script in every instance and resolves with their results, in instance order. If any instance fails, it waits for the others, then rejects with an error naming each instance that failed, e.g. `execute failed on app2: …`. To run it in one app, call it on that instance: `browser.getInstance('app1').dioxus.execute(...)`.

---

### `browser.dioxus.mock(command)`

Mock a specific Dioxus backend command. Returns a `DioxusMock` object for configuring the mock behavior. Calling it again for a command that's already mocked resets the existing mock and returns it, and puts it back in the page if a reload or navigation removed it.

**Parameters:**

- `command` (string) - Name of the Dioxus command to mock (must match what your app passes to `invoke()`)

**Returns:** `Promise<DioxusMock>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('read_file');
await mock.mockReturnValue('mocked file content');

// Now calling invoke('read_file', ...) returns 'mocked file content'
const content = await browser.dioxus.execute(({ invoke }) => invoke('read_file'));
expect(content).toBe('mocked file content');
```

**Multiremote:** Each instance has its own mocks. `browser.getInstance('app1').dioxus.mock('read_file')` and `browser.getInstance('app2').dioxus.mock('read_file')` return different mocks, each registered in its own app. `clearAllMocks()`, `resetAllMocks()`, `restoreAllMocks()` and `isMockFunction('read_file')` on an instance only see that instance's mocks. On the multiremote root, they cover every instance, but `mock()` throws: create a mock on each instance instead.

---

### `browser.dioxus.isMockFunction(commandOrFn)`

Check whether a command is mocked, or whether a value is a Dioxus mock.

**Parameters:**

- `commandOrFn` (string | unknown) - A command name, or a value to check

**Returns:** `boolean`

- With a command name, `true` while a mock for that command is registered. `mockRestore()` and `restoreAllMocks()` unregister commands. In multiremote, an instance checks its own mocks, and the root checks every instance's.
- With any other value, `true` if it's a Dioxus mock. This form is a TypeScript type guard: the type narrows to `DioxusMockInstance`.

**Example:**

```typescript
await browser.dioxus.mock('clipboard_read');
expect(browser.dioxus.isMockFunction('clipboard_read')).toBe(true);

await browser.dioxus.restoreAllMocks();
expect(browser.dioxus.isMockFunction('clipboard_read')).toBe(false);
```

As a type guard:

```typescript
function clearIfMock(value: unknown) {
  if (browser.dioxus.isMockFunction(value)) {
    return value.mockClear(); // value is a DioxusMockInstance here
  }
}
```

---

### `browser.dioxus.clearAllMocks(target?)`

Clear all mock call history and reset results, but keep the mock implementations in place. In multiremote, an instance clears only its own mocks, and the root clears every instance's.

**Parameters:**

- `target` (string, optional) - Clear only the mocks of this target. See [Targets](#targets).

**Returns:** `Promise<void>`

**Example:**

```typescript
// Clear all mocks
await browser.dioxus.clearAllMocks();

// Clear only the mocks of commands that start with read_
await browser.dioxus.clearAllMocks('read_*');
```

#### Targets

A target names a command, such as `'read_file'`. A target without a `*` matches only the command of that name: `'read'` doesn't cover `read_file`. A `*` matches any characters: `'read_*'` covers `read_file` and `read_dir`. Every other character matches literally.

To apply a target before each test, call the matching method in a hook instead of setting [`clearMocks`, `resetMocks` or `restoreMocks`](./configuration.md#clearmocks-boolean-optional):

```typescript
beforeEach(async () => {
  await browser.dioxus.restoreAllMocks('read_*');
});
```

---

### `browser.dioxus.resetAllMocks(target?)`

Reset all mocks to their initial state (clears implementations and call history). In multiremote, an instance resets only its own mocks, and the root resets every instance's.

**Parameters:**

- `target` (string, optional) - Reset only the mocks of this target. See [Targets](#targets).

**Returns:** `Promise<void>`

---

### `browser.dioxus.restoreAllMocks(target?)`

Remove all mocks and restore original command implementations. In multiremote, an instance restores only its own mocks, and the root restores every instance's.

**Parameters:**

- `target` (string, optional) - Restore only the mocks of this target. See [Targets](#targets).

**Returns:** `Promise<void>`

**Example:**

```typescript
await browser.dioxus.restoreAllMocks();
// Commands now call the real Dioxus backend again
```

---

### `browser.dioxus.switchWindow(label)`

Switch the session to the window labelled `label`. The embedded driver can't switch windows yet ([#722](https://github.com/webdriverio/desktop-mobile/issues/722)), so this throws for any window but the session's own.

**Parameters:**

- `label` (string) - The window label to switch to. Windows are labelled in the order they open: `'main'`, then `'window-1'`, `'window-2'` and so on

**Returns:** `Promise<void>`

**Example:**

```typescript
// The session's own window: resolves
await browser.dioxus.switchWindow('main');

// Another window: the embedded driver throws
await expect(browser.dioxus.switchWindow('window-1')).rejects.toThrow();
```

**Note:** The window label must exist in your Dioxus app. Use `browser.dioxus.listWindows()` to get available labels.

**Multiremote:** On the root, `switchWindow` runs on every instance. If any instance fails, for example because it has no window with that label or the embedded driver can't move it there, the others still run, and it rejects with an error naming each instance that failed.

---

### `browser.dioxus.listWindows()`

Get a list of all available Dioxus window labels in the application.

**Returns:** `Promise<string[]>`

**Example:**

```typescript
const windows = await browser.dioxus.listWindows();
console.log(windows); // ['main', 'window-1']
```

**Multiremote:** On the root, `listWindows` resolves with one list per instance, in instance order, e.g. `[['main'], ['main', 'window-1']]`. If any instance fails, it rejects with an error naming each instance that failed.

---

### `browser.dioxus.triggerDeeplink(url)`

Open a deeplink through the OS, so it reaches the app through the protocol handler it registered, as in production: `open` on macOS, `gio open` on Linux and `rundll32 url.dll,FileProtocolHandler` on Windows. The URL must use a custom scheme; `http`, `https` and `file` URLs are rejected.

**Parameters:**

- `url` (string) - The deeplink URL, e.g. `'myapp://open?file=test.txt'`

**Returns:** `Promise<void>`

**Example:**

```typescript
await browser.dioxus.triggerDeeplink('myapp://open?file=test.txt');

await browser.waitUntil(async () => {
  const openedFile = await browser.dioxus.execute(() => {
    return globalThis.lastOpenedFile;
  });
  return openedFile === 'test.txt';
});
```

See [Deeplink Testing](./deeplink-testing.md) for the full usage guide.

**Multiremote:** Throws, on every instance and on the root, in a session where two instances run the same app. See [Multiremote](./deeplink-testing.md#multiremote).

---

## DioxusMock Interface

When you call `browser.dioxus.mock(command)`, you receive a `DioxusMock` object with these methods:

### `mockImplementation(fn)`

Set a custom implementation function for the mock. The function is serialised and runs in the app, so it can't read the test's variables.

**Returns:** `Promise<DioxusMock>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('calculate');
await mock.mockImplementation(async (args) => args.x + args.y);

const result = await browser.dioxus.execute(({ invoke }) => invoke('calculate', { x: 5, y: 3 }));
// result === 8
```

---

### `mockImplementationOnce(fn)`

Set a custom implementation for the next call only.

**Returns:** `Promise<DioxusMock>`

---

### `mockReturnValue(value)`

Set the mock to always return a specific value.

**Returns:** `Promise<DioxusMock>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('get_user');
await mock.mockReturnValue({ id: 1, name: 'John' });
```

---

### `mockReturnValueOnce(value)`

Set the mock to return a specific value for the next call only.

**Returns:** `Promise<DioxusMock>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('counter');
await mock.mockReturnValueOnce(1);
await mock.mockReturnValueOnce(2);
await mock.mockReturnValue(3); // default for subsequent calls
```

---

### `mockResolvedValue(value)`

Set the mock to return a promise that resolves to the given value.

**Returns:** `Promise<DioxusMock>`

---

### `mockResolvedValueOnce(value)`

Set the mock to resolve to a value for the next call only.

**Returns:** `Promise<DioxusMock>`

---

### `mockRejectedValue(error)`

Set the mock to return a promise that rejects with an error.

**Returns:** `Promise<DioxusMock>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('risky_operation');
await mock.mockRejectedValue(new Error('Operation failed'));
```

---

### `mockRejectedValueOnce(error)`

Set the mock to reject for the next call only.

**Returns:** `Promise<DioxusMock>`

---

### `mockClear()`

Clear the call history of this mock without resetting its implementation.

**Returns:** `Promise<DioxusMock>`

---

### `mockReset()`

Reset the mock to its initial state (clears both implementation and call history).

**Returns:** `Promise<DioxusMock>`

---

### `mockRestore()`

Remove this mock and restore the original command implementation.

**Returns:** `Promise<DioxusMock>`

---

### `mockReturnThis()`

Set the mock to return `this` when called.

**Returns:** `Promise<DioxusMock>`

---

### `mockName(name)` / `getMockName()`

Set or get a display name for the mock (useful for debugging).

---

### `getMockImplementation()`

Get the current implementation function of the mock.

---

### `update()`

Sync mock call data from the inner mock (app context) to the outer mock (test process).

**Returns:** `Promise<DioxusMock>`

---

### `withImplementation(implFn, callbackFn)`

Temporarily use a different implementation while a callback runs, and return the callback's result. The callback runs in the app's webview like an `execute()` script, and receives the same `dx`. Both `implFn` and the callback are serialised and run in the app, so neither can read the test's variables or call WebdriverIO commands. The implementation is restored when the callback returns, or when its promise settles. Mocks are per window, so this rejects if the command isn't mocked in the current window.

> **Note:** The callback has to settle within the script timeout, 30 seconds unless you change it with `browser.setTimeout({ script })`. With the embedded driver, one that never settles blocks every later command until the app restarts ([#913](https://github.com/webdriverio/desktop-mobile/issues/913)). Don't wait in it for something the test does next, such as a click. To give a UI action a temporary result, call `mockReturnValueOnce()` before the action instead.

**Returns:** `Promise<ReturnValue>`

**Example:**

```typescript
const mock = await browser.dioxus.mock('my_command');
await mock.mockReturnValue('default');

const result = await mock.withImplementation(
  () => 'temporary',
  ({ invoke }) => invoke('my_command'),
);
console.log(result); // 'temporary'

const after = await browser.dioxus.execute(({ invoke }) => invoke('my_command'));
console.log(after); // 'default'
```

---

### Mock Properties

- `mock.mock.calls` - Array of call arguments
- `mock.mock.results` - Array of call results
- `__isDioxusMock` - Marks Dioxus mocks; check with `isMockFunction()` instead

---

## Package Exports

### `startWdioSession(capabilities, globalOptions?)`

Initialize the Dioxus service in standalone mode. Use this when you want to manage the session manually outside of WebdriverIO's lifecycle.

**Parameters:**

- `capabilities` (`DioxusCapabilities`) - The session's capabilities, typically built with [`createDioxusCapabilities()`](#createdioxuscapabilitiesoptions)
- `globalOptions?` (`DioxusServiceGlobalOptions & StandaloneSessionOptions`) - The service-level options, such as `devServer` and `dioxusDriverPort`, as you'd pass them to the service in a WebdriverIO config, and `connectionRetryTimeout`, the timeout in milliseconds for each WebDriver request. The `'wdio:dioxusServiceOptions'` in the capabilities take precedence over them, as in a WebdriverIO config.

`clearMocks`, `resetMocks` and `restoreMocks` have no effect in a standalone session, which runs no tests; `startWdioSession()` logs a warning when one is set. Call `browser.dioxus.clearAllMocks()`, `resetAllMocks()` or `restoreAllMocks()` yourself instead.

**Returns:** `Promise<Browser>`

**Example:**

```typescript
import { cleanupWdioSession, startWdioSession } from '@wdio/dioxus-service';

const browser = await startWdioSession({
  browserName: 'dioxus',
  'dioxus:options': {
    application: './target/debug/my_app',
  },
});

// Use browser...
await cleanupWdioSession(browser);
```

See [Standalone Session](./usage-examples.md#standalone-session) for installing and using it.

### `cleanupWdioSession(browser)`

End a standalone session. Use it instead of `browser.deleteSession()`: it runs the service's `after` and `afterSession` hooks, deletes the session, then runs the launcher's `onComplete` to shut down what it started.

**Returns:** `Promise<void>`

### `createDioxusCapabilities(options)`

Build a capability for `startWdioSession()` or a WebdriverIO config.

**Parameters:**

- `options` - The service options for this capability. `appBinaryPath` is required unless `mode` is `'browser'`. Set `mode` and `appBinaryPath` here, even if you pass other options to `startWdioSession()`. Leave out `dioxusDriverPath`, `dioxusDriverPort`, `autoInstallDioxusDriver` and `autoDownloadEdgeDriver`, which only apply globally.

**Returns:** `DioxusCapabilities`

```typescript
const browser = await startWdioSession(
  createDioxusCapabilities({ appBinaryPath: './target/debug/my_app', appArgs: ['--test'] }),
);
```

---

## Exported Types

The package exports the `DioxusCapabilities`, `DioxusServiceOptions`, `DioxusServiceGlobalOptions` and `DioxusDriverProvider` types. [Configuration](./configuration.md) describes every option.

---

## Notes

- Every `browser.dioxus.*` method except `triggerDeeplink` needs the bridge, which `wdio_dioxus::install(config)` installs in the app. See [App Setup](./app-setup.md).
- `triggerDeeplink` needs the app to register its custom URL scheme. See [Deeplink Testing](./deeplink-testing.md).
- The Dioxus service has no `emitEvent` yet.
