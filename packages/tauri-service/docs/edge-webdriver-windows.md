# msedgedriver on Windows

This page applies only to the `'external'` provider on Windows, where tauri-driver drives the app's WebView2 through Microsoft's msedgedriver. The default `'embedded'` provider, and the other platforms, don't use msedgedriver.

msedgedriver has to match the WebView2 runtime that renders the app, by major version. Otherwise session creation fails:

```
session not created: This version of Microsoft Edge WebDriver only supports Microsoft Edge version 150
Current browser version is 149.0.4022.98
```

The WebView2 runtime is separate from the Edge browser, and can be on a different version.

## What the Service Does

Before the run, the service:

1. Works out the WebView2 version the app renders with; see [Which Version Is Matched](#which-version-is-matched).
2. Checks whether the msedgedriver on the `PATH` has the same major version.
3. If not, downloads the matching msedgedriver from `msedgedriver.microsoft.com` and caches it in `%TEMP%\msedgedriver\<major>\`.
4. Passes that driver to tauri-driver by path, so a `PATH` in the app's `env` can't hide it.

If it can't find a WebView2 version, it logs a warning and skips the check.

## Options

Both are service-level only, since msedgedriver is machine-wide:

| Option                   | Default | Description                                                                                                       |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `autoDownloadEdgeDriver` | `true`  | Download a matching msedgedriver when the one on the `PATH` doesn't match. With `false`, the service only checks. |
| `edgeDriverVersion`      |         | The exact msedgedriver version to use, skipping detection. `EDGEDRIVER_VERSION` in the environment works too.     |

[`nativeDriverPath`](./configuration.md#nativedriverpath-string-optional) wins over the driver the service matched, so keep its version in step with the runtime yourself.

## Which Version Is Matched

The service takes the first of:

1. **A pinned version:** `edgeDriverVersion`, or `EDGEDRIVER_VERSION`, used exactly as given.
2. **A fixed-version runtime:** if `WEBVIEW2_BROWSER_EXECUTABLE_FOLDER` is set, the version of the `msedgewebview2.exe` in that folder. The service reads it from the first capability's `env` option, then the service-level one, then the test runner's environment, as the app does.
3. **The installed (Evergreen) WebView2 runtime,** read from the registry.

An app can ship with a fixed-version runtime (`bundle.windows.webviewInstallMode: "fixedRuntime"`), which can differ from the Evergreen one. Point the service at it through the app's `env`:

```typescript
services: [
  [
    '@wdio/tauri-service',
    {
      driverProvider: 'external',
      env: {
        WEBVIEW2_BROWSER_EXECUTABLE_FOLDER: 'C:\\path\\to\\fixed-version-runtime',
      },
    },
  ],
],
```

## Managing msedgedriver Yourself

Set `autoDownloadEdgeDriver: false`, then install the msedgedriver that matches the WebView2 runtime:

1. Find the runtime's version:

   ```powershell
   reg query "HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" /v pv
   ```

2. Download msedgedriver for that version from [Microsoft Edge WebDriver](https://developer.microsoft.com/en-us/microsoft-edge/tools/webdriver/).
3. Put `msedgedriver.exe` on the `PATH`, or set `nativeDriverPath` to it.
4. Check it: `msedgedriver.exe --version`.

## Troubleshooting

### "Failed to download msedgedriver"

Check your network and proxy settings, and try again. If it keeps failing, install msedgedriver yourself, as above.

### Versions still don't match after the download

`nativeDriverPath` points at a different msedgedriver, which the service uses over the one it downloaded. Remove it, or point it at a driver that matches the runtime.

### "Could not determine the WebView2 runtime version"

The service couldn't find a WebView2 runtime in the registry, so it skipped the check. Install the [WebView2 runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/), or pin the version with `edgeDriverVersion`.
