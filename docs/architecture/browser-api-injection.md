# Browser API Injection

Worker services inject a framework-specific API onto the browser object in the `before` hook.

## Namespace

Attach to `browser.<frameworkName>`, in camel case: `browser.electron`, `browser.reactNative`.

[service-features](./service-features.md) lists the methods. A method that can't work in some mode or on some platform should throw and say why.

## Mock Lifecycle Integration

- Override element commands (`click`, `doubleClick`, `setValue`, `clearValue`) to trigger `updateAllMocks()` after execution
- Support `clearMocks`/`resetMocks`/`restoreMocks` options with `MockCleanup` from `@wdio/native-utils`, forwarding `beforeHook`, `afterHook`, `beforeTest` and `afterTest` to it
- Use `mockStore` singleton to track active mocks

## Multiremote Support

- Inject API on both root multiremote browser and each individual instance
- Each instance gets its own API context (e.g. own CDP bridge for Electron)
- Run the per-instance setup with `forEachInstance` from `@wdio/native-core`, which covers a single session and each multiremote instance and resolves each instance's caps
