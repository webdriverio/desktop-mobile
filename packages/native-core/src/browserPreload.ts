import { createLogger, isMultiremote } from '@wdio/native-utils';

const log = createLogger('native-core', 'service');

/** Minimal structural surface of a WebdriverIO browser needed for BiDi preload scripts. */
export interface BidiPreloadBrowser {
  isBidi?: boolean;
  scriptAddPreloadScript?: (params: { functionDeclaration: string }) => Promise<{ script: string }>;
  scriptRemovePreloadScript?: (params: { script: string }) => Promise<unknown>;
  execute?: (...args: never[]) => Promise<unknown>;
  overwriteCommand?: (...args: never[]) => unknown;
}

export type PreloadConfigKind = 'implementation' | 'value' | 'returnThis' | 'once';

export interface PreloadMockEntry {
  registrationScript: string;
  /** Persistent implementation set via `mockImplementation`, which takes precedence over `mockReturnThis`. */
  defaultImplScript?: string;
  /** Persistent value/promise/this behaviour (`mockReturnValue`, `mockResolvedValue`, `mockRejectedValue`, `mockReturnThis`). */
  defaultValueScript?: string;
  /** Pending one-time responses queued with `*Once` setters; pruned as they are consumed. */
  onceConfigScripts: string[];
}

interface TrackedPreloadMockEntry extends PreloadMockEntry {
  /**
   * Monotonic counter bumped whenever `onceConfigScripts` is mutated by a setter or reset,
   * so an in-flight `mock.update()` or pre-navigation read cannot prune a `*Once` entry
   * that was added after the read started.
   */
  onceQueueVersion: number;
}

/** Opaque snapshot of per-browser, per-mock `*Once` queue versions captured before a read. */
export type BrowserPreloadOnceVersionSnapshot = WeakMap<object, Map<string, number>>;

interface PreloadSession {
  mocks: Map<string, TrackedPreloadMockEntry>;
  mocksPreloadId?: string;
  /** Preload IDs whose removal failed so subsequent syncs retry removing them instead of leaking them. */
  stalePreloadIds: Set<string>;
  lastAppliedScript?: string;
  syncChain: Promise<void>;
  cleared: boolean;
}

const sessions = new WeakMap<object, PreloadSession>();

function resolvePreloadTargets(
  browser: BidiPreloadBrowser,
): Array<{ browser: BidiPreloadBrowser; session: PreloadSession }> {
  const direct = sessions.get(browser);
  if (direct) {
    return [{ browser, session: direct }];
  }
  if (isMultiremote(browser as WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser)) {
    const mr = browser as unknown as { instances: string[]; getInstance: (name: string) => BidiPreloadBrowser };
    const targets: Array<{ browser: BidiPreloadBrowser; session: PreloadSession }> = [];
    for (const instanceName of mr.instances) {
      try {
        const instance = mr.getInstance(instanceName);
        const session = sessions.get(instance);
        if (session) {
          targets.push({ browser: instance, session });
        }
      } catch {
        // Ignore unavailable multiremote instances.
      }
    }
    return targets;
  }
  return [];
}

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
      stalePreloadIds: new Set(),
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
 * Returns `true` when `registerBrowserIpcPreload` succeeded for this browser session (or every
 * instance of a multiremote browser) and has not been cleared. Used by `browser.url()`
 * overrides to skip redundant classic re-injection only when a BiDi preload is actually active.
 */
export function hasBrowserIpcPreload(browser: object): boolean {
  if (sessions.has(browser)) {
    return true;
  }
  if (isMultiremote(browser as WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser)) {
    const mr = browser as unknown as { instances: string[]; getInstance: (name: string) => object };
    return (
      mr.instances.length > 0 &&
      mr.instances.every((name) => {
        try {
          return sessions.has(mr.getInstance(name));
        } catch {
          return false;
        }
      })
    );
  }
  return false;
}

/**
 * Build a BiDi preload function declaration that replays every registered mock and its
 * current effective persistent behaviour plus any unconsumed one-time responses into
 * `window.__wdio_mocks__` before any page scripts run.
 */
export function buildMocksPreloadFunctionDeclaration(entries: Iterable<PreloadMockEntry>): string {
  const statements: string[] = [];
  for (const entry of entries) {
    statements.push(`  (${entry.registrationScript})();`);
    const effectiveDefault = entry.defaultImplScript ?? entry.defaultValueScript;
    if (effectiveDefault !== undefined) {
      statements.push(`  (${effectiveDefault})();`);
    }
    for (const onceScript of entry.onceConfigScripts) {
      statements.push(`  (${onceScript})();`);
    }
  }
  return `() => {\n  if (!window.__wdio_spy__ || !window.__wdio_spy__.fn) { return; }\n${statements.join('\n')}\n}`;
}

async function runWithSingleRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    return await operation();
  }
}

function enqueueSync(browser: BidiPreloadBrowser, session: PreloadSession): Promise<void> {
  const run = async (): Promise<void> => {
    if (session.cleared || sessions.get(browser) !== session) {
      return;
    }

    const desiredScript =
      session.mocks.size > 0 ? buildMocksPreloadFunctionDeclaration(session.mocks.values()) : undefined;

    if (desiredScript === session.lastAppliedScript && session.stalePreloadIds.size === 0) {
      return;
    }

    const idsToRemove = new Set<string>(session.stalePreloadIds);
    if (session.mocksPreloadId !== undefined) {
      idsToRemove.add(session.mocksPreloadId);
    }

    if (idsToRemove.size > 0) {
      if (typeof browser.scriptRemovePreloadScript === 'function') {
        const removePreload = browser.scriptRemovePreloadScript.bind(browser);
        let firstRemoveError: unknown;
        for (const id of idsToRemove) {
          try {
            await runWithSingleRetry(() => removePreload({ script: id }));
            session.stalePreloadIds.delete(id);
            if (session.mocksPreloadId === id) {
              session.mocksPreloadId = undefined;
              session.lastAppliedScript = undefined;
            }
          } catch (error) {
            log.warn(`Failed to remove previous BiDi mock preload script (${id}):`, error);
            session.stalePreloadIds.add(id);
            if (session.mocksPreloadId === id) {
              session.mocksPreloadId = undefined;
              session.lastAppliedScript = undefined;
            }
            if (firstRemoveError === undefined) {
              firstRemoveError = error;
            }
          }
        }
        if (firstRemoveError !== undefined) {
          throw firstRemoveError;
        }
      } else {
        session.stalePreloadIds.clear();
        session.mocksPreloadId = undefined;
        session.lastAppliedScript = undefined;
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

    const addPreload = browser.scriptAddPreloadScript.bind(browser);
    try {
      const result = await runWithSingleRetry(() => addPreload({ functionDeclaration: latestScript }));
      if (session.cleared || sessions.get(browser) !== session) {
        return;
      }
      session.mocksPreloadId = result?.script;
      session.lastAppliedScript = latestScript;
    } catch (error) {
      log.warn('Failed to sync BiDi mock preload script:', error);
      session.mocksPreloadId = undefined;
      session.lastAppliedScript = undefined;
      throw error;
    }
  };

  const task = session.syncChain.then(run, run);
  // Keep the internal chain fulfilled so a failed sync never poisons subsequent updates,
  // while returning `task` so callers observe the failure.
  session.syncChain = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

/**
 * Record a newly registered browser-mode mock for BiDi preload replay on subsequent navigations.
 * Applies to every active BiDi instance when called with a multiremote root.
 * No-ops when the session does not have an active BiDi preload.
 */
export async function syncBrowserPreloadMockRegister(
  browser: BidiPreloadBrowser,
  name: string,
  registrationScript: string,
): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }
  await Promise.all(
    targets.map(({ browser: targetBrowser, session }) => {
      session.mocks.set(name, { registrationScript, onceConfigScripts: [], onceQueueVersion: 0 });
      return enqueueSync(targetBrowser, session);
    }),
  );
}

/**
 * Update a tracked mock's configuration in the BiDi preload, preserving exact runtime
 * precedence semantics from `WDIO_MOCK_SETUP_SCRIPT`:
 * - `'implementation'` (`mockImplementation`): sets `defaultImplScript` and clears `defaultValueScript`.
 * - `'value'` (`mockReturnValue`, `mockResolvedValue`, `mockRejectedValue`): clears `defaultImplScript`
 *   and sets `defaultValueScript`.
 * - `'returnThis'` (`mockReturnThis`): sets `defaultValueScript` only when no `defaultImplScript` is
 *   active, because `mockReturnThis()` in the runtime spy leaves `_defaultImpl` in place.
 * - `'once'` (`*Once` setters): appends to the pending one-time queue.
 */
export async function syncBrowserPreloadMockConfig(
  browser: BidiPreloadBrowser,
  name: string,
  configScript: string,
  kind: PreloadConfigKind = 'value',
): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }
  await Promise.all(
    targets.map(({ browser: targetBrowser, session }) => {
      const entry = session.mocks.get(name);
      if (!entry) {
        return Promise.resolve();
      }
      if (kind === 'once') {
        entry.onceConfigScripts.push(configScript);
        entry.onceQueueVersion += 1;
      } else if (kind === 'implementation') {
        entry.defaultImplScript = configScript;
        entry.defaultValueScript = undefined;
      } else if (kind === 'returnThis') {
        if (entry.defaultImplScript === undefined) {
          entry.defaultValueScript = configScript;
        }
      } else {
        entry.defaultImplScript = undefined;
        entry.defaultValueScript = configScript;
      }
      return enqueueSync(targetBrowser, session);
    }),
  );
}

/**
 * Reset a tracked mock's configured behaviour while keeping it registered in `window.__wdio_mocks__`,
 * and refresh the BiDi preload.
 */
export async function syncBrowserPreloadMockReset(browser: BidiPreloadBrowser, name: string): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }
  await Promise.all(
    targets.map(({ browser: targetBrowser, session }) => {
      const entry = session.mocks.get(name);
      if (!entry) {
        return Promise.resolve();
      }
      entry.defaultImplScript = undefined;
      entry.defaultValueScript = undefined;
      entry.onceConfigScripts = [];
      entry.onceQueueVersion += 1;
      return enqueueSync(targetBrowser, session);
    }),
  );
}

/**
 * Remove a mock from the BiDi preload registry (e.g. after `mockRestore()`) and refresh
 * or remove the mocks preload script.
 */
export async function syncBrowserPreloadMockUnregister(browser: BidiPreloadBrowser, name: string): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }
  await Promise.all(
    targets.map(({ browser: targetBrowser, session }) => {
      const removed = session.mocks.delete(name);
      if (!removed && session.stalePreloadIds.size === 0) {
        return Promise.resolve();
      }
      return enqueueSync(targetBrowser, session);
    }),
  );
}

/**
 * Capture the current `*Once` queue versions for all tracked mocks on `browser` (or each
 * instance of a multiremote browser) before starting an async read from the page. Pass the
 * returned snapshot to `syncBrowserPreloadMockPruneOnce` so concurrent `*Once` setters are
 * never pruned by stale read counts.
 */
export function snapshotBrowserPreloadOnceVersions(browser: BidiPreloadBrowser): BrowserPreloadOnceVersionSnapshot {
  const snapshot: BrowserPreloadOnceVersionSnapshot = new WeakMap();
  for (const { browser: targetBrowser, session } of resolvePreloadTargets(browser)) {
    const versions = new Map<string, number>();
    for (const [name, entry] of session.mocks.entries()) {
      versions.set(name, entry.onceQueueVersion);
    }
    snapshot.set(targetBrowser, versions);
  }
  return snapshot;
}

function pruneSessionOnceQueues(
  session: PreloadSession,
  counts: Record<string, number>,
  expectedVersions?: ReadonlyMap<string, number>,
): boolean {
  let changed = false;
  for (const [name, remaining] of Object.entries(counts)) {
    const entry = session.mocks.get(name);
    if (!entry || entry.onceConfigScripts.length === 0) {
      continue;
    }
    if (expectedVersions !== undefined && expectedVersions.get(name) !== entry.onceQueueVersion) {
      continue;
    }
    if (typeof remaining !== 'number' || !Number.isFinite(remaining) || remaining < 0) {
      continue;
    }
    const clamped = Math.min(Math.floor(remaining), entry.onceConfigScripts.length);
    if (clamped < entry.onceConfigScripts.length) {
      entry.onceConfigScripts =
        clamped === 0 ? [] : entry.onceConfigScripts.slice(entry.onceConfigScripts.length - clamped);
      changed = true;
    }
  }
  return changed;
}

/**
 * Prune already-consumed `*Once` entries from the BiDi preload using the remaining queue
 * counts observed during `mock.update()` / batch sync so even in-page navigations (such as
 * link clicks that bypass `browser.url()`) never replay consumed one-time responses.
 *
 * When `expectedVersions` is supplied (captured via `snapshotBrowserPreloadOnceVersions`
 * before the page read), any mock whose `*Once` queue was modified concurrently is skipped
 * so newly added one-time responses are never discarded by stale counts.
 */
export async function syncBrowserPreloadMockPruneOnce(
  browser: BidiPreloadBrowser,
  counts: Record<string, number>,
  expectedVersions?: BrowserPreloadOnceVersionSnapshot,
): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }
  await Promise.all(
    targets.map(({ browser: targetBrowser, session }) => {
      const sessionVersions = expectedVersions?.get(targetBrowser);
      if (expectedVersions !== undefined && sessionVersions === undefined) {
        return Promise.resolve();
      }
      if (!pruneSessionOnceQueues(session, counts, sessionVersions)) {
        return Promise.resolve();
      }
      return enqueueSync(targetBrowser, session);
    }),
  );
}

/**
 * Before navigating via `browser.url()`, `refresh()`, `back()`, or `forward()`, inspect the
 * current page's inner mocks for any pending `*Once` responses that have already been consumed
 * and prune them from the preload so consumed one-time responses do not replay on the next page.
 */
export async function prepareBrowserPreloadForNavigation(browser: BidiPreloadBrowser): Promise<void> {
  const targets = resolvePreloadTargets(browser);
  if (targets.length === 0) {
    return;
  }

  await Promise.all(
    targets.map(async ({ browser: targetBrowser, session }) => {
      const withOnce = [...session.mocks.entries()].filter(([, entry]) => entry.onceConfigScripts.length > 0);
      if (withOnce.length === 0 || typeof targetBrowser.execute !== 'function') {
        return;
      }

      const capturedVersions = new Map<string, number>(withOnce.map(([name, entry]) => [name, entry.onceQueueVersion]));
      const names = withOnce.map(([name]) => name);
      const readScript = `return (function(names) {
  var mocks = window.__wdio_mocks__;
  if (!mocks) { return null; }
  var counts = {};
  for (var i = 0; i < names.length; i++) {
    var m = mocks[names[i]];
    if (m && typeof m.__wdioPendingOnceCount === 'number') {
      counts[names[i]] = m.__wdioPendingOnceCount;
    }
  }
  return counts;
})(${JSON.stringify(names)})`;

      let raw: unknown;
      try {
        raw = await (targetBrowser.execute as (script: string) => Promise<unknown>)(readScript);
      } catch (error) {
        log.warn('Failed to read pending one-time mock counts before navigation:', error);
        return;
      }

      if (!raw || typeof raw !== 'object') {
        return;
      }
      const counts = raw as Record<string, number>;
      if (pruneSessionOnceQueues(session, counts, capturedVersions)) {
        await enqueueSync(targetBrowser, session);
      }
    }),
  );
}

/**
 * Wrap `refresh`, `back`, and `forward` on a browser-mode session so any consumed `*Once`
 * responses are pruned from the BiDi preload before navigation begins.
 */
export function patchBrowserPreloadNavigationCommands(
  browser: BidiPreloadBrowser,
  isBrowserMode: (instance: object) => boolean,
): void {
  if (typeof browser.overwriteCommand !== 'function') {
    return;
  }
  const overwrite = browser.overwriteCommand.bind(browser) as (
    name: string,
    fn: (
      this: BidiPreloadBrowser,
      original: (...args: unknown[]) => Promise<unknown>,
      ...args: unknown[]
    ) => Promise<unknown>,
  ) => unknown;

  for (const command of ['refresh', 'back', 'forward'] as const) {
    try {
      overwrite(
        command,
        async function (
          this: BidiPreloadBrowser,
          original: (...args: unknown[]) => Promise<unknown>,
          ...args: unknown[]
        ): Promise<unknown> {
          if (isBrowserMode(this) && hasBrowserIpcPreload(this)) {
            await prepareBrowserPreloadForNavigation(this);
          }
          return Reflect.apply(original, this, args);
        },
      );
    } catch {
      // Minimal test doubles may not implement every navigation command.
    }
  }
}

function clearSingleSession(browser: object): void {
  const session = sessions.get(browser);
  if (session) {
    session.cleared = true;
    session.mocks.clear();
    session.stalePreloadIds.clear();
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
