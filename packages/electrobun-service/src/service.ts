import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';

import { MultiTargetCdpBridge as CdpBridge } from '@wdio/native-cdp-bridge';
import { forEachInstance, type InstanceContext } from '@wdio/native-core';
import type { ElectrobunServiceAPI } from '@wdio/native-types';
import { createLogger, errorMessage, isMultiremote, runBounded } from '@wdio/native-utils';

import { classifyTarget } from './cefClassifier.js';
import { clearAllMocks, isMockFunction, resetAllMocks, restoreAllMocks, runOnMockStores } from './commands/allMocks.js';
import { execute, stashedNodeResolver } from './commands/execute.js';
import { mock } from './commands/mock.js';
import { triggerDeeplink } from './commands/triggerDeeplink.js';
import { CUSTOM_CAPABILITY_NAME, DEFAULT_REMOTE_DEBUGGING_PORT, SERVICE_NAME } from './constants.js';
import { ElectrobunMockStore } from './mockStore.js';
import { cdpMockWindow, w3cMockWindow } from './mockWindow.js';
import { getServiceOptionsFromCapability, mergeServiceOptions } from './serviceConfig.js';
import type { ElectrobunCapabilities, ElectrobunServiceOptions } from './types.js';
import { createWebDriverEvalBridge, installConsoleShim, type WebDriverEvalBridge } from './webdriverEval.js';

const log = createLogger(SERVICE_NAME, 'service');

const MOCK_OPTION_OPS = [
  ['clearMocks', 'clearAllMocks', 'mockClear'],
  ['resetMocks', 'resetAllMocks', 'mockReset'],
  ['restoreMocks', 'restoreAllMocks', 'mockRestore'],
] as const;

interface MockOwner {
  name?: string;
  store: ElectrobunMockStore;
  options: ElectrobunServiceOptions;
}

const CONSOLE_DRAIN_TIMEOUT_MS = 2_000;

/** Parse a `host:port` debuggerAddress into its parts. Defaults the host to localhost. */
function parseDebuggerAddress(address: string): { host: string; port: number } {
  const lastColon = address.lastIndexOf(':');
  if (lastColon === -1) {
    return { host: 'localhost', port: DEFAULT_REMOTE_DEBUGGING_PORT };
  }
  const host = address.slice(0, lastColon) || 'localhost';
  const port = Number.parseInt(address.slice(lastColon + 1), 10);
  return { host, port: Number.isNaN(port) ? DEFAULT_REMOTE_DEBUGGING_PORT : port };
}

/**
 * Worker-process service for `@wdio/electrobun-service`. Attaches a CdpBridge to
 * the CEF debugger endpoint (`goog:chromeOptions.debuggerAddress`, set by the
 * launcher) and installs the `browser.electrobun.*` surface (execute, window
 * switching, mocking, and triggerDeeplink — all over the bridge).
 */
export default class ElectrobunWorkerService {
  private options: ElectrobunServiceOptions;
  private bridges: CdpBridge[] = [];
  private mockOwners: MockOwner[] = [];
  private consoleDrains: Array<() => Promise<void>> = [];
  private w3cAppBinaries: string[] = [];
  private reloadHandlers = new Map<WebdriverIO.Browser, () => Promise<void>>();
  private warnedOptions = new Set<string>();

  constructor(options: ElectrobunServiceOptions, capabilities: unknown) {
    const capOptions = (capabilities as { 'wdio:electrobunServiceOptions'?: ElectrobunServiceOptions })[
      'wdio:electrobunServiceOptions'
    ];
    this.options = { ...options, ...capOptions };
    log.debug('ElectrobunWorkerService initialised');
  }

  // A multiremote worker's capabilities are the whole record, so each instance's options come from its own caps
  private instanceOptions({ caps }: InstanceContext): ElectrobunServiceOptions {
    return mergeServiceOptions(
      this.options,
      getServiceOptionsFromCapability(caps as ElectrobunCapabilities | undefined),
    );
  }

  async before(
    capabilities: unknown,
    _specs: string[],
    browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  ): Promise<void> {
    log.info(
      `before() — multiremote=${isMultiremote(browser)} ` +
        `instances=${isMultiremote(browser) ? (browser as WebdriverIO.MultiRemoteBrowser).instances.join(',') : 'n/a'}`,
    );

    let attached = false;
    let sawBrowserMode = false;
    await forEachInstance(
      browser,
      (instance, context) => {
        // Browser mode runs the frontend in plain Chrome, with no CDP side-channel or in-app target to attach to.
        // Keyed on `mode`, as the launcher is, so a stray devServerUrl can't skip a native launch's attach.
        if (this.instanceOptions(context).mode === 'browser') {
          sawBrowserMode = true;
          log.info('Browser mode — skipping CDP bridge attach');
          installBrowserModeApi(instance);
          return this.openDevServer(instance, context.name, context.caps);
        }
        attached = true;
        return this.attachInstance(instance, context);
      },
      capabilities,
    );
    if (isMultiremote(browser)) {
      if (attached) {
        installRootMultiremoteGuard(browser);
      } else if (sawBrowserMode) {
        installBrowserModeApi(browser);
      }
    }
  }

  private async openDevServer(
    browser: WebdriverIO.Browser,
    name: string | undefined,
    capabilities: unknown,
  ): Promise<void> {
    const devServerUrl =
      (capabilities as ElectrobunCapabilities | undefined)?.[CUSTOM_CAPABILITY_NAME]?.devServerUrl ??
      this.options.devServerUrl;
    if (!devServerUrl) {
      throw new Error(
        `devServerUrl is required for browser mode but was not set${name === undefined ? '' : ` for multiremote instance "${name}"`}`,
      );
    }
    log.debug(`Browser mode: navigating to ${devServerUrl}`);
    await browser.url(devServerUrl);
  }

  private async attachInstance(browser: WebdriverIO.Browser, context: InstanceContext): Promise<void> {
    const capabilities = context.caps;
    // Linux/W3C: no CDP side-channel — the WDIO session IS the WebKitWebDriver session, flagged
    // by the launcher's `webkitgtk:browserOptions` cap.
    const w3cOptions = (capabilities as { 'webkitgtk:browserOptions'?: { binary?: string } } | undefined)?.[
      'webkitgtk:browserOptions'
    ];
    if (w3cOptions) {
      if (w3cOptions.binary) {
        this.w3cAppBinaries.push(w3cOptions.binary);
      }
      await this.attachW3CInstance(browser, context, w3cOptions.binary);
      return;
    }

    // The launcher sets debuggerAddress under `goog:chromeOptions` for the CEF/chromedriver
    // path and under `ms:edgeOptions` for the WebView2/Edge (msedgedriver) path — read both.
    const caps = capabilities as
      | { 'goog:chromeOptions'?: { debuggerAddress?: string }; 'ms:edgeOptions'?: { debuggerAddress?: string } }
      | undefined;
    const debuggerAddress = caps?.['goog:chromeOptions']?.debuggerAddress ?? caps?.['ms:edgeOptions']?.debuggerAddress;

    if (this.instanceOptions(context).captureFrontendLogs) {
      this.warnOnce(
        'captureFrontendLogs',
        'captureFrontendLogs has no effect on macOS and Windows yet. ' +
          'See https://github.com/webdriverio/desktop-mobile/issues/1166',
      );
    }

    if (!debuggerAddress) {
      log.warn(
        'No goog:chromeOptions/ms:edgeOptions debuggerAddress on the capability — cannot attach the CDP bridge. ' +
          'browser.electrobun.* will be unavailable. Was the launcher (native mode) run?',
      );
      return;
    }

    const { host, port } = parseDebuggerAddress(debuggerAddress);
    log.info(`Attaching CDP bridge to ${host}:${port}`);

    const options = this.instanceOptions(context);
    const bridge = new CdpBridge({
      host,
      port,
      timeout: options.cdpConnectionTimeout,
      waitInterval: options.cdpConnectionRetryInterval,
      connectionRetryCount: options.cdpConnectionRetryCount,
      classifyTarget,
    });
    try {
      await bridge.connect();
    } catch (error) {
      // Dump what the endpoint actually exposed so a discovery/classification failure
      // (e.g. a renderer whose /json target shape differs from CEF's) is debuggable from
      // the logs rather than only surfacing as an opaque "no page targets" error.
      try {
        const res = await fetch(`http://${host}:${port}/json`);
        const raw = (await res.json()) as Array<{ type?: string; url?: string; title?: string }>;
        const summary = raw.map((t) => ({ type: t.type, url: t.url, title: t.title }));
        log.warn(`CDP bridge connect failed at ${host}:${port}; raw /json targets: ${JSON.stringify(summary)}`);
      } catch (probeError) {
        log.warn(`CDP bridge connect failed; /json probe also failed: ${errorMessage(probeError)}`);
      }
      throw error;
    }
    this.bridges.push(bridge);

    const mockStore = this.addMockStore(context);
    installApi(browser, bridge, mockStore);

    await syncWebDriverWindow(browser, bridge);

    // The app outlives the session and keeps its mocks, but the new session may start in another window
    this.reloadHandlers.set(browser, async () => {
      await syncWebDriverWindow(browser, bridge);
      await restoreAllMocks(mockStore);
    });
  }

  private async attachW3CInstance(
    browser: WebdriverIO.Browser,
    context: InstanceContext,
    appBinary: string | undefined,
  ): Promise<void> {
    log.info('Installing browser.electrobun.* over W3C WebDriver (WebKitGTK)');
    const evalBridge = createWebDriverEvalBridge(browser);
    const mockStore = this.addMockStore(context);
    const { captureBackendLogs, captureFrontendLogs, frontendLogLevel } = this.instanceOptions(context);
    const drainConsole = captureFrontendLogs ? await installConsoleShim(browser, frontendLogLevel) : undefined;
    if (drainConsole) {
      this.consoleDrains.push(drainConsole);
    }
    if (captureBackendLogs) {
      this.warnOnce(
        'captureBackendLogs',
        'captureBackendLogs has no effect on Linux, where WebKitWebDriver starts the app. ' +
          'See https://github.com/webdriverio/desktop-mobile/issues/1166',
      );
    }
    installApiW3C(browser, evalBridge, mockStore);

    browser.overwriteCommand('reloadSession', async (reloadSession, ...args) => {
      if (drainConsole) {
        await drainWithTimeout(drainConsole);
      }
      // Deleting the old session hangs while the app is running
      if (appBinary) {
        reapW3CApp(appBinary);
      }
      return reloadSession(...args);
    });
    // The driver starts the app again, so the old mocks and the console shim are gone
    this.reloadHandlers.set(browser, async () => {
      mockStore.clear();
      if (captureFrontendLogs) {
        await installConsoleShim(browser, frontendLogLevel);
      }
    });
  }

  private warnOnce(option: string, message: string): void {
    if (!this.warnedOptions.has(option)) {
      this.warnedOptions.add(option);
      log.warn(message);
    }
  }

  private addMockStore(context: InstanceContext): ElectrobunMockStore {
    const store = new ElectrobunMockStore();
    this.mockOwners.push({ name: context.name, store, options: this.instanceOptions(context) });
    return store;
  }

  async onReload(_oldSessionId: string, newSessionId: string): Promise<void> {
    for (const [browser, handleReload] of this.reloadHandlers) {
      if (browser.sessionId === newSessionId) {
        await handleReload();
      }
    }
  }

  async beforeTest(): Promise<void> {
    // Run every configured op so one failure can't skip the others, then report them together.
    const failures: unknown[] = [];
    for (const [option, commandName, op] of MOCK_OPTION_OPS) {
      const targets = this.mockOwners.filter(({ options }) => options[option]);
      if (targets.length === 0) {
        continue;
      }
      try {
        await runOnMockStores(commandName, targets, op);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length > 0) {
      throw failures.length === 1
        ? failures[0]
        : new AggregateError(failures, failures.map((error) => errorMessage(error)).join('; '));
    }
  }

  async after(): Promise<void> {
    // `after` runs before WDIO's deleteSession, so reaping the app here lets that DELETE return fast.
    // closeBridges() first — the console-shim drain needs the session still alive.
    await this.closeBridges();
    for (const binary of this.w3cAppBinaries) {
      reapW3CApp(binary);
    }
    this.w3cAppBinaries = [];
  }

  async afterSession(): Promise<void> {
    await this.after();
  }

  private async closeBridges(): Promise<void> {
    // Bounded and in parallel, so a hung app can't stop after() from killing the Linux app processes.
    await Promise.all(this.consoleDrains.map(drainWithTimeout));
    this.consoleDrains = [];
    for (const bridge of this.bridges) {
      await bridge.close().catch((error: unknown) => {
        log.warn(`Failed to close CDP bridge: ${errorMessage(error)}`);
      });
    }
    this.bridges = [];
    for (const { store } of this.mockOwners) {
      store.clear();
    }
    this.mockOwners = [];
    this.reloadHandlers.clear();
  }
}

async function drainWithTimeout(drain: () => Promise<void>): Promise<void> {
  await runBounded(drain, CONSOLE_DRAIN_TIMEOUT_MS, () =>
    log.warn('Console log drain timed out; the final console output may be missing'),
  ).catch(() => {});
}

/**
 * Kill a WebKitGTK app tree (Linux/W3C only). Without this, WebKitWebDriver can't cleanly close
 * the app's controlled webview and `DELETE /session` hangs ~120s.
 */
function reapW3CApp(binary: string): void {
  if (process.platform !== 'linux') {
    return;
  }
  const bundleRoot = dirname(dirname(binary)); // <bundle>/bin/launcher -> <bundle>
  // Safety: skip a too-generic bundle path (e.g. `/`, `/bin`) that could match unrelated processes.
  if (!bundleRoot.startsWith('/') || bundleRoot.length < 8 || bundleRoot.split('/').filter(Boolean).length < 2) {
    log.warn(`Skipping WebKitGTK app reap: bundle path too generic to match safely (${bundleRoot})`);
    return;
  }
  // `pkill -f` matches the pattern as an unanchored regex over the whole command line, so escape
  // the path's regex metacharacters and anchor with `^…/`. The trailing slash pins the match to
  // the app's own processes (argv0 under `<bundle>/bin/…`) — not a process that mentions the path
  // in a later argument, nor a `<bundle>-x` sibling.
  const pattern = `^${bundleRoot.replace(/[.^$*+?()[\]{}|\\]/g, '\\$&')}/`;
  try {
    execFileSync('pkill', ['-9', '-f', pattern], { stdio: 'ignore' });
    log.debug(`Reaped WebKitGTK app tree under ${bundleRoot}`);
  } catch {
    // pkill exits non-zero when nothing matched — not an error.
  }
}

// Workaround for #877; drop once the multiremote root fans out to every instance. Until
// then, each root method throws an error that points at per-instance access.
function installRootMultiremoteGuard(mrBrowser: WebdriverIO.MultiRemoteBrowser): void {
  const methods: ReadonlyArray<keyof ElectrobunServiceAPI> = [
    'execute',
    'switchWindow',
    'listWindows',
    'mock',
    'isMockFunction',
    'clearAllMocks',
    'resetAllMocks',
    'restoreAllMocks',
    'triggerDeeplink',
  ];
  const guard = {} as Record<string, () => never>;
  for (const method of methods) {
    guard[method] = () => {
      throw new Error(
        `browser.electrobun.${method}() is not available on the multiremote root browser — address ` +
          `each instance individually, e.g. browser.getInstance('<name>').electrobun.${method}(...). ` +
          'Root fan-out is tracked in https://github.com/webdriverio/desktop-mobile/issues/877.',
      );
    };
  }
  (mrBrowser as unknown as { electrobun: ElectrobunServiceAPI }).electrobun = guard as unknown as ElectrobunServiceAPI;
}

const BROWSER_MODE_MESSAGES: Record<keyof ElectrobunServiceAPI, string> = {
  execute: 'browser.electrobun.execute() is not supported in browser mode. Use browser.execute() for frontend code.',
  switchWindow:
    'browser.electrobun.switchWindow() is not supported in browser mode. Multi-window is unavailable in browser mode.',
  listWindows:
    'browser.electrobun.listWindows() is not supported in browser mode. Multi-window is unavailable in browser mode.',
  mock: 'browser.electrobun.mock() is not supported in browser mode.',
  isMockFunction: 'browser.electrobun.isMockFunction() is not supported in browser mode.',
  clearAllMocks: 'browser.electrobun.clearAllMocks() is not supported in browser mode.',
  resetAllMocks: 'browser.electrobun.resetAllMocks() is not supported in browser mode.',
  restoreAllMocks: 'browser.electrobun.restoreAllMocks() is not supported in browser mode.',
  triggerDeeplink: 'browser.electrobun.triggerDeeplink() is not supported in browser mode.',
};

function installBrowserModeApi(browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser): void {
  const rejectWith = (method: keyof ElectrobunServiceAPI) => async (): Promise<never> => {
    throw new Error(BROWSER_MODE_MESSAGES[method]);
  };
  const electrobun: ElectrobunServiceAPI = {
    execute: rejectWith('execute'),
    switchWindow: rejectWith('switchWindow'),
    listWindows: rejectWith('listWindows'),
    mock: rejectWith('mock'),
    isMockFunction: (() => {
      throw new Error(BROWSER_MODE_MESSAGES.isMockFunction);
    }) as unknown as ElectrobunServiceAPI['isMockFunction'],
    clearAllMocks: rejectWith('clearAllMocks'),
    resetAllMocks: rejectWith('resetAllMocks'),
    restoreAllMocks: rejectWith('restoreAllMocks'),
    triggerDeeplink: rejectWith('triggerDeeplink'),
  };
  (browser as unknown as { electrobun: ElectrobunServiceAPI }).electrobun = electrobun;
  log.debug('Installed browser-mode browser.electrobun.* guard');
}

/**
 * Align the WebDriver session window with the CdpBridge's active target. Chromedriver,
 * attaching to the CEF debug port, makes its session window whatever page CEF lists
 * first — often a blank shell (`about:blank`) or the wrong content window when several
 * are open (the fixture opens main + second). The bridge (execute/mock) tracks its own
 * active target, so without this `$()`/`click`/`getText` would drift onto a different
 * window. Call after attach and after every `switchWindow` so element commands and
 * `execute` stay on the same window. Matches the active target by its DevTools ID, then by
 * URL, falling back to the first non-blank window. Best-effort: failures are logged, not fatal.
 */
async function syncWebDriverWindow(browser: WebdriverIO.Browser, bridge: CdpBridge): Promise<void> {
  try {
    const targets = bridge.listTargets();
    const active = targets.find((t) => t.label === bridge.activeLabel) ?? targets[0];
    const handles = await browser.getWindowHandles();
    // Chromedriver and msedgedriver name each window by its DevTools target ID, which survives navigation
    // and tells apart windows that share a URL
    if (active && handles.includes(active.id)) {
      await browser.switchToWindow(active.id);
      return;
    }
    const targetUrl = active?.url;
    const originalHandle = await browser.getWindowHandle().catch(() => undefined);
    let fallback: string | undefined;
    for (const handle of handles) {
      await browser.switchToWindow(handle);
      const url = await browser.getUrl().catch(() => '');
      if (targetUrl && url === targetUrl) {
        return;
      }
      if (!fallback && url && !url.startsWith('about:') && !url.startsWith('chrome')) {
        fallback = handle;
      }
    }
    if (fallback) {
      await browser.switchToWindow(fallback);
      return;
    }
    // No match: don't strand the session on the last handle we probed — restore the
    // caller's original active window so element commands stay where they were.
    if (originalHandle) {
      await browser.switchToWindow(originalHandle).catch(() => {});
    }
    log.warn('No non-blank content window found; element commands may target a blank document.');
  } catch (error) {
    log.warn(`Could not sync the WebDriver window to the active target: ${errorMessage(error)}`);
  }
}

/**
 * Build and install the `browser.electrobun.*` surface backed by `bridge`. The
 * `mockStore` is per-installed-instance so multiremote instances keep separate
 * mock registries.
 */
function installApi(browser: WebdriverIO.Browser, bridge: CdpBridge, mockStore: ElectrobunMockStore): void {
  const resolveStashedNodes = stashedNodeResolver(browser);
  const activeWindow = cdpMockWindow(bridge);
  const electrobun: ElectrobunServiceAPI = {
    execute: <R, A extends unknown[]>(script: Parameters<typeof execute<R, A>>[2], ...args: A): Promise<Awaited<R>> =>
      execute<R, A>(bridge, resolveStashedNodes, script, ...args),
    switchWindow: async (label: string) => {
      await bridge.refresh();
      await bridge.switchTarget(label);
      // Move the WebDriver session window too — $/click must follow the switch, not
      // just execute/mock (which use the bridge's active target).
      await syncWebDriverWindow(browser, bridge);
    },
    listWindows: async () => (await bridge.refresh()).map((target) => target.label),
    mock: (target: string) => mock(target, activeWindow, mockStore),
    isMockFunction: ((targetOrFn: unknown) =>
      isMockFunction(targetOrFn, mockStore)) as ElectrobunServiceAPI['isMockFunction'],
    clearAllMocks: (target?: string) => clearAllMocks(mockStore, target),
    resetAllMocks: (target?: string) => resetAllMocks(mockStore, target),
    restoreAllMocks: (target?: string) => restoreAllMocks(mockStore, target),
    triggerDeeplink: (url: string) => triggerDeeplink(url),
  };
  (browser as unknown as { electrobun: ElectrobunServiceAPI }).electrobun = electrobun;
  log.debug('Installed browser.electrobun.*');
}

function w3cWindowIndex(label: string): number {
  if (label === 'main') {
    return 0;
  }
  const match = /^window-(\d+)$/.exec(label);
  // -1 (not 0) for an unrecognised label so `switchWindow` rejects instead of targeting window 0.
  return match ? Number.parseInt(match[1], 10) : -1;
}

function installApiW3C(
  browser: WebdriverIO.Browser,
  evalBridge: WebDriverEvalBridge,
  mockStore: ElectrobunMockStore,
): void {
  // Safe cast: execute and mock only call `send('Runtime.evaluate', …)`, which WebDriverEvalBridge implements.
  const bridge = evalBridge as unknown as CdpBridge;
  const resolveStashedNodes = stashedNodeResolver(browser);
  const activeWindow = w3cMockWindow(browser, bridge);
  const electrobun: ElectrobunServiceAPI = {
    execute: <R, A extends unknown[]>(script: Parameters<typeof execute<R, A>>[2], ...args: A): Promise<Awaited<R>> =>
      execute<R, A>(bridge, resolveStashedNodes, script, ...args),
    switchWindow: async (label: string) => {
      const index = w3cWindowIndex(label);
      if (index < 0) {
        throw new Error(
          `browser.electrobun.switchWindow("${label}"): unrecognised window label (expected "main" or "window-<n>").`,
        );
      }
      const handles = await browser.getWindowHandles();
      const handle = handles[index];
      if (!handle) {
        throw new Error(
          `browser.electrobun.switchWindow("${label}"): no window at index ${index} (open windows: ${handles.length}).`,
        );
      }
      await browser.switchToWindow(handle);
    },
    listWindows: async () => {
      const handles = await browser.getWindowHandles();
      return handles.map((_, i) => (i === 0 ? 'main' : `window-${i}`));
    },
    mock: (target: string) => mock(target, activeWindow, mockStore),
    isMockFunction: ((targetOrFn: unknown) =>
      isMockFunction(targetOrFn, mockStore)) as ElectrobunServiceAPI['isMockFunction'],
    clearAllMocks: (target?: string) => clearAllMocks(mockStore, target),
    resetAllMocks: (target?: string) => resetAllMocks(mockStore, target),
    restoreAllMocks: (target?: string) => restoreAllMocks(mockStore, target),
    triggerDeeplink: (url: string) => triggerDeeplink(url),
  };
  (browser as unknown as { electrobun: ElectrobunServiceAPI }).electrobun = electrobun;
  log.debug('Installed browser.electrobun.* (W3C/WebKitGTK)');
}
