import { getLogWriter } from '@wdio/native-core';
import type {
  ElectronServiceCapabilities,
  ElectronStandaloneCapability,
  ElectronStandaloneServiceOptions,
  StandaloneSessionOptions,
  WithMockLifecycle,
} from '@wdio/native-types';
import {
  boundedOnComplete,
  createLogger,
  errorMessage,
  failStartup as failStartupShared,
  safeDeleteSession,
  standaloneRequestTimeout,
  standaloneServiceOptions,
} from '@wdio/native-utils';

const log = createLogger('electron-service', 'service');

import type { Options } from '@wdio/types';
import { remote } from 'webdriverio';
import { CUSTOM_CAPABILITY_NAME } from './constants.js';
import ElectronLaunchService from './launcher.js';
import ElectronWorkerService from './service.js';

const activeLaunchers = new WeakMap<WebdriverIO.Browser, ElectronLaunchService>();
const activeServices = new WeakMap<WebdriverIO.Browser, ElectronWorkerService>();

function failStartup(launcher: ElectronLaunchService, error: unknown): Promise<never> {
  const writer = getLogWriter('electron-service');
  return failStartupShared(
    error,
    'Electron standalone',
    () => boundedOnComplete(launcher, 'startup cleanup', log, { rethrow: true }),
    () => writer.close(),
  );
}

export async function init(
  capability: ElectronStandaloneCapability,
  sessionOptions?: StandaloneSessionOptions,
): Promise<WebdriverIO.Browser> {
  log.debug('Initializing Electron service in standalone mode...');

  const serviceOptions = standaloneServiceOptions<ElectronStandaloneServiceOptions>(
    capability,
    CUSTOM_CAPABILITY_NAME,
    'electron',
    log,
  );
  if (serviceOptions.captureMainProcessLogs || serviceOptions.captureRendererLogs) {
    if (serviceOptions.logDir) {
      const writer = getLogWriter('electron-service');
      writer.initialize(serviceOptions.logDir);
      log.debug(`Standalone log writer initialized at ${writer.getLogDir()}`);
    } else {
      log.warn('Standalone logging enabled but logDir not specified - logs will not be captured');
    }
  }

  const testRunnerOpts = {} as Options.Testrunner;
  const capabilities = [capability] as unknown as ElectronServiceCapabilities;
  const launcher = new ElectronLaunchService(serviceOptions, capabilities, testRunnerOpts);

  await launcher.onPrepare(testRunnerOpts, capabilities);

  await launcher.onWorkerStart('', [capability] as WebdriverIO.Capabilities);

  log.debug('Session capabilities:', JSON.stringify(capability, null, 2));

  const service = new ElectronWorkerService(serviceOptions, capability);

  const browser = await remote({
    capabilities: capability,
    ...standaloneRequestTimeout(sessionOptions),
  }).catch((error: unknown) => {
    log.error(`Failed to create remote session: ${errorMessage(error)}`);
    return failStartup(launcher, error);
  });

  activeLaunchers.set(browser, launcher);

  try {
    await service.before(capability, [], browser);
  } catch (error) {
    // remote() already opened the session, so close it here before the failure propagates.
    await safeDeleteSession(browser, 'service.before cleanup', log);
    activeLaunchers.delete(browser);
    return failStartup(launcher, error);
  }
  activeServices.set(browser, service);

  log.debug('Electron standalone session initialized');
  return browser;
}

/**
 * Clean up Electron service for a standalone session
 * Call this when you're done with a browser instance created via init()
 */
export async function cleanup(browser: WebdriverIO.Browser): Promise<void> {
  log.debug('Cleaning up Electron standalone session...');

  const launcher = activeLaunchers.get(browser);
  if (launcher) {
    const service = activeServices.get(browser);
    const svc = service as unknown as
      | { after?: () => void | Promise<void>; afterSession?: () => Promise<void> }
      | undefined;
    try {
      await svc?.after?.();
    } catch (e) {
      log.warn(`service.after() failed during cleanup: ${errorMessage(e)}`);
    }
    try {
      await svc?.afterSession?.();
    } catch (e) {
      log.warn(`service.afterSession() failed during cleanup: ${errorMessage(e)}`);
    } finally {
      activeServices.delete(browser);
    }

    await safeDeleteSession(browser, 'cleanup', log);

    await boundedOnComplete(launcher, 'cleanup', log);

    const writer = getLogWriter('electron-service');
    await writer
      .close()
      .catch((e: unknown) => log.warn(`Failed to close log writer during cleanup: ${errorMessage(e)}`));
    activeLaunchers.delete(browser);
    log.debug('Electron standalone session cleaned up');
  } else {
    log.warn('No launcher found for this browser instance');
  }
}

/**
 * Build a capability for `startWdioSession()` or a WebdriverIO config.
 *
 * A standalone session reads every option from the capability. In a WebdriverIO config, service-level options such as
 * `devServer` and `rootDir` only take effect in the service's own options.
 */
export function createElectronCapabilities(
  options: WithMockLifecycle<ElectronStandaloneServiceOptions>,
): WebdriverIO.Capabilities;
export function createElectronCapabilities(options: ElectronStandaloneServiceOptions): ElectronStandaloneCapability;
export function createElectronCapabilities(options: ElectronStandaloneServiceOptions): WebdriverIO.Capabilities {
  if (!options.appBinaryPath && !options.appEntryPoint) {
    throw new Error('Either appBinaryPath or appEntryPoint must be provided');
  }

  const capability: WebdriverIO.Capabilities = {
    browserName: 'electron',
    'wdio:electronServiceOptions': { ...options },
  };

  if (options.appBinaryPath) {
    capability['goog:chromeOptions'] = {
      binary: options.appBinaryPath,
      args: [],
    };
  }

  return capability;
}
