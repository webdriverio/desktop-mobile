// Standalone (`remote()`) session factory for Appium-driven mobile services.

import type { StandaloneSessionOptions } from '@wdio/native-types';
import {
  boundedOnComplete,
  createLogger,
  DEFAULT_TEARDOWN_TIMEOUT_MS,
  errorMessage,
  failStartup as failStartupShared,
  runBounded,
  safeDeleteSession,
  standaloneRequestTimeout,
  standaloneServiceOptions,
} from '@wdio/native-utils';
import type { Options } from '@wdio/types';
import { remote } from 'webdriverio';

// Appium's DELETE can uninstall the app or reset the device (`fullReset`), outlasting the desktop default.
const APPIUM_DELETE_SESSION_TIMEOUT_MS = 120_000;

/**
 * Appium-server connection for a standalone session.
 */
export interface AppiumServerConnection {
  hostname?: string;
  port?: number;
  path?: string;
  protocol?: string;
}

/**
 * How a mobile standalone session connects: the Appium server's address and the request timeout. `init()` takes these
 * alongside the service's global options.
 */
export type MobileSessionOptions = AppiumServerConnection & StandaloneSessionOptions;

interface MobileLauncherLike<TCap> {
  onPrepare(config: Options.Testrunner, capabilities: TCap[] | Record<string, { capabilities: TCap }>): Promise<void>;
  // Stop launcher-owned processes. RN-only - Flutter's launcher owns nothing to stop.
  onComplete?(): Promise<void>;
}

interface MobileWorkerLike<TCap> {
  before(capability: TCap, specs: string[], browser: WebdriverIO.Browser): Promise<void>;
  onReload?(oldSessionId: string, newSessionId: string): Promise<void>;
  after(): Promise<void>;
  afterSession?(): Promise<void>;
}

export interface MobileSessionDeps<TOptions, TCap> {
  LauncherClass: new (options: TOptions, capability: TCap, config: Options.Testrunner) => MobileLauncherLike<TCap>;
  WorkerClass: new (options: TOptions, capability: TCap) => MobileWorkerLike<TCap>;
  defaultConnection?: AppiumServerConnection;
  /** The capability key holding the service options, such as `wdio:flutterServiceOptions`. */
  capabilityKey: string;
  /** The service's `browser` API name, such as `flutter`. */
  apiName: string;
  logNamespace: string;
  /** Names the service in startup errors. Defaults to 'Mobile standalone'. */
  label?: string;
}

export interface MobileSession<TOptions, TCap> {
  init(capabilities: TCap, options?: TOptions & MobileSessionOptions): Promise<WebdriverIO.Browser>;
  cleanup(browser: WebdriverIO.Browser): Promise<void>;
}

/**
 * Build the standalone session for a mobile service.
 */
export function createMobileSession<TOptions extends object, TCap extends object>(
  deps: MobileSessionDeps<TOptions, TCap>,
): MobileSession<TOptions, TCap> {
  const log = createLogger(deps.logNamespace, 'session');
  const activeLaunchers = new WeakMap<WebdriverIO.Browser, MobileLauncherLike<TCap>>();
  const activeServices = new WeakMap<WebdriverIO.Browser, MobileWorkerLike<TCap>>();

  function failStartup(launcher: MobileLauncherLike<TCap>, error: unknown): Promise<never> {
    return failStartupShared(error, deps.label ?? 'Mobile standalone', () =>
      boundedOnComplete(launcher, 'startup cleanup', log, { rethrow: true }),
    );
  }

  async function init(
    capabilities: TCap,
    options: TOptions & MobileSessionOptions = {} as TOptions & MobileSessionOptions,
  ): Promise<WebdriverIO.Browser> {
    log.debug('Initializing mobile service in standalone mode…');

    const { hostname, port, path, protocol, connectionRetryTimeout, ...globalOptions } = options;
    const connection = Object.fromEntries(
      Object.entries({ hostname, port, path, protocol }).filter(([, value]) => value !== undefined),
    );
    const testRunnerOpts = { capabilities: [] } as unknown as Options.Testrunner;
    const opts = standaloneServiceOptions<TOptions>({
      capabilities,
      capabilityKey: deps.capabilityKey,
      globalOptions,
      apiName: deps.apiName,
      log,
    });
    const launcher = new deps.LauncherClass(opts, capabilities, testRunnerOpts);

    // Mutates `capabilities` in place - remote() opens the session with the result.
    await launcher.onPrepare(testRunnerOpts, [capabilities]);

    // Construct the worker before opening the session
    let service: MobileWorkerLike<TCap>;
    try {
      service = new deps.WorkerClass(opts, capabilities);
    } catch (error) {
      return failStartup(launcher, error);
    }

    const browser = await remote({
      // Overrides default (WebdriverIO's localhost:4444) with Appium defaults
      hostname: 'localhost',
      port: 4723,
      path: '/',
      ...deps.defaultConnection,
      ...connection,
      ...standaloneRequestTimeout({ connectionRetryTimeout }),
      capabilities: capabilities as WebdriverIO.Capabilities,
      ...(service.onReload && { onReload: [service.onReload.bind(service)] }),
    }).catch((error: unknown) => {
      log.error(`Failed to create remote session: ${errorMessage(error)}`);
      return failStartup(launcher, error);
    });

    activeLaunchers.set(browser, launcher);

    try {
      await service.before(capabilities, [], browser);
    } catch (error) {
      await safeDeleteSession(browser, 'service.before cleanup', log, { timeoutMs: APPIUM_DELETE_SESSION_TIMEOUT_MS });
      activeLaunchers.delete(browser);
      return failStartup(launcher, error);
    }
    activeServices.set(browser, service);

    log.debug('Mobile standalone session initialised');
    return browser;
  }

  async function cleanup(browser: WebdriverIO.Browser): Promise<void> {
    log.debug('Cleaning up mobile standalone session…');

    const launcher = activeLaunchers.get(browser);
    if (!launcher) {
      log.warn('No launcher found for this browser instance');
      return;
    }

    const service = activeServices.get(browser);
    try {
      await runBounded(
        async () => service?.after(),
        DEFAULT_TEARDOWN_TIMEOUT_MS,
        () => log.warn('service.after() timed out during cleanup'),
      );
    } catch (e) {
      log.warn(`service.after() failed during cleanup: ${errorMessage(e)}`);
    }
    try {
      await runBounded(
        async () => service?.afterSession?.(),
        DEFAULT_TEARDOWN_TIMEOUT_MS,
        () => log.warn('service.afterSession() timed out during cleanup'),
      );
    } catch (e) {
      log.warn(`service.afterSession() failed during cleanup: ${errorMessage(e)}`);
    } finally {
      activeServices.delete(browser);
    }

    await safeDeleteSession(browser, 'cleanup', log, { timeoutMs: APPIUM_DELETE_SESSION_TIMEOUT_MS });

    await boundedOnComplete(launcher, 'cleanup', log);

    activeLaunchers.delete(browser);
    log.debug('Mobile standalone session cleaned up');
  }

  return { init, cleanup };
}
