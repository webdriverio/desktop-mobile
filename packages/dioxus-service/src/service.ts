import {
  clearBrowserPreloadState,
  forEachInstance,
  hasBrowserIpcPreload,
  patchBrowserPreloadNavigationCommands,
  prepareBrowserPreloadForNavigation,
  registerBrowserIpcPreload,
  requireInstance,
  runOnEachInstance,
} from '@wdio/native-core';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusMock, DioxusServiceAPI } from '@wdio/native-types';
import { createLogger, errorMessage, isMultiremote } from '@wdio/native-utils';

import {
  clearAllMocks,
  getMockOwners,
  isMockFunction,
  resetAllMocks,
  restoreAllMocks,
  runOnMockOwners,
} from './commands/allMocks.js';
import { execute, markAsEmbedded } from './commands/execute.js';
import { mock } from './commands/mock.js';
import { triggerDeeplink } from './commands/triggerDeeplink.js';
import mockStore, { type MockOwner } from './mockStore.js';
import { mergeOptions } from './serviceConfig.js';
import type { DioxusCapabilities, DioxusServiceOptions } from './types.js';
import { clearWindowState, listWindowLabels, switchWindowByLabel } from './window.js';

const log = createLogger('dioxus-service', 'service');
const interceptor = createIpcInterceptor('dioxus');

const MOCK_OPTION_OPS = [
  ['clearMocks', 'clearAllMocks', 'mockClear'],
  ['resetMocks', 'resetAllMocks', 'mockReset'],
  ['restoreMocks', 'restoreAllMocks', 'mockRestore'],
] as const;

export default class DioxusWorkerService {
  private browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
  private devServerUrl?: string;
  private browserMode: boolean;
  private capabilities: unknown;
  private options: DioxusServiceOptions;
  private instancesShareApp = false;

  constructor(_options: DioxusServiceOptions, _capabilities: unknown) {
    const capOptions = (_capabilities as { 'wdio:dioxusServiceOptions'?: DioxusServiceOptions })[
      'wdio:dioxusServiceOptions'
    ];
    // In multiremote, the launcher's mode: 'browser' is in each instance's capabilities, not the top level.
    const browserModeOptions =
      capOptions ??
      Object.values(_capabilities as Record<string, { capabilities?: DioxusCapabilities } | undefined>)
        .map((entry) => entry?.capabilities?.['wdio:dioxusServiceOptions'])
        .find((instanceOptions) => instanceOptions?.mode === 'browser');
    this.devServerUrl = capOptions?.devServerUrl ?? _options.devServerUrl;
    this.browserMode = (browserModeOptions?.mode ?? _options.mode) === 'browser';
    this.capabilities = _capabilities;
    this.options = mergeOptions(_options, capOptions);
    log.debug('DioxusWorkerService initialised');
  }

  async before(
    _capabilities: unknown,
    _specs: string[],
    browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  ): Promise<void> {
    log.info(
      `before() start — mode=${this.browserMode ? 'browser' : 'native'} ` +
        `multiremote=${isMultiremote(browser)} ` +
        `instances=${isMultiremote(browser) ? (browser as WebdriverIO.MultiRemoteBrowser).instances.join(',') : 'n/a'}`,
    );
    this.browser = browser;

    let stage = 'init';
    try {
      if (this.browserMode) {
        stage = 'initBrowserMode';
        await this.initBrowserMode(browser as WebdriverIO.Browser);
        log.info('before() complete (browser mode)');
        return;
      }

      if (isMultiremote(browser)) {
        log.info(`Initializing ${browser.instances.length} multiremote instances`);
        stage = 'addDioxusApi:root';
        this.addDioxusApi(browser as unknown as WebdriverIO.Browser);
      }
      const instanceApps: string[] = [];
      await forEachInstance(
        browser,
        async (instance, { name, caps }) => {
          if (name !== undefined) {
            log.info(`Injecting spy + installing dioxus API on instance: ${name}`);
            const app =
              (caps as DioxusCapabilities | undefined)?.['dioxus:options']?.application ??
              this.instanceOptions(caps).appBinaryPath;
            if (app) {
              instanceApps.push(app);
            }
          }
          const embedded = this.isEmbedded(caps);
          stage = `injectSpy:${name ?? 'single'}`;
          await this.injectSpy(instance, embedded);
          stage = `addDioxusApi:${name ?? 'single'}`;
          this.addDioxusApi(instance, embedded);
        },
        this.capabilities,
      );
      this.instancesShareApp = new Set(instanceApps).size < instanceApps.length;
      log.info('before() complete');
    } catch (error) {
      log.error(
        `before() failed at stage="${stage}" — mode=${this.browserMode ? 'browser' : 'native'} ` +
          `multiremote=${isMultiremote(browser)}`,
        error,
      );
      throw error;
    }
  }

  async beforeTest(_test: unknown, _context: unknown): Promise<void> {
    if (!this.browser) {
      return;
    }
    const targets = await getMockOwners(this.browser, this.capabilities);
    // Run every configured op so one failure can't skip the others, then report them together.
    const failures: unknown[] = [];
    for (const [option, commandName, op] of MOCK_OPTION_OPS) {
      const enabled = targets.filter((target) => this.instanceOptions(target.caps)[option]);
      if (enabled.length === 0) {
        continue;
      }
      try {
        await runOnMockOwners(commandName, enabled, op);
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

  // A multiremote worker's capabilities are the whole record, so each instance's options come from its own caps
  private instanceOptions(instanceCaps?: WebdriverIO.Capabilities): DioxusServiceOptions {
    return mergeOptions(this.options, (instanceCaps as DioxusCapabilities | undefined)?.['wdio:dioxusServiceOptions']);
  }

  private isEmbedded(instanceCaps?: WebdriverIO.Capabilities): boolean {
    return (this.instanceOptions(instanceCaps).driverProvider ?? 'embedded') === 'embedded';
  }

  async after(): Promise<void> {
    log.debug('DioxusWorkerService.after — clearing window cache');
    clearWindowState();
  }

  async afterSession(): Promise<void> {
    log.debug('DioxusWorkerService.afterSession — clearing mock and window state');
    mockStore.clear();
    clearBrowserPreloadState(this.browser);
    clearWindowState();
  }

  private addDioxusApi(browser: WebdriverIO.Browser, embedded = this.isEmbedded()): void {
    if (embedded) {
      markAsEmbedded(browser);
    }
    const dioxus: DioxusServiceAPI = {
      execute: async <R, A extends unknown[]>(
        script: Parameters<typeof execute<R, A>>[1],
        ...args: A
      ): Promise<Awaited<R>> => {
        if (this.browserMode) {
          throw new Error(
            'browser.dioxus.execute() is not supported in browser mode. Use browser.execute() for frontend code or browser.dioxus.mock() to intercept Dioxus commands.',
          );
        }
        return execute<R, A>(browser, script, ...args);
      },
      mock: (command: string) => mock(command, browser, this.browserMode),
      clearAllMocks: (target?: string) => clearAllMocks(browser, target),
      resetAllMocks: (target?: string) => resetAllMocks(browser, target),
      restoreAllMocks: (target?: string) => restoreAllMocks(browser, target),
      isMockFunction: ((commandOrFn: unknown) => {
        if (typeof commandOrFn === 'string') {
          return getMocksInScope(browser).some(([mockId]) => mockId === `dioxus.${commandOrFn}`);
        }
        return isMockFunction(commandOrFn);
      }) as DioxusServiceAPI['isMockFunction'],
      switchWindow: async (label: string) => {
        if (this.browserMode) {
          throw new Error(
            'browser.dioxus.switchWindow() is not supported in browser mode. Multi-window is unavailable in browser mode.',
          );
        }
        if (!isMultiremote(browser)) {
          return switchWindowByLabel(browser, label);
        }
        await runOnEachInstance(asRoot(browser), `switchWindow('${label}')`, (instance) =>
          switchWindowByLabel(instance, label),
        );
      },
      listWindows: async () => {
        if (this.browserMode) {
          throw new Error(
            'browser.dioxus.listWindows() is not supported in browser mode. Multi-window is unavailable in browser mode.',
          );
        }
        if (!isMultiremote(browser)) {
          return listWindowLabels(browser);
        }
        return (await runOnEachInstance(asRoot(browser), 'listWindows', listWindowLabels)) as unknown as string[];
      },
      triggerDeeplink: async (url: string) => {
        if (this.browserMode) {
          throw new Error('browser.dioxus.triggerDeeplink() is not supported in browser mode.');
        }
        return triggerDeeplink(url, { instancesShareApp: this.instancesShareApp });
      },
    };
    (browser as unknown as { dioxus: DioxusServiceAPI }).dioxus = dioxus;
  }

  private async initBrowserMode(browser: WebdriverIO.Browser): Promise<void> {
    const targets: Array<{ instance: WebdriverIO.Browser; devServerUrl: string }> = [];
    await forEachInstance(
      browser,
      (instance, { name, caps }) => {
        const devServerUrl =
          (caps as DioxusCapabilities | undefined)?.['wdio:dioxusServiceOptions']?.devServerUrl ?? this.devServerUrl;
        if (!devServerUrl) {
          throw new Error(
            `devServerUrl is required for browser mode but was not set${name === undefined ? '' : ` for multiremote instance "${name}"`}`,
          );
        }
        targets.push({ instance, devServerUrl });
      },
      this.capabilities,
    );
    const injectionScript = interceptor.buildBrowserIpcInjectionScript();
    for (const { instance } of targets) {
      await registerBrowserIpcPreload(instance, injectionScript);
    }

    for (const { instance, devServerUrl } of targets) {
      log.debug(`Browser mode: navigating to ${devServerUrl}`);
      await instance.url(devServerUrl);
      await this.injectSpy(instance);
    }

    // Re-inject the spy after every navigation on classic (non-BiDi) sessions so the mock
    // infrastructure survives page loads. When a BiDi preload is active, it re-runs the
    // interceptor and current mocks before page scripts on every navigation, so post-load
    // re-injection is skipped. Uses overwriteCommand rather than reassigning browser.url,
    // which is a read-only command property on webdriverio (>=9.27) — direct assignment
    // throws "Cannot assign to read only property 'url'".
    const injectSpy = this.injectSpy.bind(this);
    browser.overwriteCommand('url', async function (
      this: WebdriverIO.Browser,
      originalUrl: (u?: string) => Promise<unknown>,
      url?: string,
    ): Promise<unknown> {
      if (url !== undefined && hasBrowserIpcPreload(this)) {
        await prepareBrowserPreloadForNavigation(this);
      }
      const result = await Reflect.apply(originalUrl, this, [url]);
      if (url !== undefined && !hasBrowserIpcPreload(this)) {
        await injectSpy(this).catch((err) => {
          log.warn('Failed to re-inject spy after navigation:', err);
        });
      }
      return result;
    } as Parameters<typeof browser.overwriteCommand>[1]);
    patchBrowserPreloadNavigationCommands(browser, () => true);

    this.addDioxusApi(browser);
    if (isMultiremote(browser)) {
      const mrBrowser = browser as unknown as WebdriverIO.MultiRemoteBrowser;
      for (const instanceName of mrBrowser.instances) {
        this.addDioxusApi(requireInstance(mrBrowser, instanceName));
      }
    }
  }

  private async injectSpy(browser: WebdriverIO.Browser, embedded = this.isEmbedded()): Promise<void> {
    try {
      await browser.execute(interceptor.buildBrowserIpcInjectionScript());
      log.debug('Injected @wdio/native-spy setup + wdio:// invoke patch');
    } catch (err) {
      log.warn(
        'Failed to inject mock-spy infrastructure; browser.dioxus.mock() calls will fail. ' +
          'In native mode: is wdio_dioxus::install() wired into the Dioxus app? Underlying error:',
        err,
      );
    }
    if (embedded) {
      await this.clearStaleMocks(browser);
    }
  }

  // Clear mocks left registered by previous sessions.
  private async clearStaleMocks(browser: WebdriverIO.Browser): Promise<void> {
    try {
      await browser.execute(function clearStaleMocks() {
        const page = globalThis as { __wdio_mocks__?: Record<string, unknown> };
        if (page.__wdio_mocks__) {
          page.__wdio_mocks__ = {};
        }
      });
      log.debug('Cleared stale mocks at session start');
    } catch (err) {
      log.warn('Failed to clear stale mocks at session start:', err);
    }
  }
}

function asRoot(browser: WebdriverIO.Browser): WebdriverIO.MultiRemoteBrowser {
  return browser as unknown as WebdriverIO.MultiRemoteBrowser;
}

// A multiremote root's commands reach every instance, so it sees every instance's mocks.
function getMocksInScope(browser: MockOwner): Array<[string, DioxusMock]> {
  return isMultiremote(browser) ? mockStore.getAllMocks() : mockStore.getMocks(browser);
}
