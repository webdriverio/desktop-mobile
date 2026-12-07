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

/**
 * A standalone session's service options. They come from its capability only: with one capability there's nothing
 * for service-level options to cover, so the launcher and worker get these as theirs too.
 */
export function standaloneServiceOptions<TOptions extends object>(
  capability: object,
  capabilityKey: string,
  apiName: string,
  log: Logger,
): TOptions {
  const options = ((capability as Record<string, unknown>)[capabilityKey] ?? {}) as TOptions;
  // The worker applies these before each test, and a standalone session runs none.
  for (const [option, command] of MOCK_LIFECYCLE_OPTIONS) {
    if ((options as Record<string, unknown>)[option]) {
      log.warn(`${option} has no effect in a standalone session; call browser.${apiName}.${command}() instead`);
    }
  }
  return options;
}
