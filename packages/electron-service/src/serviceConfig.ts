import type { CdpBridgeOptions } from '@wdio/native-cdp-bridge';

import type { ElectronServiceGlobalOptions } from '@wdio/native-types';
import { SevereServiceError } from 'webdriverio';
import { CUSTOM_CAPABILITY_NAME } from './constants.js';

export function validateMockOptions(options: ElectronServiceGlobalOptions | undefined): void {
  for (const [key, value] of Object.entries(options ?? {})) {
    if (key === 'clearMocksPrefix' || key === 'resetMocksPrefix' || key === 'restoreMocksPrefix') {
      const option = key.slice(0, -'Prefix'.length);
      const prefix = typeof value === 'string' ? JSON.stringify(value) : '"prefix"';
      throw new SevereServiceError(`${key} was removed; set ${option}: ${prefix} instead`);
    }
  }
}

function mergeInstanceOptions(
  base: ElectronServiceGlobalOptions,
  caps?: WebdriverIO.Capabilities,
): ElectronServiceGlobalOptions {
  const options = caps?.[CUSTOM_CAPABILITY_NAME];
  validateMockOptions(options);
  const overrides = Object.fromEntries(Object.entries(options ?? {}).filter(([, value]) => value !== undefined));
  return { ...base, ...overrides };
}

export abstract class ServiceConfig {
  #globalOptions: ElectronServiceGlobalOptions;
  #cdpOptions: CdpBridgeOptions;
  #browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
  #userDataDir?: string;

  constructor(baseOptions: ElectronServiceGlobalOptions = {}, capabilities: WebdriverIO.Capabilities) {
    validateMockOptions(baseOptions);
    this.#globalOptions = mergeInstanceOptions(baseOptions, capabilities);

    this.#cdpOptions = {
      ...(this.#globalOptions.cdpBridgeTimeout && { timeout: this.#globalOptions.cdpBridgeTimeout }),
      ...(this.#globalOptions.cdpBridgeWaitInterval && {
        waitInterval: this.#globalOptions.cdpBridgeWaitInterval,
      }),
      ...(this.#globalOptions.cdpBridgeRetryCount && {
        connectionRetryCount: this.#globalOptions.cdpBridgeRetryCount,
      }),
    };

    // Extract user data directory from Chrome options
    this.#userDataDir = this.extractUserDataDir(capabilities);
  }

  /**
   * Extract the user data directory from Chrome options.
   * Looks for the --user-data-dir argument in goog:chromeOptions.args.
   *
   * @param capabilities - WebDriver capabilities
   * @returns The user data directory path, or undefined if not found
   */
  protected extractUserDataDir(capabilities: WebdriverIO.Capabilities): string | undefined {
    const chromeOptions = capabilities['goog:chromeOptions'];
    if (!chromeOptions || typeof chromeOptions !== 'object') {
      return undefined;
    }

    const args = (chromeOptions as { args?: unknown }).args;
    if (!Array.isArray(args)) {
      return undefined;
    }

    // Chromium uses the last --user-data-dir it's given
    for (const arg of [...args].reverse()) {
      if (typeof arg === 'string' && arg.startsWith('--user-data-dir=')) {
        return arg.substring('--user-data-dir='.length);
      }
    }

    return undefined;
  }

  get globalOptions(): ElectronServiceGlobalOptions {
    return this.#globalOptions;
  }

  // A multiremote worker's capabilities are the whole record, so each instance's options come from its own caps
  protected instanceOptions(instanceCaps?: WebdriverIO.Capabilities): ElectronServiceGlobalOptions {
    return mergeInstanceOptions(this.#globalOptions, instanceCaps);
  }

  get browser(): WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser | undefined {
    return this.#browser;
  }

  set browser(browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser) {
    this.#browser = browser;
  }

  protected get cdpOptions(): CdpBridgeOptions {
    return this.#cdpOptions;
  }

  protected get clearMocks() {
    return this.#globalOptions.clearMocks ?? false;
  }

  protected get resetMocks() {
    return this.#globalOptions.resetMocks ?? false;
  }

  protected get restoreMocks() {
    return this.#globalOptions.restoreMocks ?? false;
  }

  /**
   * Get the user data directory path extracted from capabilities.
   * This is used for Windows deeplink testing to ensure the deeplink
   * reaches the correct app instance.
   *
   * @returns The user data directory path, or undefined if not configured
   */
  get userDataDir(): string | undefined {
    return this.#userDataDir;
  }

  /**
   * Set the user data directory path.
   * This allows manual override of the extracted value if needed.
   *
   * @param dir - The user data directory path
   */
  set userDataDir(dir: string | undefined) {
    this.#userDataDir = dir;
  }
}
