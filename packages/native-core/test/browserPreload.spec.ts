import { describe, expect, it, vi } from 'vitest';
import { WDIO_MOCK_SETUP_SCRIPT } from '../../native-spy/src/interceptor/injection.js';
import {
  type BidiPreloadBrowser,
  buildMocksPreloadFunctionDeclaration,
  clearBrowserPreloadState,
  hasBrowserIpcPreload,
  patchBrowserPreloadNavigationCommands,
  prepareBrowserPreloadForNavigation,
  registerBrowserIpcPreload,
  snapshotBrowserPreloadOnceVersions,
  syncBrowserPreloadMockConfig,
  syncBrowserPreloadMockPruneOnce,
  syncBrowserPreloadMockRegister,
  syncBrowserPreloadMockReset,
  syncBrowserPreloadMockUnregister,
} from '../src/browserPreload.js';

vi.mock('@wdio/native-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-utils')>()),
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
  })),
}));

function makeFakeBrowser({ isBidi = true }: { isBidi?: boolean } = {}) {
  let seq = 0;
  const overrides = new Map<string, (...args: any[]) => Promise<unknown>>();
  return {
    isBidi,
    execute: vi.fn(async (_script: string): Promise<unknown> => undefined),
    scriptAddPreloadScript: vi.fn(async (_params: { functionDeclaration: string }) => ({
      script: `preload-${++seq}`,
    })),
    scriptRemovePreloadScript: vi.fn(async (_params: { script: string }) => undefined),
    overwriteCommand: vi.fn((name: string, fn: (...args: any[]) => Promise<unknown>) => {
      overrides.set(name, fn);
    }),
    overrides,
  };
}

describe('browserPreload', () => {
  describe('registerBrowserIpcPreload', () => {
    it('returns false and skips registration when session is not BiDi', async () => {
      const browser = makeFakeBrowser({ isBidi: false });

      await expect(registerBrowserIpcPreload(browser, '/* inject */')).resolves.toBe(false);
      expect(browser.scriptAddPreloadScript).not.toHaveBeenCalled();
      expect(hasBrowserIpcPreload(browser)).toBe(false);
    });

    it('wraps the injection script in an arrow declaration and tracks the session on BiDi', async () => {
      const browser = makeFakeBrowser({ isBidi: true });

      await expect(registerBrowserIpcPreload(browser, '(function() { window.__shim__ = true; })()')).resolves.toBe(
        true,
      );
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledWith({
        functionDeclaration: '() => {\n(function() { window.__shim__ = true; })()\n}',
      });
      expect(hasBrowserIpcPreload(browser)).toBe(true);
    });

    it('swallows registration errors and leaves the session untracked', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('bidi failed'));

      await expect(registerBrowserIpcPreload(browser, '/* inject */')).resolves.toBe(false);
      expect(hasBrowserIpcPreload(browser)).toBe(false);
    });
  });

  describe('mock preload syncing', () => {
    it('no-ops all sync helpers when no BiDi preload is active', async () => {
      const browser = makeFakeBrowser({ isBidi: false });

      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => {}');
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => {}', 'value');
      await syncBrowserPreloadMockReset(browser, 'cmd');
      await syncBrowserPreloadMockUnregister(browser, 'cmd');
      await syncBrowserPreloadMockPruneOnce(browser, { cmd: 0 });

      expect(browser.scriptAddPreloadScript).not.toHaveBeenCalled();
      expect(browser.scriptRemovePreloadScript).not.toHaveBeenCalled();
    });

    it('adds, replaces, resets, and removes the mocks preload script as mocks change', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);

      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { window.__reg__("get_config"); }');
      expect(browser.scriptRemovePreloadScript).not.toHaveBeenCalled();
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(2);

      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { window.__cfg__("dark"); }', 'value');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(1);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-2' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(3);
      const cfgDecl = browser.scriptAddPreloadScript.mock.calls[2][0].functionDeclaration;
      expect(cfgDecl).toContain('window.__reg__("get_config")');
      expect(cfgDecl).toContain('window.__cfg__("dark")');

      await syncBrowserPreloadMockReset(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(2);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-3' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);
      const resetDecl = browser.scriptAddPreloadScript.mock.calls[3][0].functionDeclaration;
      expect(resetDecl).not.toContain('window.__cfg__("dark")');

      // Repeated reset with identical resulting script is a no-op
      await syncBrowserPreloadMockReset(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(2);
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);

      await syncBrowserPreloadMockUnregister(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(3);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-4' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);
    });

    it('replaces persistent setters in O(1) while preserving mockImplementation precedence over mockReturnThis', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { reg(); }');

      // mockImplementation followed by mockReturnThis keeps mockImplementation active (matching runtime spy).
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { impl("v"); }', 'implementation');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { retThis(); }', 'returnThis');
      let decl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(decl).toContain('impl("v")');
      expect(decl).not.toContain('retThis()');

      // A value setter clears mockImplementation, so a subsequent mockReturnThis takes effect.
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { val("v1"); }', 'value');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { val("v2"); }', 'value');
      decl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(decl).not.toContain('impl("v")');
      expect(decl).not.toContain('val("v1")');
      expect(decl).toContain('val("v2")');

      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { retThis(); }', 'returnThis');
      decl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(decl).not.toContain('val("v2")');
      expect(decl).toContain('retThis()');
    });

    it('prunes consumed *Once responses via update sync and before url/refresh/back/forward navigation', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { reg(); }');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { def("fallback"); }', 'value');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { once("first"); }', 'once');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { once("second"); }', 'once');

      // Prune via mock.update() / batch sync (covers in-page navigation without browser.url()).
      await syncBrowserPreloadMockPruneOnce(browser, { get_config: 1 });
      const afterUpdatePrune = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(afterUpdatePrune).not.toContain('once("first")');
      expect(afterUpdatePrune).toContain('once("second")');
      expect(afterUpdatePrune).toContain('def("fallback")');

      // Prune via refresh() navigation hook.
      patchBrowserPreloadNavigationCommands(browser, () => true);
      browser.execute.mockResolvedValueOnce({ get_config: 0 });
      const refreshOverride = browser.overrides.get('refresh');
      expect(refreshOverride).toBeDefined();
      const origRefresh = vi.fn().mockResolvedValue(undefined);
      await refreshOverride?.call(browser, origRefresh);
      expect(origRefresh).toHaveBeenCalledOnce();

      const afterRefresh = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(afterRefresh).not.toContain('once("second")');
      expect(afterRefresh).toContain('def("fallback")');
    });

    it('applies multiremote root mock mutations to every active BiDi instance', async () => {
      const instanceA = makeFakeBrowser({ isBidi: true });
      const instanceB = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(instanceA, '/* base A */');
      await registerBrowserIpcPreload(instanceB, '/* base B */');

      const root = {
        isMultiremote: true,
        instances: ['a', 'b'],
        getInstance: (name: string) => (name === 'a' ? instanceA : instanceB),
      } as unknown as BidiPreloadBrowser;

      expect(hasBrowserIpcPreload(root)).toBe(true);
      await syncBrowserPreloadMockRegister(root, 'shared_cmd', '() => { reg("shared_cmd"); }');
      await syncBrowserPreloadMockConfig(root, 'shared_cmd', '() => { def("root-val"); }', 'value');

      for (const inst of [instanceA, instanceB]) {
        const decl = inst.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
        expect(decl).toContain('reg("shared_cmd")');
        expect(decl).toContain('def("root-val")');
      }

      await syncBrowserPreloadMockUnregister(root, 'shared_cmd');
      expect(instanceA.scriptRemovePreloadScript).toHaveBeenCalled();
      expect(instanceB.scriptRemovePreloadScript).toHaveBeenCalled();
    });

    it('serializes concurrent mutations and removes each prior preload before adding the next', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      const events: string[] = [];
      let nextId = 2;
      browser.scriptAddPreloadScript.mockImplementation(async () => {
        const id = `preload-${nextId++}`;
        events.push(`add:${id}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        return { script: id };
      });
      browser.scriptRemovePreloadScript.mockImplementation(async ({ script }) => {
        events.push(`remove:${script}`);
      });

      await syncBrowserPreloadMockRegister(browser, 'a', '() => { a(); }');
      await Promise.all([
        syncBrowserPreloadMockConfig(browser, 'a', '() => { a1(); }', 'value'),
        syncBrowserPreloadMockRegister(browser, 'b', '() => { b(); }'),
      ]);

      expect(events).toEqual(['add:preload-2', 'remove:preload-2', 'add:preload-3']);
      const finalDecl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(finalDecl).toContain('a1()');
      expect(finalDecl).toContain('b()');
    });

    it('retries transient add failures once and surfaces persistent add failures without poisoning later syncs', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('transient add error'));
      await expect(syncBrowserPreloadMockRegister(browser, 'cmd', '() => { reg(); }')).resolves.toBeUndefined();
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(3);

      browser.scriptAddPreloadScript
        .mockRejectedValueOnce(new Error('persistent add 1'))
        .mockRejectedValueOnce(new Error('persistent add 2'));
      await expect(syncBrowserPreloadMockConfig(browser, 'cmd', '() => { cfg(); }', 'value')).rejects.toThrow(
        'persistent add 2',
      );

      await expect(syncBrowserPreloadMockConfig(browser, 'cmd', '() => { cfg2(); }', 'value')).resolves.toBeUndefined();
      const decl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(decl).toContain('reg()');
      expect(decl).toContain('cfg2()');
    });

    it('retains failed-removal preload IDs and retries removing them on subsequent syncs', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => { reg(); }');

      browser.scriptRemovePreloadScript
        .mockRejectedValueOnce(new Error('remove failed 1'))
        .mockRejectedValueOnce(new Error('remove failed 2'));
      await expect(syncBrowserPreloadMockUnregister(browser, 'cmd')).rejects.toThrow('remove failed 2');

      await expect(syncBrowserPreloadMockUnregister(browser, 'cmd')).resolves.toBeUndefined();
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-2' });
    });

    it('clears state for single and multiremote sessions without calling BiDi teardown commands', async () => {
      const instanceA = makeFakeBrowser({ isBidi: true });
      const instanceB = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(instanceA, '/* base A */');
      await registerBrowserIpcPreload(instanceB, '/* base B */');
      await syncBrowserPreloadMockRegister(instanceA, 'cmd', '() => {}');

      const root = {
        isMultiremote: true,
        instances: ['a', 'b'],
        getInstance: (name: string) => (name === 'a' ? instanceA : instanceB),
      };

      instanceA.scriptRemovePreloadScript.mockClear();
      instanceB.scriptRemovePreloadScript.mockClear();

      clearBrowserPreloadState(root);

      expect(hasBrowserIpcPreload(instanceA)).toBe(false);
      expect(hasBrowserIpcPreload(instanceB)).toBe(false);
      expect(instanceA.scriptRemovePreloadScript).not.toHaveBeenCalled();
      expect(instanceB.scriptRemovePreloadScript).not.toHaveBeenCalled();
    });

    it('ignores in-flight sync results that settle after clearBrowserPreloadState', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      let resolveAdd!: (val: { script: string }) => void;
      browser.scriptAddPreloadScript.mockImplementationOnce(
        () =>
          new Promise<{ script: string }>((resolve) => {
            resolveAdd = resolve;
          }),
      );

      const pending = syncBrowserPreloadMockRegister(browser, 'cmd', '() => {}');
      await Promise.resolve();
      clearBrowserPreloadState(browser);
      resolveAdd({ script: 'stale-preload' });
      await pending;

      expect(hasBrowserIpcPreload(browser)).toBe(false);
    });
  });

  describe('buildMocksPreloadFunctionDeclaration', () => {
    it('executes cleanly against a fresh window with __wdio_spy__ and guards when spy is absent', () => {
      const declaration = buildMocksPreloadFunctionDeclaration([
        {
          registrationScript: '() => { window.__wdio_mocks__.ping = window.__wdio_spy__.fn(); }',
          defaultValueScript: '() => { window.__wdio_mocks__.ping.value = 42; }',
          onceConfigScripts: ['() => { window.__wdio_mocks__.ping.once = "first"; }'],
        },
      ]);

      const emptyWindow: Record<string, unknown> = {};
      new Function('window', `(${declaration})()`)(emptyWindow);
      expect(emptyWindow.__wdio_mocks__).toBeUndefined();

      const liveWindow: Record<string, unknown> = {
        __wdio_spy__: { fn: () => ({}) },
        __wdio_mocks__: {},
      };
      new Function('window', `(${declaration})()`)(liveWindow);
      const ping = (liveWindow.__wdio_mocks__ as Record<string, { value?: number; once?: string }>).ping;
      expect(ping?.value).toBe(42);
      expect(ping?.once).toBe('first');
    });
  });

  describe('prepareBrowserPreloadForNavigation', () => {
    it('no-ops cleanly when no mocks have pending *Once queues', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => {}');
      browser.execute.mockClear();

      await prepareBrowserPreloadForNavigation(browser);
      expect(browser.execute).not.toHaveBeenCalled();
    });

    it('preserves a *Once response queued while a pre-navigation count read is in flight', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => { /* reg */ }');
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => { /* once-1 */ }', 'once');

      let resolveRead!: (value: Record<string, number>) => void;
      browser.execute.mockImplementationOnce(
        () =>
          new Promise<Record<string, number>>((resolve) => {
            resolveRead = resolve;
          }),
      );

      const navPromise = prepareBrowserPreloadForNavigation(browser);
      await Promise.resolve();

      // Concurrent *Once setter arrives while the read is still in flight.
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => { /* once-2 */ }', 'once');
      const callsBeforeResolve = browser.scriptAddPreloadScript.mock.calls.length;

      // The in-flight read returns 0 (the pre-setter count); version guard must skip pruning.
      resolveRead({ cmd: 0 });
      await navPromise;

      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(callsBeforeResolve);
      const lastScript = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(lastScript).toContain('/* once-2 */');
    });
  });

  describe('syncBrowserPreloadMockPruneOnce version guard', () => {
    it('does not prune a *Once response added after snapshotBrowserPreloadOnceVersions was captured', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => { /* reg */ }');
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => { /* once-1 */ }', 'once');

      const snapshotBeforeSetter = snapshotBrowserPreloadOnceVersions(browser);

      // A concurrent setter appends a new one-time response before the stale prune lands.
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => { /* once-next */ }', 'once');
      const callsAfterSetter = browser.scriptAddPreloadScript.mock.calls.length;

      await syncBrowserPreloadMockPruneOnce(browser, { cmd: 0 }, snapshotBeforeSetter);
      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(callsAfterSetter);

      // A fresh snapshot captured after the setter does prune once consumed.
      const freshSnapshot = snapshotBrowserPreloadOnceVersions(browser);
      await syncBrowserPreloadMockPruneOnce(browser, { cmd: 0 }, freshSnapshot);
      const latestScript = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(latestScript).not.toContain('/* once-next */');
    });
  });

  describe('page-initiated navigation *Once consumption tracking', () => {
    function createFakeStorage() {
      const store = new Map<string, string>();
      return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, String(value));
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      };
    }

    function createWindowRealm(
      storage: ReturnType<typeof createFakeStorage> | { getItem: () => never; setItem: () => never },
    ) {
      const win: Record<string, unknown> = { sessionStorage: storage };
      const runInWindow = (code: string) => {
        const fn = new Function('window', code);
        return fn(win);
      };
      return { win, runInWindow };
    }

    function getLatestPreloadBodies(browser: ReturnType<typeof makeFakeBrowser>): string[] {
      const calls = browser.scriptAddPreloadScript.mock.calls;
      const base = calls[0]?.[0].functionDeclaration ?? '';
      const mocks = calls.at(-1)?.[0].functionDeclaration ?? '';
      return [base, mocks];
    }

    it('does not replay a consumed *Once response after a page-initiated navigation without browser.url() or mock.update()', async () => {
      const storage = createFakeStorage();
      let activeRealm = createWindowRealm(storage);

      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => activeRealm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      // Initial page load runs base injection.
      activeRealm.runInWindow(baseInjection);

      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const defaultScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValue('default'); }`;
      const onceScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('first'); }`;

      activeRealm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      activeRealm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      activeRealm.runInWindow(`(${onceScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', onceScript, 'once');

      // Page 1 consumes the one-time response.
      const page1Mocks = activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>;
      expect(page1Mocks.cmd()).toBe('first');

      // Simulate a page-initiated navigation (e.g. clicking a link) — NO browser.url() and NO mock.update().
      activeRealm = createWindowRealm(storage);
      const [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      activeRealm.runInWindow(`(${basePreload})();`);
      activeRealm.runInWindow(`(${mocksPreload})();`);

      const page2Mocks = activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>;
      expect(page2Mocks.cmd()).toBe('default');
    });

    it('replays only remaining *Once responses across multiple page-initiated navigations and avoids double-skipping after Node prune', async () => {
      const storage = createFakeStorage();
      let activeRealm = createWindowRealm(storage);

      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => activeRealm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      activeRealm.runInWindow(baseInjection);

      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const defaultScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValue('default'); }`;
      const once1 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('first'); }`;
      const once2 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('second'); }`;

      activeRealm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      activeRealm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      activeRealm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');
      activeRealm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');

      // Consume 'first' on page 1, then Node prunes the consumed entry (e.g. via mock.update()).
      expect((activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('first');
      await syncBrowserPreloadMockPruneOnce(browser, { cmd: 1 });

      // Page-initiated navigation to page 2 must still deliver 'second' (no double-skipping).
      activeRealm = createWindowRealm(storage);
      let [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      activeRealm.runInWindow(`(${basePreload})();`);
      activeRealm.runInWindow(`(${mocksPreload})();`);

      const page2Mocks = activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>;
      expect(page2Mocks.cmd()).toBe('second');

      // Another page-initiated navigation to page 3 must fall through to 'default'.
      activeRealm = createWindowRealm(storage);
      [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      activeRealm.runInWindow(`(${basePreload})();`);
      activeRealm.runInWindow(`(${mocksPreload})();`);

      const page3Mocks = activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>;
      expect(page3Mocks.cmd()).toBe('default');

      // Resetting starts a fresh epoch so a new *Once response works cleanly on later navigations.
      await syncBrowserPreloadMockReset(browser, 'cmd');
      activeRealm.runInWindow(`window.__wdio_mocks__['cmd'].mockReset();`);
      const freshOnce = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('fresh'); }`;
      activeRealm.runInWindow(`(${freshOnce})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', freshOnce, 'once');

      activeRealm = createWindowRealm(storage);
      [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      activeRealm.runInWindow(`(${basePreload})();`);
      activeRealm.runInWindow(`(${mocksPreload})();`);

      const page4Mocks = activeRealm.win.__wdio_mocks__ as Record<string, () => unknown>;
      expect(page4Mocks.cmd()).toBe('fresh');
    });

    it('degrades gracefully when sessionStorage throws SecurityError', async () => {
      const blockedStorage = {
        getItem: () => {
          throw new Error('SecurityError');
        },
        setItem: () => {
          throw new Error('SecurityError');
        },
      };
      const realm = createWindowRealm(blockedStorage);
      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);
      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const onceScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('first'); }`;
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${onceScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', onceScript, 'once');

      const [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      const nextRealm = createWindowRealm(blockedStorage);
      expect(() => {
        nextRealm.runInWindow(`(${basePreload})();`);
        nextRealm.runInWindow(`(${mocksPreload})();`);
      }).not.toThrow();
      expect((nextRealm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('first');
    });

    it('preserves pending *Once count during async withImplementation so pruning cannot drop suspended responses', async () => {
      const storage = createFakeStorage();
      const realm = createWindowRealm(storage);
      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);
      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const onceScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('suspended-once'); }`;
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${onceScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', onceScript, 'once');

      const mockObj = (realm.win.__wdio_mocks__ as Record<string, Record<string, unknown>>).cmd as {
        (): unknown;
        __wdioPendingOnceCount: number;
        withImplementation: (fn: () => unknown, cb: () => Promise<unknown>) => Promise<unknown>;
      };

      let release!: () => void;
      const pending = mockObj.withImplementation(
        () => 'temp',
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );

      // While withImplementation is active, __wdioPendingOnceCount still reports the suspended 1 entry.
      expect(mockObj()).toBe('temp');
      expect(mockObj.__wdioPendingOnceCount).toBe(1);
      const callsBefore = browser.scriptAddPreloadScript.mock.calls.length;
      await prepareBrowserPreloadForNavigation(browser);
      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(callsBefore);

      release();
      await pending;
      expect(mockObj()).toBe('suspended-once');
    });

    it('retries hook installation after a failed execute and keeps onceQueueVersion monotonic across re-registration', async () => {
      const storage = createFakeStorage();
      let realm = createWindowRealm(storage);
      const browser = makeFakeBrowser({ isBidi: true });

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);
      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const once1 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('a'); }`;
      const once2 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('b'); }`;

      // First *Once fails execute() so hook attachment must retry on the second *Once.
      browser.execute.mockRejectedValueOnce(new Error('transient execute failure'));
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');

      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));
      realm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');

      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('a');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('b');

      // Snapshot before re-registering must not prune a newly registered mock's *Once entry.
      const staleSnapshot = snapshotBrowserPreloadOnceVersions(browser);
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');
      const callsAfterReReg = browser.scriptAddPreloadScript.mock.calls.length;
      await syncBrowserPreloadMockPruneOnce(browser, { cmd: 0 }, staleSnapshot);
      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(callsAfterReReg);

      // Navigate after re-registration and verify the new epoch replays 'a'.
      realm = createWindowRealm(storage);
      const [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('a');
    });

    it('preserves new *Once responses when a mock is unregistered and recreated even if stale sessionStorage remains', async () => {
      const storage = createFakeStorage();
      let realm = createWindowRealm(storage);
      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);

      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const defaultScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValue('default'); }`;
      const once1 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('first-lifecycle'); }`;
      const once2 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('second-lifecycle'); }`;

      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      realm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');

      // Consume the one-time response in lifecycle 1 (persists epoch counter in sessionStorage).
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('first-lifecycle');

      // Unregister while execute() fails so the stale sessionStorage entry stays intact.
      browser.execute.mockRejectedValueOnce(new Error('page navigating during restore'));
      await syncBrowserPreloadMockUnregister(browser, 'cmd');

      // Recreate the same mock name and configure a new one-time response.
      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      realm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');

      // Navigate to a fresh page: the new lifecycle must get a fresh epoch and replay 'second-lifecycle'.
      realm = createWindowRealm(storage);
      const [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('second-lifecycle');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('default');

      // A subsequent page-initiated navigation must not replay the now-consumed 'second-lifecycle'.
      realm = createWindowRealm(storage);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('default');
    });

    it('re-attaches the consumption hook when a new *Once response is configured on a later page after prior *Once entries were pruned', async () => {
      const storage = createFakeStorage();
      let realm = createWindowRealm(storage);
      const browser = makeFakeBrowser({ isBidi: true });
      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);

      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const defaultScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValue('default'); }`;
      const once1 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('page1-once'); }`;
      const once2 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('page2-once'); }`;

      // Page 1: configure and consume once1, then navigate via browser.url() (prunes onceConfigScripts to []).
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      realm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('page1-once');

      await prepareBrowserPreloadForNavigation(browser);
      realm = createWindowRealm(storage);
      let [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);

      // Page 2: configure and consume once2, then navigate via an in-page link (no prepareBrowserPreloadForNavigation).
      realm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('page2-once');

      // Page 3: once2 must NOT replay after in-page navigation.
      realm = createWindowRealm(storage);
      [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('default');
    });

    it('tracks additional *Once responses after an unpruned in-page navigation and ignores stale out-of-order cleanup/install scripts', async () => {
      const storage = createFakeStorage();
      let realm = createWindowRealm(storage);
      const browser = makeFakeBrowser({ isBidi: true });
      const deferredScripts: Array<{ script: string; resolve: () => void }> = [];

      const baseInjection = `(function() {\n${WDIO_MOCK_SETUP_SCRIPT}\n})();`;
      await registerBrowserIpcPreload(browser, baseInjection);
      realm.runInWindow(baseInjection);

      const regScript = `() => { window.__wdio_mocks__['cmd'] = window.__wdio_spy__.fn().mockName('cmd'); }`;
      const defaultScript = `() => { window.__wdio_mocks__['cmd'].mockReturnValue('default'); }`;
      const once1 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('p1-once'); }`;
      const once2 = `() => { window.__wdio_mocks__['cmd'].mockReturnValueOnce('p2-once'); }`;

      browser.execute.mockImplementation(async (script: string) => realm.runInWindow(script));

      // Scenario 2c: consume once1 on page 1 -> unpruned in-page navigation to page 2 -> add & consume once2 -> navigate to page 3.
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      realm.runInWindow(`(${once1})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once1, 'once');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('p1-once');

      // In-page navigation (no prepareBrowserPreloadForNavigation / no Node-side prune).
      realm = createWindowRealm(storage);
      let [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);

      realm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('p2-once');

      realm = createWindowRealm(storage);
      [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('default');

      // Out-of-order cleanup from an older lifecycle must not clobber a recreated mock's epoch or hook.
      browser.execute.mockImplementationOnce(
        (script: string) =>
          new Promise<void>((resolve) => {
            deferredScripts.push({ script, resolve });
          }),
      );
      const delayedUnregister = syncBrowserPreloadMockUnregister(browser, 'cmd');

      // Recreate and configure a new *Once while old unregister cleanup is still in flight.
      realm.runInWindow(`(${regScript})();`);
      await syncBrowserPreloadMockRegister(browser, 'cmd', regScript);
      realm.runInWindow(`(${defaultScript})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', defaultScript, 'value');
      realm.runInWindow(`(${once2})();`);
      await syncBrowserPreloadMockConfig(browser, 'cmd', once2, 'once');

      // Now let the stale unregister cleanup script execute late against the active page.
      expect(deferredScripts).toHaveLength(1);
      realm.runInWindow(deferredScripts[0].script);
      deferredScripts[0].resolve();
      await delayedUnregister;

      // Consume the new lifecycle's once2; hook must still be intact so page navigation does not replay it.
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('p2-once');
      realm = createWindowRealm(storage);
      [basePreload, mocksPreload] = getLatestPreloadBodies(browser);
      realm.runInWindow(`(${basePreload})();`);
      realm.runInWindow(`(${mocksPreload})();`);
      expect((realm.win.__wdio_mocks__ as Record<string, () => unknown>).cmd()).toBe('default');
    });
    it('rebuilds remaining mocks preload when retrying unregister after remove succeeded and add failed', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      const regA = `() => { window.__wdio_mocks__['a'] = 'mockA'; }`;
      const regB = `() => { window.__wdio_mocks__['b'] = 'mockB'; }`;
      await syncBrowserPreloadMockRegister(browser, 'a', regA);
      await syncBrowserPreloadMockRegister(browser, 'b', regB);

      // Fail both attempts (initial + single retry) of adding the B-only preload after removing the shared A+B preload.
      browser.scriptAddPreloadScript
        .mockRejectedValueOnce(new Error('transient add failure 1'))
        .mockRejectedValueOnce(new Error('transient add failure 2'));

      await expect(syncBrowserPreloadMockUnregister(browser, 'a')).rejects.toThrow('transient add failure 2');
      const addCallsAfterFailure = browser.scriptAddPreloadScript.mock.calls.length;

      // Retrying unregister for 'a' must detect that the remaining 'b' preload is not installed and rebuild it.
      await expect(syncBrowserPreloadMockUnregister(browser, 'a')).resolves.toBeUndefined();
      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(addCallsAfterFailure + 1);
      const rebuiltBody = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(rebuiltBody).toContain('mockB');
      expect(rebuiltBody).not.toContain('mockA');

      // Once synchronized, another redundant unregister for 'a' is a no-op.
      const addCallsAfterRebuild = browser.scriptAddPreloadScript.mock.calls.length;
      await expect(syncBrowserPreloadMockUnregister(browser, 'a')).resolves.toBeUndefined();
      expect(browser.scriptAddPreloadScript.mock.calls.length).toBe(addCallsAfterRebuild);
    });
  });

  describe('BidiPreloadBrowser compatibility', () => {
    it('accepts a browser without scriptRemovePreloadScript', async () => {
      const minimal: BidiPreloadBrowser = {
        isBidi: true,
        scriptAddPreloadScript: vi.fn().mockResolvedValue({ script: 'id-1' }),
      };

      await expect(registerBrowserIpcPreload(minimal, '/* base */')).resolves.toBe(true);
      await expect(syncBrowserPreloadMockRegister(minimal, 'cmd', '() => {}')).resolves.toBeUndefined();
      await expect(syncBrowserPreloadMockReset(minimal, 'cmd')).resolves.toBeUndefined();
    });
  });
});
