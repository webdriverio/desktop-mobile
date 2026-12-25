import { join } from 'node:path';
import { getLogWriter, withStandaloneLogs } from '@wdio/native-core';
import type { StandaloneSessionOptions } from '@wdio/native-types';
import {
  boundedOnComplete,
  createLogger,
  errorMessage,
  failStartup as failStartupShared,
  safeDeleteSession,
  standaloneRequestTimeout,
  standaloneServiceOptions,
} from '@wdio/native-utils';
import type { Options } from '@wdio/types';
import { remote } from 'webdriverio';
import DioxusLaunchService from './launcher.js';
import DioxusWorkerService from './service.js';
import type { DioxusCapabilities, DioxusServiceGlobalOptions, DioxusServiceOptions } from './types.js';

const log = createLogger('dioxus-service', 'session');

const activeLaunchers = new WeakMap<WebdriverIO.Browser, DioxusLaunchService>();
const activeServices = new WeakMap<WebdriverIO.Browser, DioxusWorkerService>();

function failStartup(launcher: DioxusLaunchService, error: unknown, context: string): Promise<never> {
  return failStartupShared(error, 'Dioxus standalone', () =>
    boundedOnComplete(launcher, context, log, { rethrow: true }),
  );
}

function driverRemoteOptions(
  capabilities: DioxusCapabilities,
  standaloneOptions?: StandaloneSessionOptions,
): Parameters<typeof remote>[0] {
  const hostname = (capabilities as { hostname?: string }).hostname ?? '127.0.0.1';
  const port = (capabilities as { port?: number }).port;
  if (!port) {
    throw new Error(
      'Dioxus driver port was not set on capabilities by onPrepare. ' +
        'This usually means the launcher failed to start the embedded WebDriver server.',
    );
  }

  log.debug(`Standalone connection: ${hostname}:${port}`);

  // remote() rejects non-W3C keys such as port and hostname; a deep clone would throw on a devServer function.
  const driverCapabilities = { ...capabilities };
  delete (driverCapabilities as { port?: number }).port;
  delete (driverCapabilities as { hostname?: string }).hostname;
  delete (driverCapabilities as { browserName?: string }).browserName;

  return {
    hostname,
    port,
    capabilities: driverCapabilities,
    ...standaloneRequestTimeout(standaloneOptions),
  };
}

// The launcher writes into these objects during onPrepare; copying them keeps the caller's capabilities intact.
function copyCapabilities(capabilities: DioxusCapabilities): DioxusCapabilities {
  return {
    ...capabilities,
    ...(capabilities['wdio:dioxusServiceOptions'] && {
      'wdio:dioxusServiceOptions': { ...capabilities['wdio:dioxusServiceOptions'] },
    }),
  };
}

// Drops connection keys WebdriverIO would reject, and copies wdio:chromedriverOptions, which it mutates in place.
function browserSessionCapabilities(capabilities: DioxusCapabilities): DioxusCapabilities {
  const copy: Record<string, unknown> = { ...capabilities };
  delete copy.hostname;
  delete copy.port;
  const chromedriverOptions = copy['wdio:chromedriverOptions'];
  if (chromedriverOptions && typeof chromedriverOptions === 'object') {
    copy['wdio:chromedriverOptions'] = { ...chromedriverOptions };
  }
  return copy as DioxusCapabilities;
}

const session = withStandaloneLogs(initSession, cleanupSession);

/** Start a standalone Dioxus session and return its WebdriverIO browser. */
export const init = session.init;

/** Clean up a standalone Dioxus session created by `init()`. */
export const cleanup = session.cleanup;

async function initSession(
  callerCapabilities: DioxusCapabilities,
  globalOptions?: DioxusServiceGlobalOptions & StandaloneSessionOptions,
): Promise<WebdriverIO.Browser> {
  log.debug('Initializing Dioxus service in standalone mode…');

  const capabilities = copyCapabilities(callerCapabilities);
  const serviceOptions = standaloneServiceOptions<DioxusServiceGlobalOptions>({
    capabilities,
    capabilityKey: 'wdio:dioxusServiceOptions',
    globalOptions,
    apiName: 'dioxus',
    log,
  });
  if (serviceOptions.captureBackendLogs || serviceOptions.captureFrontendLogs) {
    if (serviceOptions.mode === 'browser') {
      log.warn('Log capture is unavailable in browser mode: there is no Dioxus app process to capture logs from');
    } else if (serviceOptions.logDir) {
      const writer = getLogWriter('dioxus-service');
      writer.initialize(serviceOptions.logDir);
      log.debug(`Log writer initialized at ${writer.getLogDir()}`);
    } else {
      log.info(`Standalone logging enabled without logDir - logs will be written to ${join(process.cwd(), 'logs')}`);
    }
  }
  const testRunnerOpts = { capabilities: [] } as unknown as Options.Testrunner;
  const launcher = new DioxusLaunchService(serviceOptions, capabilities, testRunnerOpts);

  try {
    await launcher.onPrepare(testRunnerOpts, [capabilities]);
  } catch (error) {
    return failStartup(launcher, error, 'onPrepare cleanup');
  }

  let remoteOptions: Parameters<typeof remote>[0];
  try {
    // Browser mode has no embedded driver: WebdriverIO starts and manages chromedriver itself.
    remoteOptions = launcher.isBrowserMode
      ? { capabilities: browserSessionCapabilities(capabilities), ...standaloneRequestTimeout(globalOptions) }
      : driverRemoteOptions(capabilities, globalOptions);
  } catch (error) {
    return failStartup(launcher, error, 'session-options cleanup');
  }

  const browser = await remote(remoteOptions).catch((error: unknown) => {
    log.error(`Failed to create remote session: ${errorMessage(error)}`);
    return failStartup(launcher, error, 'remote() cleanup');
  });

  activeLaunchers.set(browser, launcher);

  const service = new DioxusWorkerService(serviceOptions, capabilities);
  try {
    await service.before(capabilities, [], browser);
  } catch (error) {
    await safeDeleteSession(browser, 'service.before cleanup', log);
    activeLaunchers.delete(browser);
    return failStartup(launcher, error, 'service.before cleanup');
  }
  activeServices.set(browser, service);

  log.debug('Dioxus standalone session initialised');
  return browser;
}

async function cleanupSession(browser: WebdriverIO.Browser): Promise<void> {
  log.debug('Cleaning up Dioxus standalone session…');

  const launcher = activeLaunchers.get(browser);
  if (launcher) {
    const service = activeServices.get(browser);
    try {
      await service?.after();
    } catch (e: unknown) {
      log.warn(`service.after() failed during cleanup: ${errorMessage(e)}`);
    }
    try {
      await service?.afterSession();
    } catch (e: unknown) {
      log.warn(`service.afterSession() failed during cleanup: ${errorMessage(e)}`);
    } finally {
      activeServices.delete(browser);
    }
    await safeDeleteSession(browser, 'cleanup', log);
    await boundedOnComplete(launcher, 'cleanup', log);
    activeLaunchers.delete(browser);
    log.debug('Dioxus standalone session cleaned up');
  } else {
    log.warn('No launcher found for this browser instance');
  }
}

type DioxusGlobalOnlyOption =
  | 'dioxusDriverPath'
  | 'dioxusDriverPort'
  | 'autoInstallDioxusDriver'
  | 'autoDownloadEdgeDriver';

/**
 * Build a capability for `startWdioSession()` or a WebdriverIO config.
 *
 * `mode` and `appBinaryPath` are read from `options` only, not from `startWdioSession()`'s global options.
 */
export function createDioxusCapabilities(
  options: Omit<DioxusServiceOptions, DioxusGlobalOnlyOption>,
): DioxusCapabilities {
  if (options.mode !== 'browser' && !options.appBinaryPath) {
    throw new Error('appBinaryPath is required for native-mode Dioxus standalone sessions');
  }

  const capability: DioxusCapabilities = {
    browserName: 'dioxus',
    'wdio:dioxusServiceOptions': {
      ...options,
      ...(options.appArgs !== undefined && { appArgs: [...options.appArgs] }),
      ...(options.env !== undefined && { env: { ...options.env } }),
    },
  };

  if (options.mode !== 'browser' && options.appBinaryPath) {
    capability['dioxus:options'] = {
      application: options.appBinaryPath,
      ...(options.appArgs !== undefined && { args: [...options.appArgs] }),
    };
  }

  return capability;
}
