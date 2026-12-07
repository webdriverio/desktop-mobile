import { describe, expect, it, vi } from 'vitest';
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
