# API Reference

This document provides a complete reference for all `browser.electron.*` methods and exported utility functions provided by the service.

## Table of Contents

- [Utility Functions](#utility-functions)
  - [`createElectronCapabilities()`](#createelectroncapabilities)
  - [`getElectronBinaryPath()`](#getelectronbinarypath)
  - [`startWdioSession()`](#startwdiosession)
  - [`cleanupWdioSession()`](#cleanupwdiosession)
- [Execution Methods](#execution-methods)
  - [`execute()`](#execute)
  - [`triggerDeeplink()`](#triggerdeeplink)
  - [`emitEvent()`](#emitevent)
- [Mocking Methods](#mocking-methods)
  - [`mock()`](#mock)
  - [`mockAll()`](#mockall)
  - [`clearAllMocks()`](#clearallmocks)
  - [`resetAllMocks()`](#resetallmocks)
  - [`restoreAllMocks()`](#restoreallmocks)
  - [`isMockFunction()`](#ismockfunction)
- [Mock Object Methods](#mock-object-methods)
  - [`mockImplementation()`](#mockimplementation)
  - [`mockImplementationOnce()`](#mockimplementationonce)
  - [`mockReturnValue()`](#mockreturnvalue)
  - [`mockReturnValueOnce()`](#mockreturnvalueonce)
  - [`mockResolvedValue()`](#mockresolvedvalue)
  - [`mockResolvedValueOnce()`](#mockresolvedvalueonce)
  - [`mockRejectedValue()`](#mockrejectedvalue)
  - [`mockRejectedValueOnce()`](#mockrejectedvalueonce)
  - [`mockClear()`](#mockclear)
  - [`mockReset()`](#mockreset)
  - [`mockRestore()`](#mockrestore)
  - [`withImplementation()`](#withimplementation)
  - [`getMockImplementation()`](#getmockimplementation)
  - [`getMockName()`](#getmockname)
  - [`mockName()`](#mockname)
  - [`mockReturnThis()`](#mockreturnthis)
- [Mock Object Properties](#mock-object-properties)
  - [`mock.calls`](#mockcalls)
  - [`mock.lastCall`](#mocklastcall)
  - [`mock.results`](#mockresults)
  - [`mock.invocationCallOrder`](#mockinvocationcallorder)
- [Electron Class Mock](#electron-class-mock)
  - [`__constructor`](#__constructor)
  - [`[methodName]`](#methodname)
  - [`getMockName()`](#getmockname-1)
  - [`mockRestore()`](#mockrestore-1)

---

## Utility Functions

These functions are exported directly from the package and can be used independently of the WDIO test runner.

### `createElectronCapabilities()`

Creates an Electron capabilities object for use with `startWdioSession()` or in WDIO configuration. Builds the correct capability structure including `goog:chromeOptions` and `wdio:electronServiceOptions`.

**Signature:**

```ts
import { createElectronCapabilities } from '@wdio/electron-service';

createElectronCapabilities(options: ElectronServiceOptions): ElectronCapabilities
```

**Parameters:**

| Parameter | Type                     | Description                                                                |
| --------- | ------------------------ | -------------------------------------------------------------------------- |
| `options` | `ElectronServiceOptions` | Service options. Must include at least `appBinaryPath` or `appEntryPoint`. |

Common fields:

| Field                    | Type       | Description                                              |
| ------------------------ | ---------- | -------------------------------------------------------- |
| `appBinaryPath`          | `string`   | Path to the compiled Electron app binary                 |
| `appEntryPoint`          | `string`   | Path to the unpackaged app entry point (e.g., `main.js`) |
| `appArgs`                | `string[]` | Command-line arguments passed to the app                 |
| `captureMainProcessLogs` | `boolean`  | Enable main process log capture                          |
| `captureRendererLogs`    | `boolean`  | Enable renderer process log capture                      |
| `logDir`                 | `string`   | Directory for standalone mode logs                       |

See [Configuration](./configuration.md) for the full list of `ElectronServiceOptions` fields.

**Returns:**

`ElectronCapabilities` - A single capabilities object

**Throws:**

| Error   | Condition                                                  |
| ------- | ---------------------------------------------------------- |
| `Error` | If neither `appBinaryPath` nor `appEntryPoint` is provided |

**Example:**

```ts
import { startWdioSession, createElectronCapabilities } from '@wdio/electron-service';

const caps = createElectronCapabilities({
  appBinaryPath: './dist/mac/MyApp.app/Contents/MacOS/MyApp',
  appArgs: ['--disable-gpu', '--headless'],
  captureMainProcessLogs: true,
  logDir: './test-logs',
});

const browser = await startWdioSession(caps);
```

**See Also:**

- [Standalone Mode](./standalone-mode.md)
- [Configuration](./configuration.md)

---

### `getElectronBinaryPath()`

Resolves the path to the Electron binary for a given app directory. Uses the same detection logic as the service (reading `package.json`, checking Electron Forge/Builder configs) without starting a session.

**Signature:**

```ts
import { getElectronBinaryPath } from '@wdio/electron-service';

getElectronBinaryPath(appDir: string): Promise<string>
```

**Parameters:**

| Parameter | Type     | Description                                                        |
| --------- | -------- | ------------------------------------------------------------------ |
| `appDir`  | `string` | Path to the Electron app directory (must contain a `package.json`) |

**Returns:**

`Promise<string>` - The resolved path to the Electron binary

**Throws:**

| Error   | Condition                                 |
| ------- | ----------------------------------------- |
| `Error` | If no `package.json` is found in `appDir` |
| `Error` | If the binary path cannot be resolved     |

**Example:**

```ts
import { getElectronBinaryPath } from '@wdio/electron-service';

const binaryPath = await getElectronBinaryPath('/path/to/my-electron-app');
console.log(binaryPath);
// e.g. '/path/to/my-electron-app/dist/mac-arm64/MyApp.app/Contents/MacOS/MyApp'
```

**See Also:**

- [Configuration - Automatic detection of App binary](./configuration.md#automatic-detection-of-app-binary)

---

### `startWdioSession()`

Starts a WebdriverIO session in standalone mode (without the WDIO test runner). Performs the same launcher setup the runner does — binary detection, capability mutation, log writer initialization — and returns a browser instance.

**Signature:**

```ts
import { startWdioSession } from '@wdio/electron-service';

startWdioSession(
  capabilities: ElectronCapabilities,
  globalOptions?: ElectronServiceGlobalOptions & StandaloneSessionOptions,
): Promise<WebdriverIO.Browser>
```

**Parameters:**

| Parameter       | Type                                                      | Description                                                                                                                                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `capabilities`  | `ElectronCapabilities`                                    | The session's capabilities, typically built with [`createElectronCapabilities()`](#createelectroncapabilities).                                                                                                                                                                                                                       |
| `globalOptions` | `ElectronServiceGlobalOptions & StandaloneSessionOptions` | Optional. The service-level options, such as `rootDir` and `devServer`, as you'd pass them to the service in a WebdriverIO config, and `connectionRetryTimeout`, the timeout in milliseconds for each WebDriver request. The `wdio:electronServiceOptions` in the capabilities take precedence over them, as in a WebdriverIO config. |

`clearMocks`, `resetMocks` and `restoreMocks` have no effect in a standalone session, which runs no tests; `startWdioSession()` logs a warning when one is set. Call `browser.electron.clearAllMocks()`, `resetAllMocks()` or `restoreAllMocks()` yourself instead.

**Returns:**

`Promise<WebdriverIO.Browser>` - The browser instance, with `browser.electron.*` available.

**Example:**

```ts
import { startWdioSession, cleanupWdioSession, createElectronCapabilities } from '@wdio/electron-service';

const caps = createElectronCapabilities({
  appBinaryPath: '/path/to/MyApp',
  captureMainProcessLogs: true,
  logDir: './logs',
});

const browser = await startWdioSession(caps);

try {
  const name = await browser.electron.execute((electron) => electron.app.getName());
  console.log(name);
} finally {
  await cleanupWdioSession(browser);
}
```

**See Also:**

- [Standalone Mode](./standalone-mode.md)
- [`cleanupWdioSession()`](#cleanupwdiosession)

---

### `cleanupWdioSession()`

Ends a standalone session started with [`startWdioSession()`](#startwdiosession). It runs the service's `after` and `afterSession` hooks, deletes the session, then runs the launcher's `onComplete` to stop the app and Chromedriver. `browser.deleteSession()` alone skips that cleanup.

**Signature:**

```ts
import { cleanupWdioSession } from '@wdio/electron-service';

cleanupWdioSession(browser: WebdriverIO.Browser): Promise<void>
```

**Parameters:**

| Parameter | Type                  | Description                                              |
| --------- | --------------------- | -------------------------------------------------------- |
| `browser` | `WebdriverIO.Browser` | The browser instance returned from `startWdioSession()`. |

**Returns:**

`Promise<void>`

**See Also:**

- [Standalone Mode](./standalone-mode.md)
- [`startWdioSession()`](#startwdiosession)

---

## Execution Methods

### `execute()`

Executes arbitrary JavaScript code in the Electron main process context.

**Signature:**

```ts
browser.electron.execute<T>(
  script: (electron, ...args) => T | Promise<T>,
  ...args: any[]
): Promise<T>
```

**Parameters:**

| Parameter | Type                                     | Description                                                                     |
| --------- | ---------------------------------------- | ------------------------------------------------------------------------------- |
| `script`  | `(electron, ...args) => T \| Promise<T>` | Function to execute in main process. First arg is always the `electron` module. |
| `...args` | `any[]`                                  | Additional arguments passed to the script function                              |

**Returns:**

`Promise<T>` - Resolves with the return value of the script

**Multiremote:** On the root, `execute` runs the script in every instance and resolves with their results, in instance order. If any instance fails, it waits for the others, then rejects with an error naming each instance that failed, e.g. `execute failed on app2: …`. To run it in one app, call it on that instance: `browser.getInstance('app1').electron.execute(...)`.

**Example:**

```ts
// Simple execution
const appName = await browser.electron.execute((electron) => {
  return electron.app.getName();
});

// With parameters
const result = await browser.electron.execute(
  (electron, param1, param2) => {
    return param1 + param2;
  },
  5,
  10,
);

// With async code
const fileIcon = await browser.electron.execute(async (electron) => {
  return await electron.app.getFileIcon('/path/to/file');
});
```

**Browser Mode:** Not available. `browser.electron.execute()` requires a live main process and CDP bridge. In browser mode, use `browser.execute()` to run code in the renderer or `browser.electron.mock()` to intercept IPC channels.

**See Also:**

- [Electron APIs Guide](./electron-apis.md)

---

### `triggerDeeplink()`

Triggers a deeplink to the Electron application for testing protocol handlers.

On Windows and Linux, this automatically appends the test instance's `userData` directory to ensure the deeplink reaches the correct instance. On macOS, it works transparently without modification.

**Multiremote:** Each instance uses its own `appBinaryPath` and user data directory. On the multiremote root, it triggers the deeplink for every instance in turn. On macOS, it throws when two instances run the same app, which in script mode they always do. See [Deeplink Testing](./deeplink-testing.md#multiremote).

**Signature:**

```ts
browser.electron.triggerDeeplink(url: string): Promise<void>
```

**Parameters:**

| Parameter | Type     | Description                                                                                                               |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `url`     | `string` | The deeplink URL to trigger (e.g., `'myapp://open?path=/test'`). Must use a custom protocol scheme (not http/https/file). |

**Returns:**

`Promise<void>` - Resolves when the deeplink has been triggered.

**Throws:**

| Error   | Condition                                                 |
| ------- | --------------------------------------------------------- |
| `Error` | If `appBinaryPath` is not configured (Windows/Linux only) |
| `Error` | If the URL is invalid or malformed                        |
| `Error` | If the URL uses http/https/file protocols                 |
| `Error` | If the platform is unsupported                            |
| `Error` | If the command to trigger the deeplink fails              |

**Example:**

```ts
// Basic usage
await browser.electron.triggerDeeplink('myapp://open?file=test.txt');

// With complex parameters
await browser.electron.triggerDeeplink('myapp://action?id=123&type=user&tags[]=a&tags[]=b');

// In a test with verification
it('should handle deeplinks', async () => {
  await browser.electron.triggerDeeplink('myapp://navigate?to=/settings');

  await browser.waitUntil(
    async () => {
      const currentPath = await browser.electron.execute(() => {
        return globalThis.currentPath;
      });
      return currentPath === '/settings';
    },
    {
      timeout: 5000,
      timeoutMsg: 'App did not process the deeplink',
    },
  );
});
```

**Platform-Specific Behavior:**

- **Windows**: Cannot use `appEntryPoint` (must use packaged binary). Automatically appends `userData` parameter to URL.
- **macOS**: Works with both packaged binaries and script-based apps. No URL modification.
- **Linux**: Cannot use `appEntryPoint` (must use packaged binary). Automatically appends `userData` parameter to URL.

**Browser Mode:** Not available. There is no Electron process to receive the deeplink in browser mode.

**See Also:**

- [Deeplink Testing Guide](./deeplink-testing.md)

---

### `emitEvent()`

Sends an IPC event to the renderer, as `webContents.send()` in the main process would, so you can test the app's `ipcRenderer.on()` listeners.

It sends the event to the focused window, or to the first window if none is focused, and resolves once the renderer's listeners have run.

**Multiremote:** On the root, it sends the event to every instance. If any instance fails, it waits for the others, then rejects with an error naming each instance that failed, e.g. `emitEvent('did-update-info') failed on app2: …`.

**Signature:**

```ts
browser.electron.emitEvent(channel: string, ...args: unknown[]): Promise<void>
```

**Parameters:**

| Parameter | Type        | Description                                                                  |
| --------- | ----------- | ---------------------------------------------------------------------------- |
| `channel` | `string`    | The IPC channel the renderer listens on                                      |
| `...args` | `unknown[]` | Arguments passed to the listeners after the event. Must be JSON-serializable |

**Returns:**

`Promise<void>` - Resolves once the renderer's listeners have run.

**Throws:**

| Error   | Condition                           |
| ------- | ----------------------------------- |
| `Error` | If the app has no window to send to |

**Example:**

```ts
// Frontend
window.electron.ipcRenderer.on('did-update-info', (_event, info) => {
  document.querySelector('#status')!.textContent = info.status;
});

// Test
await browser.electron.emitEvent('did-update-info', { status: 'ready' });
await expect($('#status')).toHaveText('ready');
```

**Browser Mode:** Available on an instance, where it calls the listeners registered through the service's `ipcRenderer` shim. On the multiremote root it throws; call it on an instance instead. See [Browser Mode](./browser-mode.md#emitting-from-tests).

---

## Mocking Methods

### `mock()`

Mocks an Electron API function when provided with an API name and function name. Returns a [mock object](#mock-object-methods).

When called with only an API name (no function name), mocks an entire Electron class (e.g., `'Tray'`, `'BrowserWindow'`). Returns an [Electron class mock object](#electron-class-mock).

If the function or class is already mocked, `mock()` resets the existing mock and returns it. A name that isn't a class in the app's `electron` module gives a class mock with no methods.

**Signature:**

```ts
// Mock a specific function
browser.electron.mock(apiName: string, funcName: string): Promise<ElectronMock>

// Mock an entire class
browser.electron.mock(className: string): Promise<ElectronClassMock>
```

**Parameters:**

| Parameter  | Type     | Description                                                                                                               |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `apiName`  | `string` | The Electron API module name (e.g., `'dialog'`, `'app'`, `'clipboard'`) or class name (e.g., `'Tray'`, `'BrowserWindow'`) |
| `funcName` | `string` | **Optional.** The function name to mock (e.g., `'showOpenDialog'`, `'getName'`). If omitted, mocks the entire class.      |

**Returns:**

`Promise<ElectronMock>` - An Electron mock object (function mock or class mock) with methods for controlling and inspecting the mock

**Example:**

```ts
const mockedShowOpenDialog = await browser.electron.mock('dialog', 'showOpenDialog');
await browser.electron.execute(
  async (electron) =>
    await electron.dialog.showOpenDialog({
      properties: ['openFile', 'openDirectory'],
    }),
);

expect(mockedShowOpenDialog).toHaveBeenCalledTimes(1);
expect(mockedShowOpenDialog).toHaveBeenCalledWith({
  properties: ['openFile', 'openDirectory'],
});

// Class mocking
const mockTray = await browser.electron.mock('Tray');
await mockTray.setTitle.mockReturnValue(undefined);

await browser.electron.execute((electron) => {
  const tray = new electron.Tray('/path/to/icon.png');
  tray.setTitle('My App');
});
expect(mockTray.__constructor).toHaveBeenCalledWith('/path/to/icon.png');
expect(mockTray.setTitle).toHaveBeenCalledWith('My App');
```

**Browser Mode:** The signature changes in browser mode. Pass a single IPC channel name — the string your renderer sends via `ipcRenderer.invoke(channel)`. The two-argument form `mock(apiName, funcName)` throws in browser mode.

```ts
// Browser mode — mock by IPC channel name
const mockGetUser = await browser.electron.mock('get-user-data');
await mockGetUser.mockResolvedValue({ id: 1, name: 'Alice' });

// Trigger the IPC call in your app, then assert
await mockGetUser.update();
expect(mockGetUser).toHaveBeenCalledTimes(1);
```

See the [Browser Mode Guide](./browser-mode.md) for a full usage walkthrough.

**Multiremote:** Each instance has its own mocks. `browser.getInstance('app1').electron.mock('app', 'getName')` and `browser.getInstance('app2').electron.mock('app', 'getName')` return different mocks, each created in its own app. `mockAll()` and class mocks work the same way. `clearAllMocks()`, `resetAllMocks()`, `restoreAllMocks()` and `isMockFunction('app.getName')` on an instance only see that instance's mocks. On the multiremote root, they cover every instance, but `mock()` and `mockAll()` throw: create mocks on each instance instead.

**See Also:**

- [Electron APIs Guide](./electron-apis.md#mocking-electron-apis)
- [Browser Mode Guide](./browser-mode.md)

---

### `mockAll()`

Mocks all functions on an Electron API module simultaneously. Returns an object containing all mocks.

**Signature:**

```ts
browser.electron.mockAll(apiName: string): Promise<Record<string, ElectronMock>>
```

**Parameters:**

| Parameter | Type     | Description                                              |
| --------- | -------- | -------------------------------------------------------- |
| `apiName` | `string` | The Electron API module name (e.g., `'dialog'`, `'app'`) |

**Returns:**

`Promise<Record<string, ElectronMock>>` - Object with function names as keys and mock objects as values

**Example:**

```ts
const { showOpenDialog, showMessageBox } = await browser.electron.mockAll('dialog');
await showOpenDialog.mockReturnValue('I opened a dialog!');
await showMessageBox.mockReturnValue('I opened a message box!');
```

**Browser Mode:** Not available. Use `browser.electron.mock(channel)` to mock individual IPC channels instead.

**See Also:**

- [Electron APIs Guide](./electron-apis.md#mocking-electron-apis)

---

### `clearAllMocks()`

Calls [`mockClear()`](#mockclear) on all active mocks, or only on those of `target`. In multiremote, an instance clears only its own mocks, and the root clears every instance's.

**Signature:**

```ts
browser.electron.clearAllMocks(target?: string): Promise<void>
```

**Parameters:**

| Parameter | Type     | Description                                                                              |
| --------- | -------- | ---------------------------------------------------------------------------------------- |
| `target`  | `string` | Optional. Only clears the mocks of this API, method or channel. See [Targets](#targets). |

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockSetName = await browser.electron.mock('app', 'setName');
const mockWriteText = await browser.electron.mock('clipboard', 'writeText');

await browser.electron.execute((electron) => electron.app.setName('new app name'));
await browser.electron.execute((electron) => electron.clipboard.writeText('text to be written'));

// Clear only the app mocks
await browser.electron.clearAllMocks('app');
expect(mockSetName.mock.calls).toStrictEqual([]);
expect(mockWriteText.mock.calls).toStrictEqual([['text to be written']]);

// Clear every mock
await browser.electron.clearAllMocks();
expect(mockWriteText.mock.calls).toStrictEqual([]);
```

#### Targets

A target names an Electron API, such as `'dialog'`, which covers all its methods, or a single method, such as `'app.getName'`. In browser mode, it names an IPC channel, such as `'files:open'`. A `*` matches any characters: `'dialog.show*'` covers `showOpenDialog` and `showSaveDialog`, and `'files:*'` covers every channel that starts with `files:`.

To apply a target before each test, call the matching method in a hook instead of setting [`clearMocks`, `resetMocks` or `restoreMocks`](./configuration.md#clearmocks):

```ts
beforeEach(async () => {
  await browser.electron.restoreAllMocks('dialog');
});
```

---

### `resetAllMocks()`

Calls [`mockReset()`](#mockreset) on all active mocks, or only on those of `target`. In multiremote, an instance resets only its own mocks, and the root resets every instance's.

**Signature:**

```ts
browser.electron.resetAllMocks(target?: string): Promise<void>
```

**Parameters:**

| Parameter | Type     | Description                                                                              |
| --------- | -------- | ---------------------------------------------------------------------------------------- |
| `target`  | `string` | Optional. Only resets the mocks of this API, method or channel. See [Targets](#targets). |

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
const mockReadText = await browser.electron.mock('clipboard', 'readText');
await mockGetName.mockReturnValue('mocked appName');
await mockReadText.mockReturnValue('mocked clipboardText');

await browser.electron.resetAllMocks();

const appName = await browser.electron.execute((electron) => electron.app.getName());
const clipboardText = await browser.electron.execute((electron) => electron.clipboard.readText());
expect(appName).toBeUndefined();
expect(clipboardText).toBeUndefined();
```

---

### `restoreAllMocks()`

Calls [`mockRestore()`](#mockrestore) on all active mocks, or only on those of `target`. In multiremote, an instance restores only its own mocks, and the root restores every instance's.

**Signature:**

```ts
browser.electron.restoreAllMocks(target?: string): Promise<void>
```

**Parameters:**

| Parameter | Type     | Description                                                                                |
| --------- | -------- | ------------------------------------------------------------------------------------------ |
| `target`  | `string` | Optional. Only restores the mocks of this API, method or channel. See [Targets](#targets). |

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
const mockReadText = await browser.electron.mock('clipboard', 'readText');
await mockGetName.mockReturnValue('mocked appName');
await mockReadText.mockReturnValue('mocked clipboardText');

await browser.electron.restoreAllMocks();

const appName = await browser.electron.execute((electron) => electron.app.getName());
const clipboardText = await browser.electron.execute((electron) => electron.clipboard.readText());
expect(appName).toBe('my real app name');
expect(clipboardText).toBe('some real clipboard text');
```

---

### `isMockFunction()`

Checks whether a target path is mocked, or whether a value is an Electron mock function.

**Signature:**

```ts
browser.electron.isMockFunction(target: string): boolean
browser.electron.isMockFunction(fn: object): fn is ElectronMockInstance
browser.electron.isMockFunction(fn: unknown): boolean
```

**Parameters:**

| Parameter | Type                | Description                                                                                                                   |
| --------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `target`  | `string`            | An Electron API function path (e.g., `'app.getName'`), a class name (e.g., `'Tray'`), or an IPC channel name in browser mode. |
| `fn`      | `object \| unknown` | Any value to check as an Electron mock function.                                                                              |

**Returns:**

`boolean`

- With a string target, `true` while a mock for that API function, class, or browser-mode IPC channel is registered; `mockRestore()` and `restoreAllMocks()` unregister it in both native and browser mode. In multiremote, an instance checks its own mocks, and the root checks every instance's.
- With a non-string object/function value, `true` if the value is an Electron mock function, narrowing its TypeScript type to `ElectronMockInstance`.
- With `unknown` (which may hold a string target at runtime), returns `boolean` without narrowing to `ElectronMockInstance`.

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
const mockTray = await browser.electron.mock('Tray');

// Check by path string
expect(browser.electron.isMockFunction('app.getName')).toBe(true);
expect(browser.electron.isMockFunction('Tray')).toBe(true);
expect(browser.electron.isMockFunction('app.getVersion')).toBe(false);

// Check by value (narrows type in TypeScript)
if (browser.electron.isMockFunction(mockGetName)) {
  expect(mockGetName.mock.calls).toHaveLength(0);
}
expect(browser.electron.isMockFunction(() => {})).toBe(false);
```

**Browser Mode:** Both forms work in browser mode. Pass the IPC channel name (e.g., `browser.electron.isMockFunction('get-user-data')`) or a mock object.

---

## Mock Object Methods

Each mock object returned by [`mock()`](#mock) or [`mockAll()`](#mockall) has the following methods:

### `mockImplementation()`

Accepts a function that will be used as the implementation of the mock. It's serialized and runs only in the app's main process, so it can't use variables from your test file. An error it throws is thrown in the app, where the caller can catch it.

**Signature:**

```ts
mockImplementation(fn: (...args: any[]) => any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type                      | Description                            |
| --------- | ------------------------- | -------------------------------------- |
| `fn`      | `(...args: any[]) => any` | Function to use as mock implementation |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockImplementation(() => 'mocked value');

const result = await browser.electron.execute(async (electron) => await electron.app.getName());
expect(result).toBe('mocked value');
expect(mockGetName).toHaveBeenCalledTimes(1);
expect(mockGetName).toHaveReturnedWith('mocked value');
```

---

### `mockImplementationOnce()`

Accepts a function that will be used as mock's implementation during the next call. If chained, every consecutive call will produce different results. When the queued implementations run out, the mock falls back to whatever was set via [`mockImplementation()`](#mockimplementation); if no default has been set, calls return `undefined` (or `null` when the original API returns `null`).

**Signature:**

```ts
mockImplementationOnce(fn: (...args: any[]) => any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type                      | Description                       |
| --------- | ------------------------- | --------------------------------- |
| `fn`      | `(...args: any[]) => any` | Function to use for the next call |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockImplementationOnce(() => 'first mock');
await mockGetName.mockImplementationOnce(() => 'second mock');

let name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe('first mock');
name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe('second mock');
name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBeNull();
```

---

### `mockReturnValue()`

Accepts a value that will be returned whenever the mock function is called.

**Signature:**

```ts
mockReturnValue(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                   |
| --------- | ----- | ----------------------------- |
| `value`   | `any` | Value to return from the mock |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockReturnValue('mocked name');

const name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe('mocked name');
```

---

### `mockReturnValueOnce()`

Accepts a value that will be returned during the next function call. If chained, every consecutive call will return the specified value. When values run out, falls back to the previously defined implementation.

**Signature:**

```ts
mockReturnValueOnce(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                       |
| --------- | ----- | --------------------------------- |
| `value`   | `any` | Value to return for the next call |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockReturnValueOnce('first mock');
await mockGetName.mockReturnValueOnce('second mock');

let name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe('first mock');
name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe('second mock');
name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBeNull();
```

---

### `mockResolvedValue()`

Accepts a value that will be resolved (for async functions) whenever the mock is called.

**Signature:**

```ts
mockResolvedValue(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                    |
| --------- | ----- | ------------------------------ |
| `value`   | `any` | Value to resolve from the mock |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');
await mockGetFileIcon.mockResolvedValue('This is a mock');

const fileIcon = await browser.electron.execute(async (electron) => await electron.app.getFileIcon('/path/to/icon'));

expect(fileIcon).toBe('This is a mock');
```

---

### `mockResolvedValueOnce()`

Accepts a value that will be resolved during the next function call. If chained, every consecutive call will resolve the specified value. When values run out, falls back to the previously defined implementation.

**Signature:**

```ts
mockResolvedValueOnce(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                        |
| --------- | ----- | ---------------------------------- |
| `value`   | `any` | Value to resolve for the next call |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');

await mockGetFileIcon.mockResolvedValue('default mocked icon');
await mockGetFileIcon.mockResolvedValueOnce('first mocked icon');
await mockGetFileIcon.mockResolvedValueOnce('second mocked icon');

let fileIcon = await browser.electron.execute(async (electron) => await electron.app.getFileIcon('/path/to/icon'));
expect(fileIcon).toBe('first mocked icon');
fileIcon = await browser.electron.execute(async (electron) => await electron.app.getFileIcon('/path/to/icon'));
expect(fileIcon).toBe('second mocked icon');
fileIcon = await browser.electron.execute(async (electron) => await electron.app.getFileIcon('/path/to/icon'));
expect(fileIcon).toBe('default mocked icon');
```

---

### `mockRejectedValue()`

Accepts a value that will be rejected (for async functions) whenever the mock is called.

**Signature:**

```ts
mockRejectedValue(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                   |
| --------- | ----- | ----------------------------- |
| `value`   | `any` | Value to reject from the mock |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');
await mockGetFileIcon.mockRejectedValue('This is a mock error');

const fileIconError = await browser.electron.execute(async (electron) => {
  try {
    await electron.app.getFileIcon('/path/to/icon');
  } catch (e) {
    return e;
  }
});

expect(fileIconError).toBe('This is a mock error');
```

---

### `mockRejectedValueOnce()`

Accepts a value that will be rejected during the next function call. If chained, every consecutive call will reject the specified value. When values run out, falls back to the previously defined implementation.

**Signature:**

```ts
mockRejectedValueOnce(value: any): Promise<ElectronFunctionMock>
```

**Parameters:**

| Parameter | Type  | Description                       |
| --------- | ----- | --------------------------------- |
| `value`   | `any` | Value to reject for the next call |

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');

await mockGetFileIcon.mockRejectedValue('default mocked icon error');
await mockGetFileIcon.mockRejectedValueOnce('first mocked icon error');
await mockGetFileIcon.mockRejectedValueOnce('second mocked icon error');

const getFileIcon = async () =>
  await browser.electron.execute(async (electron) => {
    try {
      await electron.app.getFileIcon('/path/to/icon');
    } catch (e) {
      return e;
    }
  });

let fileIcon = await getFileIcon();
expect(fileIcon).toBe('first mocked icon error');
fileIcon = await getFileIcon();
expect(fileIcon).toBe('second mocked icon error');
fileIcon = await getFileIcon();
expect(fileIcon).toBe('default mocked icon error');
```

---

### `mockClear()`

Clears the history of the mocked function. The mock implementation will not be reset.

**Signature:**

```ts
mockClear(): Promise<void>
```

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await browser.electron.execute((electron) => electron.app.getName());

await mockGetName.mockClear();

await browser.electron.execute((electron) => electron.app.getName());
expect(mockGetName).toHaveBeenCalledTimes(1);
```

---

### `mockReset()`

Resets the mocked function. The mock history will be cleared and the implementation will be reset to an empty function (returning undefined). Also resets all "once" implementations.

**Signature:**

```ts
mockReset(): Promise<void>
```

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockReturnValue('mocked name');
await browser.electron.execute((electron) => electron.app.getName());

await mockGetName.mockReset();

const name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBeUndefined();
expect(mockGetName).toHaveBeenCalledTimes(1);
```

---

### `mockRestore()`

Restores the original Electron API function and removes the mock. To mock the function again, call `browser.electron.mock()`. In browser mode there's no original, so it unregisters the channel, and the renderer's next call to it throws.

**Signature:**

```ts
mockRestore(): Promise<void>
```

**Returns:**

`Promise<void>`

**Example:**

```ts
const appName = await browser.electron.execute((electron) => electron.app.getName());
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockReturnValue('mocked name');

await mockGetName.mockRestore();

const name = await browser.electron.execute((electron) => electron.app.getName());
expect(name).toBe(appName);
```

---

### `withImplementation()`

Overrides the original mock implementation temporarily while the callback is being executed. The electron object is passed into the callback in the same way as for [`execute()`](#execute). It rejects if the callback throws, or if the function is no longer mocked.

**Signature:**

```ts
withImplementation(
  implementation: (...args: any[]) => any,
  callback: (electron) => any
): Promise<any>
```

**Parameters:**

| Parameter        | Type                      | Description                                                |
| ---------------- | ------------------------- | ---------------------------------------------------------- |
| `implementation` | `(...args: any[]) => any` | Temporary implementation to use                            |
| `callback`       | `(electron) => any`       | Callback function to execute with temporary implementation |

**Returns:**

`Promise<any>` - Returns the result of the callback

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
const withImplementationResult = await mockGetName.withImplementation(
  () => 'temporary mock name',
  (electron) => electron.app.getName(),
);

expect(withImplementationResult).toBe('temporary mock name');

// Async callback
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');
const result = await mockGetFileIcon.withImplementation(
  () => Promise.resolve('temporary mock icon'),
  async (electron) => await electron.app.getFileIcon('/path/to/icon'),
);

expect(result).toBe('temporary mock icon');
```

---

### `getMockImplementation()`

Returns the current mock implementation if there is one. **This call is synchronous** — unlike most mock methods, it doesn't cross the CDP/WebDriver boundary because the implementation function is cached on the outer mock object in the test process.

**Signature:**

```ts
getMockImplementation(): Function | undefined
```

**Returns:**

`Function | undefined` - The current mock implementation function, or `undefined` if none is set

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
await mockGetName.mockImplementation(() => 'mocked name');
const mockImpl = mockGetName.getMockImplementation();

expect(mockImpl()).toBe('mocked name');
```

---

### `getMockName()`

Returns the assigned name of the mock. Defaults to `electron.<apiName>.<funcName>`.

**Signature:**

```ts
getMockName(): string
```

**Returns:**

`string` - The mock name

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');

expect(mockGetName.getMockName()).toBe('electron.app.getName');
```

---

### `mockName()`

Assigns a name to the mock. The name can be retrieved via [`getMockName()`](#getmockname).

**Signature:**

```ts
mockName(name: string): ElectronFunctionMock
```

**Parameters:**

| Parameter | Type     | Description                |
| --------- | -------- | -------------------------- |
| `name`    | `string` | Name to assign to the mock |

**Returns:**

`ElectronFunctionMock` - Returns the mock object for chaining

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');

mockGetName.mockName('test mock');

expect(mockGetName.getMockName()).toBe('test mock');
```

---

### `mockReturnThis()`

Useful if you need to return the `this` context from the method without invoking the original implementation. Shorthand for `mockImplementation(function () { return this; })`. Useful for builder-style APIs that chain calls on the same object.

**Signature:**

```ts
mockReturnThis(): Promise<ElectronFunctionMock>
```

**Returns:**

`Promise<ElectronFunctionMock>` - Resolves with the mock object for chaining

**Example:**

```ts
// `BrowserWindow.setMenuBarVisibility` is a void method. After mockReturnThis()
// it returns the BrowserWindow instance, allowing it to be chained.
const mockSetMenuBarVisibility = await browser.electron.mock('BrowserWindow', 'setMenuBarVisibility');
await mockSetMenuBarVisibility.mockReturnThis();

await browser.electron.execute((electron) => {
  const win = electron.BrowserWindow.getFocusedWindow();
  // setMenuBarVisibility now returns `win`, enabling the chained focus() call
  win.setMenuBarVisibility(false).focus();
});

expect(mockSetMenuBarVisibility).toHaveBeenCalledWith(false);
```

---

## Mock Object Properties

### `mock.calls`

An array containing all arguments for each call. Each item of the array is the arguments of that call.

**Type:**

```ts
Array<Array<any>>;
```

**Example:**

```ts
const mockGetFileIcon = await browser.electron.mock('app', 'getFileIcon');

await browser.electron.execute((electron) => electron.app.getFileIcon('/path/to/icon'));
await browser.electron.execute((electron) => electron.app.getFileIcon('/path/to/another/icon', { size: 'small' }));

expect(mockGetFileIcon.mock.calls).toStrictEqual([
  ['/path/to/icon'], // first call
  ['/path/to/another/icon', { size: 'small' }], // second call
]);
```

---

### `mock.lastCall`

Contains the arguments of the last call. Returns `undefined` if the mock wasn't called.

**Type:**

```ts
Array<any> | undefined;
```

**Example:**

```ts
const mockSetName = await browser.electron.mock('app', 'setName');

await browser.electron.execute((electron) => electron.app.setName('test'));
expect(mockSetName.mock.lastCall).toStrictEqual(['test']);
await browser.electron.execute((electron) => electron.app.setName('test 2'));
expect(mockSetName.mock.lastCall).toStrictEqual(['test 2']);
await browser.electron.execute((electron) => electron.app.setName('test 3'));
expect(mockSetName.mock.lastCall).toStrictEqual(['test 3']);
```

---

### `mock.results`

An array containing all values that were returned from the mock. Each item is an object with `type` and `value` properties.

**Type:**

```ts
Array<{ type: 'return' | 'throw'; value: any }>;
```

Available types:

- `'return'` - the mock returned without throwing
- `'throw'` - the mock threw a value

The `value` property contains the returned value or thrown error. If the mock returned a promise, `value` is a promise with the same outcome. If the app's promise hadn't settled when the mock last synced, `value` settles at the next sync, so awaiting it waits for one.

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');

await mockGetName.mockImplementationOnce(() => 'result');
await mockGetName.mockImplementation(() => {
  throw new Error('thrown error');
});

await expect(browser.electron.execute((electron) => electron.app.getName())).resolves.toBe('result');
await expect(browser.electron.execute((electron) => electron.app.getName())).rejects.toThrow('thrown error');

expect(mockGetName.mock.results).toStrictEqual([
  {
    type: 'return',
    value: 'result',
  },
  {
    type: 'throw',
    value: new Error('thrown error'),
  },
]);
```

---

### `mock.invocationCallOrder`

The order of mock invocation. Returns an array of numbers that are shared between all defined mocks. Returns an empty array if the mock was never invoked.

**Type:**

```ts
Array<number>;
```

**Example:**

```ts
const mockGetName = await browser.electron.mock('app', 'getName');
const mockGetVersion = await browser.electron.mock('app', 'getVersion');

await browser.electron.execute((electron) => electron.app.getName());
await browser.electron.execute((electron) => electron.app.getVersion());
await browser.electron.execute((electron) => electron.app.getName());

expect(mockGetName.mock.invocationCallOrder).toStrictEqual([1, 3]);
expect(mockGetVersion.mock.invocationCallOrder).toStrictEqual([2]);
```

---

## Electron Class Mock

Electron class mocks are returned when calling `browser.electron.mock()` with only a class name (no function name). They provide mocking capabilities for Electron classes like `Tray`, `BrowserWindow`, `Menu`, etc.

### Class Mock Properties

#### `__constructor`

An [ElectronFunctionMock](#mock-object-methods) object that tracks calls to the class constructor.

**Type:**

```ts
ElectronFunctionMock;
```

**Example:**

```ts
const mockTray = await browser.electron.mock('Tray');

// Track constructor calls
await browser.electron.execute((electron) => {
  new electron.Tray('/path/to/icon.png');
  new electron.Tray('/path/to/other-icon.png');
});

expect(mockTray.__constructor).toHaveBeenCalledTimes(2);
expect(mockTray.__constructor.mock.calls).toStrictEqual([['/path/to/icon.png'], ['/path/to/other-icon.png']]);
```

#### `[methodName]`

All instance methods of the class are available as [ElectronFunctionMock](#mock-object-methods) objects.

**Type:**

```ts
ElectronFunctionMock;
```

**Example:**

```ts
const mockTray = await browser.electron.mock('Tray');

// Mock instance methods
await mockTray.setTitle.mockReturnValue(undefined);
await mockTray.setToolTip.mockReturnValue(undefined);

// Use in tests
await browser.electron.execute((electron) => {
  const tray = new electron.Tray('/path/to/icon.png');
  tray.setTitle('My App');
  tray.setToolTip('Click for menu');
});

expect(mockTray.setTitle).toHaveBeenCalledWith('My App');
expect(mockTray.setToolTip).toHaveBeenCalledWith('Click for menu');
```

### Class Mock Methods

#### `getMockName()`

Returns the assigned name of the class mock. Defaults to `electron.<className>`.

**Signature:**

```ts
getMockName(): string
```

**Returns:**

`string` - The mock name

**Example:**

```ts
const mockTray = await browser.electron.mock('Tray');

expect(mockTray.getMockName()).toBe('electron.Tray');
```

---

#### `mockRestore()`

Restores the original Electron class, removing all mocks.

**Signature:**

```ts
mockRestore(): Promise<void>
```

**Returns:**

`Promise<void>`

**Example:**

```ts
const mockTray = await browser.electron.mock('Tray');

// Mock some behavior
await mockTray.setTitle.mockReturnValue(undefined);

// Put the real Tray class back in the app
await mockTray.mockRestore();
```
