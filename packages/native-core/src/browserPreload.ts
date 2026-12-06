import { createLogger, isMultiremote } from '@wdio/native-utils';

const log = createLogger('native-core', 'service');

/** Minimal structural surface of a WebdriverIO browser needed for BiDi preload scripts. */
export interface BidiPreloadBrowser {
  isBidi?: boolean;
  scriptAddPreloadScript?: (params: { functionDeclaration: string }) => Promise<{ script: string }>;
  scriptRemovePreloadScript?: (params: { script: string }) => Promise<unknown>;
}

export interface PreloadMockEntry {
  registrationScript: string;
  configScripts: string[];
}

interface PreloadSession {
  mocks: Map<string, PreloadMockEntry>;
  mocksPreloadId?: string;
  lastAppliedScript?: string;
  syncChain: Promise<void>;
  cleared: boolean;
}

const sessions = new WeakMap<object, PreloadSession>();

/**
 * Wrap a framework's browser-mode IPC injection IIFE as a BiDi preload function declaration
 * and register it on `browser`.
 *
 * No-ops when the session is not BiDi (e.g. `wdio:enforceWebDriverClassic`), and swallows
 * registration errors so callers can fall back to post-load `execute()` injection. Returns
 * `true` only when the base preload was installed and this session is now tracked for
 * mock-preload syncing.
 */
export async function registerBrowserIpcPreload(
  browser: BidiPreloadBrowser,
  injectionScript: string,
): Promise<boolean> {
  const existing = sessions.get(browser);
  if (existing) {
    existing.cleared = true;
    sessions.delete(browser);
  }

  if (!browser.isBidi || typeof browser.scriptAddPreloadScript !== 'function') {
    return false;
  }

  try {
    // buildBrowserIpcInjectionScript() returns an idempotent IIFE; wrap it as a function
    // declaration the BiDi agent invokes on each new realm. Omitting `sandbox` runs it in
    // the main world, so it patches the same window the page's own scripts see.
    await browser.scriptAddPreloadScript({ functionDeclaration: `() => {\n${injectionScript}\n}` });
    sessions.set(browser, {
      mocks: new Map(),
      syncChain: Promise.resolve(),
      cleared: false,
    });
    log.debug('Registered BiDi preload IPC interceptor');
    return true;
  } catch (error) {
    log.warn('Failed to register BiDi preload script — falling back to post-load injection:', error);
    return false;
  }
}

/**
 * Returns `true` when `registerBrowserIpcPreload` succeeded for this browser session and has
 * not been cleared. Used by `browser.url()` overrides to skip redundant classic re-injection
 * only when a BiDi preload is actually active.
 */
export function hasBrowserIpcPreload(browser: object): boolean {
  return sessions.has(browser);
}

/**
 * Build a BiDi preload function declaration that replays every registered mock and its
 * configured behaviour (`mockImplementation`, `mockResolvedValue`, `*Once`, etc.) into
 * `window.__wdio_mocks__` before any page scripts run.
 */
export function buildMocksPreloadFunctionDeclaration(entries: Iterable<PreloadMockEntry>): string {
  const statements: string[] = [];
  for (const entry of entries) {
    statements.push(`  (${entry.registrationScript})();`);
    for (const configScript of entry.configScripts) {
      statements.push(`  (${configScript})();`);
    }
  }
  return `() => {\n  if (!window.__wdio_spy__ || !window.__wdio_spy__.fn) { return; }\n${statements.join('\n')}\n}`;
}

function enqueueSync(browser: BidiPreloadBrowser, session: PreloadSession): Promise<void> {
  const run = async (): Promise<void> => {
    if (session.cleared || sessions.get(browser) !== session) {
      return;
    }

    const desiredScript =
      session.mocks.size > 0 ? buildMocksPreloadFunctionDeclaration(session.mocks.values()) : undefined;

    if (desiredScript === session.lastAppliedScript) {
      return;
    }

    if (session.mocksPreloadId !== undefined) {
      const previousId = session.mocksPreloadId;
      session.mocksPreloadId = undefined;
      session.lastAppliedScript = undefined;
      if (typeof browser.scriptRemovePreloadScript === 'function') {
        try {
          await browser.scriptRemovePreloadScript({ script: previousId });
        } catch (error) {
          log.warn('Failed to remove previous BiDi mock preload script:', error);
        }
      }
    }

    if (session.cleared || sessions.get(browser) !== session) {
      return;
    }

    // Recompute from the latest mock registry in case another mutation arrived while removing.
    const latestScript =
      session.mocks.size > 0 ? buildMocksPreloadFunctionDeclaration(session.mocks.values()) : undefined;

    if (latestScript === undefined) {
      session.lastAppliedScript = undefined;
      return;
    }

    if (typeof browser.scriptAddPreloadScript !== 'function') {
      return;
    }

    try {
      const result = await browser.scriptAddPreloadScript({ functionDeclaration: latestScript });
      if (session.cleared || sessions.get(browser) !== session) {
        return;
      }
      session.mocksPreloadId = result?.script;
      session.lastAppliedScript = latestScript;
    } catch (error) {
      log.warn('Failed to sync BiDi mock preload script:', error);
      session.mocksPreloadId = undefined;
      session.lastAppliedScript = undefined;
    }
  };

  session.syncChain = session.syncChain.then(run, run);
  return session.syncChain;
}

/**
 * Record a newly registered browser-mode mock for BiDi preload replay on subsequent navigations.
 * No-ops when the session does not have an active BiDi preload.
 */
export async function syncBrowserPreloadMockRegister(
  browser: BidiPreloadBrowser,
  name: string,
  registrationScript: string,
): Promise<void> {
  const session = sessions.get(browser);
  if (!session) {
    return;
  }
  session.mocks.set(name, { registrationScript, configScripts: [] });
  await enqueueSync(browser, session);
}

/**
 * Append a configuration script (e.g. `mockImplementation`, `mockResolvedValue`, `mockReturnThis`)
 * to an existing preload mock entry and refresh the BiDi preload.
 * No-ops when the session does not have an active BiDi preload or `name` is not tracked.
 */
export async function syncBrowserPreloadMockConfig(
  browser: BidiPreloadBrowser,
  name: string,
  configScript: string,
): Promise<void> {
  const session = sessions.get(browser);
  if (!session) {
    return;
  }
  const entry = session.mocks.get(name);
  if (!entry) {
    return;
  }
  entry.configScripts.push(configScript);
  await enqueueSync(browser, session);
}

/**
 * Reset a tracked mock's configured behaviour while keeping it registered in `window.__wdio_mocks__`,
 * and refresh the BiDi preload.
 */
export async function syncBrowserPreloadMockReset(browser: BidiPreloadBrowser, name: string): Promise<void> {
  const session = sessions.get(browser);
  if (!session) {
    return;
  }
  const entry = session.mocks.get(name);
  if (!entry) {
    return;
  }
  entry.configScripts = [];
  await enqueueSync(browser, session);
}

/**
 * Remove a mock from the BiDi preload registry (e.g. after `mockRestore()`) and refresh
 * or remove the mocks preload script.
 */
export async function syncBrowserPreloadMockUnregister(browser: BidiPreloadBrowser, name: string): Promise<void> {
  const session = sessions.get(browser);
  if (!session) {
    return;
  }
  if (!session.mocks.delete(name)) {
    return;
  }
  await enqueueSync(browser, session);
}

function clearSingleSession(browser: object): void {
  const session = sessions.get(browser);
  if (session) {
    session.cleared = true;
    session.mocks.clear();
    sessions.delete(browser);
  }
}

/**
 * Drop in-memory preload tracking for a session (and every instance of a multiremote browser)
 * without making any WebDriver round-trips, so it is safe to call in `afterSession()`.
 */
export function clearBrowserPreloadState(browser: object | undefined): void {
  if (!browser) {
    return;
  }
  clearSingleSession(browser);
  if (isMultiremote(browser as WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser)) {
    const mr = browser as unknown as { instances: string[]; getInstance: (name: string) => object };
    for (const instanceName of mr.instances) {
      try {
        clearSingleSession(mr.getInstance(instanceName));
      } catch {
        // Ignore unavailable instances during teardown.
      }
    }
  }
}
