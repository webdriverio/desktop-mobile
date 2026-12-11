import type { Logger } from '@wdio/logger';
import type { StandaloneSessionOptions } from '@wdio/native-types';

/** The request timeout for a standalone `remote()` call: WebdriverIO's default unless the caller sets one. */
export function standaloneRequestTimeout(options?: StandaloneSessionOptions): StandaloneSessionOptions {
  return options?.connectionRetryTimeout === undefined
    ? {}
    : { connectionRetryTimeout: options.connectionRetryTimeout };
}

const MOCK_LIFECYCLE_OPTIONS = [
  ['clearMocks', 'clearAllMocks'],
  ['resetMocks', 'resetAllMocks'],
  ['restoreMocks', 'restoreAllMocks'],
] as const;

export interface StandaloneServiceOptionsSource {
  capabilities: object;
  /** The capability key holding the service options, such as `wdio:tauriServiceOptions`. */
  capabilityKey: string;
  /** The service-level options from `startWdioSession()`'s second argument. */
  globalOptions?: object;
  /** The service's `browser` API name, such as `tauri`. */
  apiName: string;
  log: Logger;
}

/**
 * A standalone session's service options: the service-level options with the capability's merged over them, as the
 * testrunner merges them. The launcher and worker both get the result, so they can't disagree.
 */
export function standaloneServiceOptions<TOptions extends object>({
  capabilities,
  capabilityKey,
  globalOptions,
  apiName,
  log,
}: StandaloneServiceOptionsSource): TOptions {
  const capabilityOptions = (capabilities as Record<string, unknown>)[capabilityKey] ?? {};
  const definedCapabilityOptions = Object.fromEntries(
    Object.entries(capabilityOptions).filter(([, value]) => value !== undefined),
  );
  const options: Record<string, unknown> = { ...globalOptions, ...definedCapabilityOptions };
  // The worker applies these before each test, and a standalone session runs none.
  for (const [option, command] of MOCK_LIFECYCLE_OPTIONS) {
    if (options[option]) {
      log.warn(`${option} has no effect in a standalone session; call browser.${apiName}.${command}() instead`);
    }
  }
  return options as TOptions;
}
