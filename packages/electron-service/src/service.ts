import type { CdpBridgeOptions } from '@wdio/native-cdp-bridge';
import { forEachInstance, runOnEachInstance } from '@wdio/native-core';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type {
  AbstractFn,
  ElectronFunctionMock,
  ElectronInterface,
  ElectronMock,
  ElectronServiceAPI,
  ElectronServiceGlobalOptions,
  ElectronType,
  ExecuteOpts,
  Result,
  ServiceApiTarget,
} from '@wdio/native-types';
import {
  createLogger,
  errorMessage,
  installMockSyncOverride,
  isMultiremote,
  waitUntilWindowAvailable,
} from '@wdio/native-utils';
import type { Services } from '@wdio/types';
import { SevereServiceError } from 'webdriverio';
import { ElectronCdpBridge, getDebuggerEndpoint } from './bridge.js';
import { clearAllMocks } from './commands/clearAllMocks.js';
import { execute } from './commands/executeCdp.js';
import { getMockOwners, runMockOp, runOnMockOwners } from './commands/forEachMock.js';
import { isMockFunction } from './commands/isMockFunction.js';
import { mock, multiremoteRootError } from './commands/mock.js';
import { mockAll } from './commands/mockAll.js';
import { resetAllMocks } from './commands/resetAllMocks.js';
import { restoreAllMocks } from './commands/restoreAllMocks.js';
import { triggerDeeplink, validateDeeplinkUrl } from './commands/triggerDeeplink.js';
import { CUSTOM_CAPABILITY_NAME } from './constants.js';
import { checkInspectFuse } from './fuses.js';
import { LogCaptureManager, type LogCaptureOptions } from './logCapture.js';
import { createElectronBrowserModeMock } from './mock.js';
import { getMockSyncHooks } from './mockFactory.js';
import mockStore from './mockStore.js';
import { readNativeMocks } from './nativeMockSync.js';
import { ServiceConfig } from './serviceConfig.js';
import { isInternalCommand } from './utils.js';
import { clearPuppeteerSessions, ensureActiveWindowFocus, getActiveWindowHandle, getPuppeteer } from './window.js';

const browserInterceptor = createIpcInterceptor('electron');

const mockUpdateSchedulers = new WeakMap<WebdriverIO.Browser, MockUpdateScheduler>();
const pendingRegistrations = new WeakMap<WebdriverIO.Browser, Map<string, Promise<void>>>();

/**
 * Coalesces mock-update round-trips so N concurrent DOM interactions don't each fire
 * one update per registered mock. At most two batches run at any moment (current +
 * one queued); callers arriving while a batch runs share the queued slot, so N
 * interactions produce <= 2 batches instead of N. Each batch syncs inner (app) mock
 * state to outer (test) mocks over a single CDP round-trip per transport lane. Each
 * lane is retried once (after 50 ms) before failing hard — silent swallow of
 * mock-update errors leaves mock.calls empty, which is harder to diagnose than an
 * AggregateError.
 */
class MockUpdateScheduler {
  #running: Promise<void> | null = null;
  #queued: Promise<void> | null = null;
  readonly #browser: WebdriverIO.Browser;

  constructor(browser: WebdriverIO.Browser) {
    this.#browser = browser;
  }

  schedule(): Promise<void> {
    if (!this.#running) {
      const p = this.#wrapRun(this.#runOnce());
      this.#running = p;
      return p;
    }
    if (!this.#queued) {
      this.#queued = this.#running.catch(() => undefined).then(() => this.#runOnce());
    }
    return this.#queued;
  }

  /**
   * Wrap a batch with an end-of-batch hook that atomically promotes any queued
   * follow-up into the running slot before clearing it. Without this hop, a
   * schedule() call arriving between the original batch settling and the
   * queued chain's #runOnce starting would observe #running=null and spawn a
   * third batch in parallel with the queued one.
   */
  #wrapRun(run: Promise<void>): Promise<void> {
    let wrapped!: Promise<void>;
    wrapped = run.finally(() => {
      if (this.#running !== wrapped) {
        return;
      }
      if (this.#queued) {
        const promoted = this.#queued;
        this.#queued = null;
        // The queued batch's callers hold `promoted` and observe its rejection there.
        // This wrapper is held only by #running and is never awaited externally, so
        // swallow its rejection — otherwise a failing queued batch surfaces as an
        // unhandled rejection (a worker crash under Node's default throw policy).
        const nextRunning = this.#wrapRun(promoted);
        nextRunning.catch(() => undefined);
        this.#running = nextRunning;
      } else {
        this.#running = null;
      }
    });
    return wrapped;
  }

  async #runOnce(): Promise<void> {
    log.debug('updateAllMocks batch start');
    // Only this browser's own mocks: the batch reads their call data from this browser's app.
    const mocks = mockStore.getMocks(this.#browser);
    log.debug(`Found ${mocks.length} mocks to update`);
    if (mocks.length === 0) {
      return;
    }

    // One round trip per lane: native mocks are read over CDP, browser-mode mocks from the page.
    // A mock without sync hooks falls back to its own update().
    const native: Array<[string, ElectronMock]> = [];
    const browserMode: Array<[string, ElectronMock]> = [];
    const legacy: Array<[string, ElectronMock]> = [];
    for (const entry of mocks) {
      const kind = getMockSyncHooks(entry[1])?.accessor.kind;
      if (kind === 'browser') {
        browserMode.push(entry);
      } else if (kind) {
        native.push(entry);
      } else {
        legacy.push(entry);
      }
    }

    // A failed lane is retried once (see tryUpdate) and then throws, as calls left silently empty are harder to
    // diagnose.
    const lanes: Array<{ label: string; run: () => Promise<void> }> = [
      ...(native.length > 0 ? [{ label: 'native', run: () => batchUpdateNativeMocks(this.#browser, native) }] : []),
      ...(browserMode.length > 0
        ? [{ label: 'browser', run: () => batchUpdateBrowserModeMocks(this.#browser, browserMode) }]
        : []),
      ...legacy.map(([mockId, m]) => ({
        label: `legacy:${mockId}`,
        run: async () => {
          log.debug(`Updating legacy mock (no sync hooks): ${mockId}`);
          await m.update?.();
        },
      })),
    ];

    const results = await Promise.allSettled(lanes.map(({ label, run }) => tryUpdate(label, run)));
    const failures = results.flatMap((result, i): Array<{ error: unknown; message: string }> => {
      if (result.status === 'fulfilled') {
        return [];
      }
      if (result.reason instanceof MockReadErrors) {
        return result.reason.errors.map((error) => ({ error, message: error.message }));
      }
      return [{ error: result.reason, message: `${lanes[i].label}: ${errorMessage(result.reason)}` }];
    });
    if (failures.length > 0) {
      throw new AggregateError(
        failures.map((f) => f.error),
        `Mock updates failed: ${failures.map((f) => f.message).join('; ')}`,
      );
    }
    log.debug('All mock updates completed successfully');
  }
}

// Some of a lane's mocks couldn't be read; the others were applied.
class MockReadErrors extends Error {
  constructor(readonly errors: Error[]) {
    super(errors.map((error) => error.message).join('; '));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Run a single mock-update lane, retrying once after 50 ms before letting the failure
// propagate. Module-level so it isn't reallocated per batch — it closes over nothing but the
// module-level log/sleep.
async function tryUpdate(label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (firstError) {
    log.debug(`Mock update lane "${label}" failed, retrying in 50ms:`, firstError);
    await sleep(50);
    await run();
  }
}

async function batchUpdateNativeMocks(
  browser: WebdriverIO.Browser,
  entries: Array<[string, ElectronMock]>,
): Promise<void> {
  const hooked = entries.flatMap(([id, m]) => {
    const hooks = getMockSyncHooks(m);
    return hooks && hooks.accessor.kind !== 'browser' ? [{ id, accessor: hooks.accessor, hooks }] : [];
  });
  const records = await readNativeMocks(
    browser,
    hooked.map(({ id, accessor }) => [id, accessor]),
  );
  const failures: Error[] = [];
  for (const { id, hooks } of hooked) {
    const read = records[id];
    if (!read.ok) {
      failures.push(read.error);
      continue;
    }
    hooks.applyCalls(read.value);
  }
  if (failures.length > 0) {
    throw new MockReadErrors(failures);
  }
}

// Ids and scripts go in as WebDriver args, never spliced into the script source
async function batchUpdateBrowserModeMocks(
  browser: WebdriverIO.Browser,
  entries: Array<[string, ElectronMock]>,
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  const ids = entries.map(([id]) => id);
  const channels = entries.map(([, m]) => {
    const accessor = getMockSyncHooks(m)?.accessor;
    return accessor?.kind === 'browser' ? accessor.channel : '';
  });
  // The script each mock's own update() runs, so both paths serialise errors alike
  const perChannelScripts = channels.map((ch) => browserInterceptor.buildCallDataReadScript(ch));

  const raw = (await browser.execute(
    (innerIds: string[], innerScripts: string[]) => {
      const out: Record<string, unknown> = {};
      for (let i = 0; i < innerScripts.length; i++) {
        try {
          const reader = new Function(`return (${innerScripts[i]});`)() as (...a: unknown[]) => unknown;
          out[innerIds[i]] = reader();
        } catch (e) {
          // Report one channel's failure without losing the others' reads
          out[innerIds[i]] = {
            calls: [],
            results: [],
            invocationCallOrder: [],
            __error: e instanceof Error ? e.message : String(e),
          };
        }
      }
      return out;
    },
    ids,
    perChannelScripts,
  )) as Record<string, unknown> | null;
  const failures: Error[] = [];
  for (const [id, m] of entries) {
    const slice = raw?.[id] as { __error?: string } | undefined;
    if (!slice || slice.__error) {
      const reason = slice?.__error ?? 'the page sent no call data for it';
      failures.push(new Error(`Browser-mode read failed for mock "${id}": ${reason}`));
      continue;
    }
    const parsed = browserInterceptor.parseCallData(slice);
    getMockSyncHooks(m)?.applyCalls(parsed);
  }
  if (failures.length > 0) {
    throw new MockReadErrors(failures);
  }
}

function getMockUpdateScheduler(browser: WebdriverIO.Browser): MockUpdateScheduler {
  let scheduler = mockUpdateSchedulers.get(browser);
  if (!scheduler) {
    scheduler = new MockUpdateScheduler(browser);
    mockUpdateSchedulers.set(browser, scheduler);
  }
  return scheduler;
}

/**
 * Walk a WebdriverIO element's `parent` chain to its owning browser instance
 * (matching `@wdio/utils`'s `getBrowserObject` without a runtime dependency on it).
 */
function resolveElementBrowser(element: unknown, fallback: WebdriverIO.Browser): WebdriverIO.Browser {
  let current = element as { parent?: unknown; browser?: WebdriverIO.Browser } | undefined;
  const seen = new Set<unknown>();
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    if (current.browser) {
      return current.browser;
    }
    if (!current.parent) {
      return current !== element ? (current as WebdriverIO.Browser) : fallback;
    }
    current = current.parent as { parent?: unknown; browser?: WebdriverIO.Browser };
  }
  return fallback;
}

type ElementOverrideFn = (
  this: WebdriverIO.Element,
  originalCommand: (...args: readonly unknown[]) => Promise<unknown>,
  ...args: readonly unknown[]
) => Promise<unknown>;

function getElementOverride(browser: WebdriverIO.Browser, commandName: string): ElementOverrideFn | undefined {
  return (
    browser as unknown as {
      __propertiesObject__?: {
        __elementOverrides__?: { value?: Record<string, ElementOverrideFn | undefined> };
      };
    }
  ).__propertiesObject__?.__elementOverrides__?.value?.[commandName];
}

const log = createLogger('electron-service', 'service');

type ElementCommands = 'click' | 'doubleClick' | 'setValue' | 'clearValue';

interface ElectronInstance {
  name: string;
  browser: WebdriverIO.Browser;
  caps: WebdriverIO.Capabilities;
  options: ElectronServiceGlobalOptions;
}

const MOCK_OPTION_OPS = [
  ['clearMocks', 'clearAllMocks', 'mockClear'],
  ['resetMocks', 'resetAllMocks', 'mockReset'],
  ['restoreMocks', 'restoreAllMocks', 'mockRestore'],
] as const;

export default class ElectronWorkerService extends ServiceConfig implements Services.ServiceInstance {
  #logCaptureManagers: LogCaptureManager[] = [];
  #mode: ElectronServiceGlobalOptions['mode'];

  constructor(
    globalOptions: ElectronServiceGlobalOptions = {},
    capabilities: WebdriverIO.Capabilities,
    _config?: unknown,
  ) {
    super(globalOptions, capabilities);
    this.#mode = this.globalOptions.mode;
  }

  async before(
    capabilities: WebdriverIO.Capabilities,
    _specs: string[],
    instance: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  ): Promise<void> {
    this.browser = instance as WebdriverIO.Browser;

    let stage = 'init';
    try {
      let electronInstances: ElectronInstance[] = [];
      if (isMultiremote(instance)) {
        stage = 'getElectronInstances';
        electronInstances = await this.getElectronInstances(instance, capabilities);
      }
      // The launcher rejects mixed modes, so the first instance's mode is every instance's
      if (electronInstances.length > 0) {
        this.#mode = electronInstances[0].options.mode;
      }
      log.info(
        `before() start — mode=${this.#mode ?? 'binary'} ` +
          `multiremote=${isMultiremote(instance)} ` +
          `instances=${isMultiremote(instance) ? instance.instances.join(',') : 'n/a'}`,
      );

      if (this.#mode === 'browser') {
        stage = 'initBrowserMode';
        await this.initBrowserMode(instance, electronInstances);
        log.info('before() complete (browser mode)');
        return;
      }

      stage = 'initCdpBridge:root';
      log.info('Initialising CDP bridge...');
      const bridge = isMultiremote(this.browser) ? NO_BRIDGE : await initCdpBridge(this.cdpOptions, capabilities);
      const cdpBridge = connectedBridge(bridge);

      // Initialize log capture if enabled
      // Note: Renderer logs work via Puppeteer and don't require CDP bridge
      // Main process logs require CDP bridge
      if (!isMultiremote(instance) && this.shouldCaptureElectronLogs(this.globalOptions)) {
        stage = 'initializeLogCapture:root';
        await this.initializeLogCapture(cdpBridge, this.browser, this.globalOptions);
      }

      /**
       * Add electron API to browser object
       */
      stage = 'getElectronAPI:root';
      this.browser.electron = getElectronAPI.call(this, this.browser, bridge, triggerDeeplink.bind(this));

      const isElectronApiAvailable = (browser: WebdriverIO.Browser, cdpBridge: ElectronCdpBridge | undefined) =>
        browser?.electron && typeof browser.electron.execute === 'function' && cdpBridge !== undefined;

      const hasElectronApi = isElectronApiAvailable(this.browser, cdpBridge);

      // Install command overrides if the electron API is available
      if (hasElectronApi) {
        stage = 'installCommandOverrides';
        this.installCommandOverrides();
      }

      if (isMultiremote(instance)) {
        const mrBrowser = instance;

        // Set up electron API for the root multiremote browser
        let rootBridge = NO_BRIDGE;
        const [firstInstance] = electronInstances;
        if (firstInstance) {
          stage = `initCdpBridge:rootFrom:${firstInstance.name}`;
          rootBridge = await initCdpBridge(this.cdpOptions, firstInstance.caps);
        }

        mrBrowser.electron = (getElectronAPI<'root'>).call(
          this,
          mrBrowser as unknown as WebdriverIO.Browser,
          rootBridge,
          (url: string) => triggerDeeplinkOnEveryInstance(electronInstances, url),
        );

        const instanceApps = electronInstances.flatMap(({ caps }) => caps['goog:chromeOptions']?.binary ?? []);
        const instancesShareApp = new Set(instanceApps).size < instanceApps.length;

        let anyInstanceHasElectronApi = false;
        for (const { name: instance, browser: mrInstance, caps, options } of electronInstances) {
          stage = `initCdpBridge:${instance}`;
          log.info(`Initialising CDP bridge for instance: ${instance}`);
          const mrBridge = await initCdpBridge(this.cdpOptions, caps);
          const mrCdpBridge = connectedBridge(mrBridge);

          if (this.shouldCaptureElectronLogs(options)) {
            stage = `initializeLogCapture:${instance}`;
            await this.initializeLogCapture(mrCdpBridge, mrInstance, options, instance);
          }

          const deeplinkContext = {
            browser: mrInstance,
            globalOptions: options,
            userDataDir: this.extractUserDataDir(caps),
            instancesShareApp,
          };
          mrInstance.electron = getElectronAPI.call(this, mrInstance, mrBridge, triggerDeeplink.bind(deeplinkContext));

          stage = `getPuppeteer:${instance}`;
          const mrPuppeteer = await getPuppeteer(mrInstance);
          stage = `getActiveWindowHandle:${instance}`;
          mrInstance.electron.windowHandle = await getActiveWindowHandle(mrPuppeteer);

          // wait until an Electron BrowserWindow is available
          stage = `waitUntilWindowAvailable:${instance}`;
          await waitUntilWindowAvailable(mrInstance);

          // Check if this specific instance has a functional electron API
          const hasElectronApiForMrInstance = isElectronApiAvailable(mrInstance, mrCdpBridge);

          if (hasElectronApiForMrInstance) {
            anyInstanceHasElectronApi = true;
            stage = `copyOriginalApi:${instance}`;
            await copyOriginalApi(mrInstance);
          }
          log.info(`Instance ${instance} ready`);
        }

        if (anyInstanceHasElectronApi) {
          stage = 'installCommandOverrides:multiremote';
          this.installCommandOverrides(mrBrowser as unknown as WebdriverIO.Browser);
        }
      } else {
        stage = 'getPuppeteer:single';
        const puppeteer = await getPuppeteer(this.browser);
        stage = 'getActiveWindowHandle:single';
        this.browser.electron.windowHandle = await getActiveWindowHandle(puppeteer);

        // wait until an Electron BrowserWindow is available
        stage = 'waitUntilWindowAvailable:single';
        await waitUntilWindowAvailable(this.browser);

        if (hasElectronApi) {
          stage = 'copyOriginalApi:single';
          await copyOriginalApi(this.browser);
        }
      }
      log.info('before() complete');
    } catch (error) {
      log.error(
        `before() failed at stage="${stage}" — mode=${this.#mode ?? 'binary'} ` +
          `multiremote=${isMultiremote(instance)}`,
        error,
      );
      throw error;
    }
  }

  async beforeTest() {
    if (!this.browser) {
      return;
    }
    const targets = await getMockOwners(this.browser);
    // Run every configured op so one failure can't skip the others, then report them together.
    const failures: unknown[] = [];
    for (const [option, commandName, op] of MOCK_OPTION_OPS) {
      const enabled = targets.filter(({ caps }) => this.instanceOptions(caps)[option]);
      if (enabled.length === 0) {
        continue;
      }
      try {
        await runOnMockOwners(commandName, enabled, (owner) => runMockOp(owner, op));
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

  async beforeCommand(commandName: string, args: unknown[]) {
    if (this.#mode === 'browser') {
      return;
    }
    const excludeCommands = ['getWindowHandle', 'getWindowHandles', 'switchToWindow', 'execute'];
    if (!this.browser || excludeCommands.includes(commandName) || isInternalCommand(args)) {
      return;
    }
    await ensureActiveWindowFocus(this.browser, commandName);
  }

  after() {
    for (const logCaptureManager of this.#logCaptureManagers) {
      logCaptureManager.stopCapture();
    }
    this.#logCaptureManagers = [];
    clearPuppeteerSessions();
  }

  async afterSession() {
    mockStore.clear();
  }

  /**
   * Initialize browser-only mode: navigate to dev server, inject IPC layer, expose API.
   *
   * Timing note: the IPC interceptor is injected after browser.url() resolves
   * (i.e. after readyState === "complete"). Any ipcRenderer.invoke() calls the app
   * makes during module init or onload handlers will run against the real surface and
   * be missed by mocks. If your app does this, use a Vite plugin to import the
   * injection script as a top-level module in your dev build.
   */
  private async initBrowserMode(
    browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
    electronInstances: ElectronInstance[],
  ): Promise<void> {
    log.debug('Initialising Electron browser mode');
    const injectionScript = browserInterceptor.buildBrowserIpcInjectionScript();

    if (isMultiremote(browser)) {
      (browser as unknown as Record<string, boolean>).__wdioElectronBrowserMode__ = true;

      for (const { name: instanceName, browser: instance, options } of electronInstances) {
        if (!options.devServerUrl) {
          throw new SevereServiceError(
            `devServerUrl is required for browser mode but was not set for multiremote instance "${instanceName}"`,
          );
        }

        await instance.url(options.devServerUrl);
        await instance.execute(injectionScript);
        (instance as unknown as Record<string, boolean>).__wdioElectronBrowserMode__ = true;
        instance.electron = this.getElectronBrowserModeAPI(instance);
      }

      // WDIO's multiremote overwriteCommand wrapper forwards the call to origOverwriteCommand
      // with all per-instance browsers as the `instances` argument. The underlying implementation
      // then registers the override on every instance's __elementOverrides__ directly, so both
      // mrBrowser.$('btn').click() and mrBrowser.getInstance('a').$('btn').click() go through
      // the override. Calling it on each instance separately would double-wrap element commands.
      browser.electron = this.getElectronBrowserModeAPI<'root'>(browser);
      this.patchBrowserUrl(browser, injectionScript);
      this.installCommandOverrides(browser as unknown as WebdriverIO.Browser);
    } else {
      const devServerUrl = this.globalOptions.devServerUrl;
      if (!devServerUrl) {
        throw new SevereServiceError('devServerUrl is required for browser mode but was not set');
      }
      await browser.url(devServerUrl);
      await browser.execute(injectionScript);
      (browser as unknown as Record<string, boolean>).__wdioElectronBrowserMode__ = true;
      browser.electron = this.getElectronBrowserModeAPI(browser);
      this.patchBrowserUrl(browser, injectionScript);
      this.installCommandOverrides();
    }
    log.debug('Electron browser mode initialised');
  }

  /**
   * Override browser.url() so the IPC injection script is re-applied after every
   * navigation. A page load wipes window state, losing __wdio_mocks__ and the
   * ipcRenderer patch.
   *
   * Uses overwriteCommand rather than reassigning browser.url, which is a
   * read-only command property on webdriverio (>=9.27) — direct assignment throws
   * "Cannot assign to read only property 'url'". For multiremote the override
   * registers across all instances; the __wdioElectronBrowserMode__ guard skips
   * sessions not in Electron browser mode, and re-injection runs on the session
   * the navigation fired on (`this`).
   */
  private patchBrowserUrl(
    browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
    injectionScript: string,
  ): void {
    browser.overwriteCommand('url', async function (
      this: WebdriverIO.Browser,
      originalUrl: (href?: string) => Promise<string | undefined>,
      href?: string,
    ): Promise<string | undefined> {
      const result = await Reflect.apply(originalUrl, this, [href]);
      if (href !== undefined && (this as unknown as Record<string, boolean>).__wdioElectronBrowserMode__) {
        try {
          await this.execute(injectionScript);
        } catch (error) {
          log.warn('Failed to re-inject IPC script after navigation:', error);
          throw error;
        }
      }
      return result;
    } as Parameters<typeof browser.overwriteCommand>[1]);
  }

  /**
   * Build the browser.electron API surface for browser mode.
   * execute(), mockAll(), and triggerDeeplink() throw — they require the Electron
   * main process which does not exist in browser mode.
   */
  private getElectronBrowserModeAPI<Target extends ServiceApiTarget = 'instance'>(
    browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  ): ElectronServiceAPI<Target> {
    const isRootMultiremote = isMultiremote(browser);
    return {
      mock: async (channel: string, funcName?: string): Promise<ElectronFunctionMock> => {
        if (isRootMultiremote) {
          throw multiremoteRootError('mock', `'${channel}'`);
        }
        if (funcName !== undefined) {
          throw new Error(
            'browser.electron.mock(apiName, funcName) is not supported in browser mode. ' +
              `Use browser.electron.mock('${channel}') to mock the IPC channel directly.`,
          );
        }
        let existing: ElectronFunctionMock | undefined;
        try {
          existing = mockStore.getMock(browser, `electron.${channel}`);
        } catch (e) {
          if (!(e instanceof Error && e.message.startsWith('No mock registered for'))) {
            throw e;
          }
        }
        if (!existing) {
          const newMock = await createElectronBrowserModeMock(channel, browser);
          mockStore.setMock(browser, newMock);
          return newMock;
        }
        // As in native mode, mock() resets an existing mock. Concurrent calls share one liveness check,
        // re-registration and reset.
        let inflight = pendingRegistrations.get(browser);
        if (!inflight) {
          inflight = new Map();
          pendingRegistrations.set(browser, inflight);
        }
        let registration = inflight.get(channel);
        if (!registration) {
          const target = existing;
          const run = (async () => {
            const isLive = (await browser.execute(
              `return !!(window.__wdio_mocks__ && typeof window.__wdio_mocks__[${JSON.stringify(channel)}] === 'function')`,
            )) as boolean;
            if (!isLive) {
              await browser.execute(`return (${browserInterceptor.buildRegistrationScript(channel)})()`);
            }
            await target.mockReset();
          })();
          registration = run.finally(() => {
            if (inflight.get(channel) === registration) {
              inflight.delete(channel);
            }
          });
          inflight.set(channel, registration);
        }
        await registration;
        return existing;
      },
      mockAll: async () => {
        throw new Error(
          'browser.electron.mockAll() is not supported in browser mode. ' +
            "Use browser.electron.mock('channel') to mock individual IPC channels.",
        );
      },
      execute: async () => {
        throw new Error(
          'browser.electron.execute() is not supported in browser mode. ' +
            'Use browser.execute() for renderer code or browser.electron.mock() to intercept IPC.',
        );
      },
      clearAllMocks: async (target?: string) => clearAllMocks.call({ browser }, target),
      resetAllMocks: async (target?: string) => resetAllMocks.call({ browser }, target),
      restoreAllMocks: async (target?: string) => restoreAllMocks.call({ browser }, target),
      isMockFunction: ((targetOrFn: unknown) => {
        if (typeof targetOrFn === 'string') {
          return isMockTargetInScope(browser, targetOrFn, false);
        }
        return isMockFunction.call(this, targetOrFn);
      }) as ElectronServiceAPI['isMockFunction'],
      triggerDeeplink: async () => {
        throw new Error('browser.electron.triggerDeeplink() is not supported in browser mode.');
      },
      emitEvent: async (channel: string, ...args: unknown[]): Promise<void> => {
        if (isRootMultiremote) {
          throw new Error(
            'browser.electron.emitEvent() on the root multiremote browser is not supported in browser mode. ' +
              `Call it on a specific instance instead: mrBrowser.getInstance('name').electron.emitEvent('${channel}', ...)`,
          );
        }
        await (browser.execute as (fn: (...a: unknown[]) => unknown, ...a: unknown[]) => Promise<unknown>)(
          (...inner: unknown[]) => {
            const [c, a] = inner as [string, unknown[]];
            const w = window as unknown as {
              __wdio_emit_electron_event__?: (channel: string, ...args: unknown[]) => void;
            };
            if (!w.__wdio_emit_electron_event__) {
              throw new Error('Electron event registry not initialised — is browser mode active?');
            }
            w.__wdio_emit_electron_event__(c, ...a);
          },
          channel,
          args,
        );
        await getMockUpdateScheduler(browser).schedule();
      },
    } as unknown as ElectronServiceAPI<Target>;
  }

  /**
   * Install command overrides to trigger mock updates after DOM interactions
   */
  private installCommandOverrides(targetBrowser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser) {
    const commandsToOverride = ['click', 'doubleClick', 'setValue', 'clearValue'];
    commandsToOverride.forEach((commandName) => {
      this.overrideElementCommand(commandName as ElementCommands, targetBrowser);
    });
  }

  /**
   * Override an element-level command to add mock update after execution
   */
  private overrideElementCommand(
    commandName: ElementCommands,
    targetBrowser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  ) {
    const browser = (targetBrowser ?? this.browser) as WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
    try {
      // In multiremote, the override is registered on the root but fires per
      // instance. WebdriverIO elements point at their owning browser through
      // `element.parent` (nested elements walk up to a Browser or a
      // BrowsingContext with `.browser`). Route through that browser's
      // scheduler so per-instance mock keys match; otherwise the root
      // scheduler filters everything out.
      if (isMultiremote(browser)) {
        // Multiremote roots do not carry __elementOverrides__, while root
        // overwriteCommand propagates into every instance's __elementOverrides__.
        // Capture each instance's existing override before replacing it so user
        // overrides stay chained as the outer wrapper.
        const existingOverrides = new WeakMap<WebdriverIO.Browser, ElementOverrideFn>();
        if (Array.isArray(browser.instances) && typeof browser.getInstance === 'function') {
          for (const instanceName of browser.instances) {
            const instanceBrowser = browser.getInstance(instanceName) as WebdriverIO.Browser | undefined;
            const existing = instanceBrowser ? getElementOverride(instanceBrowser, commandName) : undefined;
            if (instanceBrowser && existing) {
              existingOverrides.set(instanceBrowser, existing);
            }
          }
        }

        const override = async function (
          this: WebdriverIO.Element,
          originalCommand: (...args: readonly unknown[]) => Promise<unknown>,
          ...args: readonly unknown[]
        ): Promise<unknown> {
          const ownerBrowser = resolveElementBrowser(this, browser as unknown as WebdriverIO.Browser);
          const existing = existingOverrides.get(ownerBrowser);
          const serviceCommand = async (...innerArgs: readonly unknown[]): Promise<unknown> => {
            const result = await Reflect.apply(originalCommand, this, innerArgs);
            await getMockUpdateScheduler(ownerBrowser).schedule();
            return result;
          };

          return existing ? existing.apply(this, [serviceCommand, ...args]) : serviceCommand(...args);
        } as Parameters<WebdriverIO.Browser['overwriteCommand']>[1];

        const overwriteCommand = browser.overwriteCommand as unknown as (
          name: string,
          fn: typeof override,
          options: { attachToElement: true },
        ) => void;
        overwriteCommand.call(browser, commandName, override, { attachToElement: true });
        return;
      }

      installMockSyncOverride(browser, commandName, (element) => {
        const ownerBrowser = resolveElementBrowser(element, browser);
        return getMockUpdateScheduler(ownerBrowser).schedule();
      });
    } catch (error) {
      log.warn(`Failed to override element command '${commandName}':`, error);
    }
  }

  private async getElectronInstances(
    browser: WebdriverIO.MultiRemoteBrowser,
    capabilities: WebdriverIO.Capabilities,
  ): Promise<ElectronInstance[]> {
    const instances: ElectronInstance[] = [];
    await forEachInstance(
      browser,
      (instance, { name, caps }) => {
        if (name !== undefined && caps?.[CUSTOM_CAPABILITY_NAME]) {
          instances.push({ name, browser: instance, caps, options: this.instanceOptions(caps) });
        }
      },
      capabilities,
    );
    return instances;
  }

  /**
   * Check if Electron log capture is enabled
   */
  private shouldCaptureElectronLogs(options: ElectronServiceGlobalOptions): boolean {
    return !!(options.captureMainProcessLogs || options.captureRendererLogs);
  }

  /**
   * Initialize log capture for Electron processes
   * Main process logs require CDP bridge; renderer logs use Puppeteer independently
   */
  private async initializeLogCapture(
    cdpBridge: ElectronCdpBridge | undefined,
    browser: WebdriverIO.Browser,
    options: ElectronServiceGlobalOptions,
    instanceId?: string,
  ): Promise<void> {
    try {
      const logOptions: LogCaptureOptions = {
        captureMainProcessLogs: options.captureMainProcessLogs ?? false,
        captureRendererLogs: options.captureRendererLogs ?? false,
        mainProcessLogLevel: options.mainProcessLogLevel ?? 'info',
        rendererLogLevel: options.rendererLogLevel ?? 'info',
        logDir: options.logDir,
      };

      const logCaptureManager = new LogCaptureManager();
      this.#logCaptureManagers.push(logCaptureManager);

      // Main process logs require CDP bridge
      if (logOptions.captureMainProcessLogs) {
        if (cdpBridge) {
          await logCaptureManager.captureMainProcessLogs(cdpBridge, logOptions, instanceId);
        } else {
          log.warn('Main process log capture requested but the CDP bridge is unavailable.');
        }
      }

      // Renderer logs use Puppeteer and work independently of CDP bridge
      if (logOptions.captureRendererLogs) {
        const puppeteerBrowser = await getPuppeteer(browser);
        await logCaptureManager.captureRendererLogs(puppeteerBrowser, logOptions, instanceId);
      }
    } catch (error) {
      log.warn('Failed to initialize log capture:', error);
    }
  }
}

// A disabled fuse is not an error: the session runs without the bridge.
type CdpBridgeResult = Result<ElectronCdpBridge | undefined, Error>;

const NO_BRIDGE: CdpBridgeResult = { ok: true, value: undefined };

const connectedBridge = (result: CdpBridgeResult) => (result.ok ? result.value : undefined);

// WebdriverIO only logs a before() hook that throws and runs the spec anyway, so a
// failed connection is returned for the API stub to report.
async function initCdpBridge(
  cdpOptions: CdpBridgeOptions,
  capabilities: WebdriverIO.Capabilities,
): Promise<CdpBridgeResult> {
  // Check if the Electron binary has the necessary fuse enabled
  const binaryPath = capabilities['goog:chromeOptions']?.binary;
  if (binaryPath && typeof binaryPath === 'string') {
    const fuseCheck = await checkInspectFuse(binaryPath);

    // Fuse disabled: the API stub explains why.
    if (!fuseCheck.canUseCdpBridge) {
      return NO_BRIDGE;
    }

    if (fuseCheck.error) {
      log.warn(fuseCheck.error);
    }
  }

  try {
    const options = Object.assign({}, cdpOptions, getDebuggerEndpoint(capabilities));
    const cdpBridge = new ElectronCdpBridge(options);
    await cdpBridge.connect();
    return { ok: true, value: cdpBridge };
  } catch (error) {
    const cause = error instanceof Error ? error : new Error(String(error));
    log.error(`CDP bridge could not connect to the main process, API is disabled: ${cause.message}`);
    return { ok: false, error: cause };
  }
}

const copyOriginalApi = async (browser: WebdriverIO.Browser) => {
  await browser.electron.execute<void, [ExecuteOpts]>(
    async (electron) => {
      const { copy: fastCopy } = await import('fast-copy');
      globalThis.originalApi = {} as unknown as Record<ElectronInterface, ElectronType[ElectronInterface]>;
      for (const api in electron) {
        const apiName = api as keyof ElectronType;
        globalThis.originalApi[apiName] = {} as ElectronType[ElectronInterface];
        for (const apiElement in electron[apiName]) {
          const apiElementName = apiElement as keyof ElectronType[ElectronInterface];
          globalThis.originalApi[apiName][apiElementName] = fastCopy(electron[apiName][apiElementName]);
        }
      }
    },
    { internal: true },
  );
};

async function triggerDeeplinkOnEveryInstance(instances: ElectronInstance[], url: string): Promise<void> {
  validateDeeplinkUrl(url);
  for (const { name, browser } of instances) {
    try {
      await browser.electron.triggerDeeplink(url);
    } catch (error) {
      throw new Error(`triggerDeeplink failed on ${name}: ${errorMessage(error)}`, { cause: error });
    }
  }
}

// emitEvent serializes this to run in the app's main process, so it can use only `electron` and its arguments.
function sendToFocusedWindow(electron: typeof Electron.CrossProcessExports, ...inner: unknown[]): void {
  const [channel, args] = inner as [string, unknown[]];
  const win = electron.BrowserWindow.getFocusedWindow() ?? electron.BrowserWindow.getAllWindows()[0];
  if (!win) {
    throw new Error('emitEvent: no BrowserWindow available to receive event');
  }
  win.webContents.send(channel, ...args);
}

function getElectronAPI<Target extends ServiceApiTarget = 'instance'>(
  this: ServiceConfig,
  browser: WebdriverIO.Browser,
  bridge: CdpBridgeResult,
  deeplink: (url: string) => Promise<void>,
) {
  const cdpBridge = connectedBridge(bridge);
  const disabledApiFunc = () => {
    if (!bridge.ok) {
      throw new Error(`CDP bridge could not connect to the main process, API is disabled: ${bridge.error.message}`, {
        cause: bridge.error,
      });
    }
    log.warn('CDP bridge is not available, API is disabled');
    log.warn('The EnableNodeCliInspectArguments fuse is disabled, so the Node inspector cannot start.');
    log.warn('To enable the CDP bridge, ensure this fuse is enabled in your test builds.');
    log.warn('See: https://www.electronjs.org/docs/latest/tutorial/fuses#nodecliinspect');
    throw new Error('CDP bridge is not available, API is disabled');
  };

  // Helper to get the bound implementation or disabled func
  const getMethod = (impl: (...args: never[]) => unknown, requiresCdp = true) => {
    return !cdpBridge && requiresCdp ? disabledApiFunc : impl;
  };

  // Bound to this browser, not the service, so each multiremote instance has its own mocks
  const mockContext = { browser };
  const isRoot = isMultiremote(browser);

  return {
    clearAllMocks: getMethod((target?: string) => clearAllMocks.call(mockContext, target)),
    execute: getMethod((script: string | AbstractFn, ...args: unknown[]) =>
      execute.apply(this, [browser, cdpBridge as ElectronCdpBridge, script, ...args]),
    ),
    isMockFunction: getMethod((targetOrFn: unknown) => {
      if (typeof targetOrFn === 'string') {
        return isMockTargetInScope(browser, targetOrFn, true);
      }
      return isMockFunction.call(this, targetOrFn);
    }, false),
    // On the root these only throw, so they don't need CDP
    mock: getMethod((apiName: string, funcName?: string) => mock.call(mockContext, apiName, funcName), !isRoot),
    mockAll: getMethod((apiName: string) => mockAll.call(mockContext, apiName), !isRoot),
    resetAllMocks: getMethod((target?: string) => resetAllMocks.call(mockContext, target)),
    restoreAllMocks: getMethod((target?: string) => restoreAllMocks.call(mockContext, target)),
    triggerDeeplink: getMethod(deeplink, false), // doesn't require CDP
    emitEvent: getMethod(async (channel: string, ...args: unknown[]): Promise<void> => {
      if (isMultiremote(browser)) {
        await runOnEachInstance(browser, `emitEvent('${channel}')`, (instance) =>
          instance.electron.execute(sendToFocusedWindow, channel, args),
        );
      } else {
        await execute.apply(this, [browser, cdpBridge as ElectronCdpBridge, sendToFocusedWindow, channel, args]);
      }
      // webContents.send doesn't wait for the renderer. A no-op script's round trip lets its ipcRenderer.on
      // listeners, and any mocked IPC calls they make, run before the mocks sync.
      await browser.execute(() => undefined);
      await getMockUpdateScheduler(browser).schedule();
    }),
  } as unknown as ElectronServiceAPI<Target>;
}

function getMocksInScope(
  browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
): [string, ElectronFunctionMock][] {
  if (!isMultiremote(browser)) {
    return mockStore.getMocks(browser);
  }
  const mocks: [string, ElectronFunctionMock][] = [];
  for (const name of browser.instances ?? []) {
    const instance = browser.getInstance?.(name);
    if (instance) {
      mocks.push(...mockStore.getMocks(instance));
    }
  }
  mocks.push(...mockStore.getMocks(browser));
  return mocks;
}

function isMockTargetInScope(
  browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  target: string,
  includeClassMocks: boolean,
): boolean {
  const directId = `electron.${target}`;
  const classConstructorId = `electron.${target}.__constructor`;
  return getMocksInScope(browser).some(
    ([mockId]) => mockId === directId || (includeClassMocks && mockId === classConstructorId),
  );
}
