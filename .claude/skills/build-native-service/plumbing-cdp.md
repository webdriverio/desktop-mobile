# Plumbing: CDP

For apps on Chromium, or on WebView2 with a DevTools port. Nothing is added to the app.

A CDP service has **two** connections. Chromedriver (or msedgedriver for WebView2) drives the UI, and WebdriverIO starts it. The service opens its own CDP connection for `execute`, `mock` and logs.

| | Electron | Electrobun on macOS and Windows |
| --- | --- | --- |
| Who starts the app | Chromedriver, from `goog:chromeOptions.binary` | The service. The driver then attaches through `debuggerAddress` |
| `execute` and `mock` run in | The main process, over the Node inspector (`--inspect`) | The webview |
| Bridge | `CdpBridge`, extended in `src/bridge.ts` | `MultiTargetCdpBridge` |
| Finds the app with | `appBuildInfo.ts`, `binaryPath.ts` | `electrobunConfig.ts` |

Copy Electron if the framework has a process of its own that CDP can reach, and Electrobun if the webview is all there is.

## The connection

Use `@wdio/native-cdp-bridge`. Don't write another client.

- `CdpBridge` connects to one target. `selectTarget` chooses which when there are several.
- `MultiTargetCdpBridge` keeps a connection for each window, and `classifyTarget` tells the app's windows from DevTools and other internal pages. Use it if the app can have more than one window, and map the targets to labels for `listWindows` and `switchWindow`.
- Set `origin` if the endpoint checks where connections come from.

Attaching must not change the app. Don't navigate or reload the page, as that loses the app's state.

## The launcher

- **Port:** allocate one for each instance with `PortManager`. Check in the spike how the runtime takes it: Electrobun's CEF reads it from a file in the app bundle, so the service runs each instance from its own copy.
- **Data folder:** two instances that share a profile can lock each other out, so give each its own.
- **Address:** use `127.0.0.1`, not `localhost`. Node and the drivers can try IPv6 first, and the app listens only on IPv4.
- **Readiness:** if the service starts the app, wait until the endpoint lists a page before the worker starts, or the driver can attach too early and time out.
- **WebView2:** msedgedriver has to match the runtime's version, and reads `debuggerAddress` from `ms:edgeOptions`. For other engines it's `goog:chromeOptions`.
- **Cleanup on Windows:** killing the app leaves its child processes running, with their ports. Stop the whole process tree.
