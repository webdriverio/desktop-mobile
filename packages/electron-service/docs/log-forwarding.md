# Log Forwarding

The service can capture console output from Electron's main process and renderer processes and forward it to WebdriverIO's logger.

## Enabling Log Capture

```ts
export const config = {
  services: [
    [
      'electron',
      {
        captureMainProcessLogs: true,
        captureRendererLogs: true,
        mainProcessLogLevel: 'info',
        rendererLogLevel: 'info',
      },
    ],
  ],
};
```

Logs will appear in your WDIO test output with appropriate prefixes:

```
[Electron:MainProcess] Database connection established
[Electron:Renderer] Component mounted successfully
[Electron:MainProcess] IPC message received: user-action
```

## Log Levels

Filter logs by setting minimum levels. Log priority (lowest to highest):

```
trace < debug < info < warn < error
```

Examples:

```ts
// Capture only warnings and errors from main process
mainProcessLogLevel: 'warn';

// Capture debug and above from renderer (excludes trace)
rendererLogLevel: 'debug';

// Capture everything from main process
mainProcessLogLevel: 'trace';
```

## Multiremote

In multiremote, each line names its instance:

```
[Electron:MainProcess:app1] App 1 started
[Electron:MainProcess:app2] App 2 started
```

Each instance applies `captureMainProcessLogs`, `captureRendererLogs`, `mainProcessLogLevel` and `rendererLogLevel` from its own `wdio:electronServiceOptions`. An instance that doesn't set one uses the service-level value, so service-level capture covers every instance.

## Log Capture Requirements

Main process capture goes through the service's connection to the main process, which needs the app's `EnableNodeCliInspectArguments` fuse. Without that connection, the service logs a warning, turns main process capture off and runs the tests as usual. See [the fuse is disabled](./troubleshooting.md#cdp-bridge-cannot-be-initialized-enablenodecliinspectarguments-fuse-is-disabled) and [the connection fails](./troubleshooting.md#cdp-bridge-could-not-connect-to-the-main-process).

Renderer capture connects to each window separately, so it works without the fuse or the main process connection.

## Standalone Mode Logging

When using `startWdioSession()` without the WDIO test runner, logs are written to files instead of being forwarded to WDIO's logger:

```ts
const browser = await startWdioSession([
  {
    browserName: 'electron',
    'wdio:electronServiceOptions': {
      appBinaryPath: '/path/to/binary',
      captureMainProcessLogs: true,
      logDir: './test-logs', // Required for standalone mode
    },
  },
]);
```

See [Standalone Mode documentation](./standalone-mode.md#log-capture-in-standalone-mode) for details.
