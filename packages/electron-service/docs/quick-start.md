# Quick Start

Install WebdriverIO first; [Getting Started](https://webdriver.io/docs/gettingstarted) has the instructions.

## Configuration Wizard

The recommended way to get up and running quickly is to use the [WDIO configuration wizard](https://webdriver.io/docs/gettingstarted#initiate-a-webdriverio-setup).

## Manual Setup

To get started without using the configuration wizard, you will need to install the service and `@wdio/cli`:

```bash
npm install --save-dev @wdio/cli @wdio/electron-service
```

Or use your package manager of choice - pnpm, yarn, etc.

To use the service without the test runner, through `startWdioSession()`, also install `webdriverio`:

```bash
npm install --save-dev @wdio/electron-service webdriverio
```

Next, create your WDIO configuration file. For inspiration, see the self-contained [package test apps](../../../fixtures/package-tests/) in this repository or the [WDIO configuration reference](https://webdriver.io/docs/configuration).

You will need to add `electron` to your services array and set an Electron capability, e.g.:

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  services: ['electron'],
  capabilities: [
    {
      browserName: 'electron',
    },
  ],
  // ...
};
```

Finally, [run some tests](https://webdriver.io/docs/gettingstarted#run-test) using your configuration file.

This will spin up an instance of your app in the same way that WDIO handles browsers such as Chrome or Firefox. The service works with [WDIO (parallel) multiremote](https://webdriver.io/docs/multiremote) if you need to run additional instances simultaneously, e.g. multiple instances of your app or different combinations of your app and a Web browser. Give each instance its own capabilities object, such as `{ ...appCaps }`. The service writes each instance's debugging port into its capabilities, so instances that share an object would all connect to the same app, and it stops the run if they do.

If you use [Electron Forge](https://www.electronforge.io/) or [Electron Builder](https://www.electron.build/) to package your app then the service will automatically attempt to find the path to your bundled Electron application. You can provide a custom path to the binary via custom service capabilities, e.g.:

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  capabilities: [
    {
      browserName: 'electron',
      'wdio:electronServiceOptions': {
        appBinaryPath: './path/to/built/electron/app.exe',
        appArgs: ['foo', 'bar=baz'],
      },
    },
  ],
  // ...
};
```

See the [configuration doc](./configuration.md#appbinarypath) for how to find your `appBinaryPath` value for the different operating systems supported by Electron.

Alternatively, you can point the service at an unpackaged app by providing the path to the `main.js` script. Electron will need to be installed in your `node_modules`. It is recommended to bundle unpackaged apps using a bundler such as Rollup, Parcel, Webpack, etc.

_`wdio.conf.ts`_

```ts
export const config = {
  // ...
  capabilities: [
    {
      browserName: 'electron',
      'wdio:electronServiceOptions': {
        appEntryPoint: './path/to/bundled/electron/main.bundle.js',
        appArgs: ['foo', 'bar=baz'],
      },
    },
  ],
  // ...
};
```

## Chromedriver for Electron < 26

**If your app uses a version of Electron which is lower than v26 then you will need to [manually configure Chromedriver](./configuration.md#user-managed).**

This is because WDIO uses Chrome for Testing to download Chromedriver, which only provides Chromedriver versions of v115 or newer.
