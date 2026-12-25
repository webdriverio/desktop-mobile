# Deeplink Testing

`browser.electron.triggerDeeplink(url)` opens a custom-scheme URL, such as `myapp://open?file=test.txt`, through the operating system, so your app receives it the way it would in production.

## Usage

The app handles the URL some time after `triggerDeeplink()` resolves, so wait for the result:

```typescript
it('should open the file named in the deeplink', async () => {
  await browser.electron.triggerDeeplink('myapp://open?file=test.txt');

  await browser.waitUntil(
    async () => (await browser.electron.execute(() => globalThis.lastOpenedFile)) === 'test.txt',
    { timeout: 5000, timeoutMsg: 'The app did not handle the deeplink' },
  );
});
```

Only custom schemes work. `http`, `https` and `file` URLs, and malformed ones, are rejected:

```typescript
await expect(browser.electron.triggerDeeplink('https://example.com')).rejects.toThrow('Invalid deeplink protocol');
await expect(browser.electron.triggerDeeplink('not a url')).rejects.toThrow('Invalid deeplink URL');
```

## How the URL Reaches Your App

| Platform | Command                                      |
| -------- | -------------------------------------------- |
| macOS    | `open <url>`                                 |
| Linux    | `gio open <url>`                             |
| Windows  | `rundll32 url.dll,FileProtocolHandler <url>` |

On macOS, the OS hands the URL to the running app, which receives it in an `open-url` event.

On Windows and Linux, the OS starts a second copy of the app with the URL in its arguments. For that copy to pass the URL to the app under test through Electron's single-instance lock, both have to use the same user data directory. So the service adds the test instance's directory to the URL as a `userData` parameter:

```text
myapp://test?foo=bar  →  myapp://test?foo=bar&userData=/tmp/electron-test
```

Your app reads it and sets its user data directory before it asks for the lock; see [App Setup](#app-setup).

## Service Setup

On Windows and Linux, test a packaged app, with `appBinaryPath` or the service's automatic detection. An unpackaged app run with `appEntryPoint` can't be registered as a protocol handler there, and on Windows the service warns about it. macOS works with either.

The service finds the test instance's user data directory itself. To choose it, pass `--user-data-dir` in `appArgs`:

```typescript
capabilities: [
  {
    browserName: 'electron',
    'wdio:electronServiceOptions': {
      appBinaryPath: './dist/win-unpacked/MyApp.exe',
      appArgs: ['--user-data-dir=/tmp/test-user-data'],
    },
  },
],
```

## App Setup

Your app needs to:

1. On Windows and Linux, read the `userData` parameter from a deeplink in its arguments, and set its user data directory, before anything else.
2. Take Electron's single-instance lock, and handle deeplinks that a second copy passes it in `second-instance`.
3. Register as the handler for its scheme.
4. On macOS, handle `open-url`. Register the handler before the app is ready, or it misses a deeplink that launched the app.

```typescript
// main.ts
import path from 'node:path';
import { app, BrowserWindow } from 'electron';

const SCHEME = 'myapp';
const findDeeplink = (args: string[]) => args.find((arg) => arg.startsWith(`${SCHEME}://`));

// A link opened through the OS can be malformed, so parse it without throwing
function parseDeeplink(url: string): URL | undefined {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

// 1. Use the test instance's user data directory, so the single-instance lock finds it
if (process.platform === 'win32' || process.platform === 'linux') {
  const url = findDeeplink(process.argv);
  const userData = url && parseDeeplink(url)?.searchParams.get('userData');
  if (userData) {
    app.setPath('userData', userData);
  }
}

// 2. Hand deeplinks from a second copy to the running app
if (!app.requestSingleInstanceLock()) {
  app.quit();
}
app.on('second-instance', (_event, commandLine) => {
  const url = findDeeplink(commandLine);
  if (url) {
    handleDeeplink(url);
  }
});

// 3. Register the scheme. An unpackaged app also passes the path to its entry point
if (process.defaultApp) {
  app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
} else {
  app.setAsDefaultProtocolClient(SCHEME);
}

// 4. macOS
app.on('open-url', (event, url) => {
  event.preventDefault();
  handleDeeplink(url);
});

app.whenReady().then(() => {
  new BrowserWindow().loadFile('index.html');

  // A deeplink that launched the app on Windows or Linux
  const url = findDeeplink(process.argv);
  if (url) {
    handleDeeplink(url);
  }
});

function handleDeeplink(url: string) {
  const parsed = parseDeeplink(url);
  if (!parsed) {
    return;
  }
  parsed.searchParams.delete('userData');

  // Record what the test checks, then handle the deeplink as your app does
  globalThis.lastOpenedFile = parsed.searchParams.get('file');
}
```

## Multiremote

Each instance's `triggerDeeplink()` uses that instance's own options: its `appBinaryPath` and the `--user-data-dir` in its `appArgs`. If an instance has no `--user-data-dir`, the service reads the user data directory from that instance's app.

```typescript
// Sends the deeplink with app1's user data directory
await browser.getInstance('app1').electron.triggerDeeplink('myapp://open?file=a.txt');

// Sends the deeplink once for each instance, one after another
await browser.electron.triggerDeeplink('myapp://refresh');
```

If the root's call fails for an instance, the error names it.

On macOS, `triggerDeeplink()` throws, on every instance and on the root, when two instances run the same app: the service opens the URL with `open`, which can't tell the copies apart. In script mode (`appEntryPoint`), every instance runs Electron itself, so it always throws. When each instance runs a different app, the OS opens the URL in the app that handles its scheme, not necessarily the calling instance's.

## Common Issues

### A deeplink starts a new copy of the app on Windows or Linux

The new copy didn't find the test instance's single-instance lock, because it used a different user data directory. Check that the app sets its user data directory from the `userData` parameter before it asks for the lock, as in step 1 of [App Setup](#app-setup), and that you're testing a packaged app.

### "No user data directory detected"

The service couldn't find the test instance's user data directory, so it couldn't add it to the URL. Set it with `--user-data-dir` in `appArgs`.

### "Using appEntryPoint with protocol handlers on Windows may not work correctly"

On Windows, test a packaged app: set `appBinaryPath`, or remove `appEntryPoint` so the service finds the binary.

### The app never receives the deeplink

- Check that the app registers its scheme with `app.setAsDefaultProtocolClient()`, and that opening the URL from a terminal, with the command above, reaches it.
- On Windows and Linux, check the `second-instance` handler. On macOS, check that `open-url` is handled before the app is ready.
- Wait for the result with `waitUntil`, as above, rather than reading it straight away.

## See Also

- [`triggerDeeplink()` in the API reference](./api-reference.md#triggerdeeplink)
