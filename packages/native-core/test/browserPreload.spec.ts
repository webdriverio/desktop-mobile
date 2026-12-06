import { describe, expect, it, vi } from 'vitest';
import {
  type BidiPreloadBrowser,
  buildMocksPreloadFunctionDeclaration,
  clearBrowserPreloadState,
  hasBrowserIpcPreload,
  prepareBrowserPreloadForNavigation,
  registerBrowserIpcPreload,
  syncBrowserPreloadMockConfig,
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
  return {
    isBidi,
    execute: vi.fn(async (_script: string): Promise<unknown> => undefined),
    scriptAddPreloadScript: vi.fn(async (_params: { functionDeclaration: string }) => ({
      script: `preload-${++seq}`,
    })),
    scriptRemovePreloadScript: vi.fn(async (_params: { script: string }) => undefined),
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
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => {}', 'default');
      await syncBrowserPreloadMockReset(browser, 'cmd');
      await syncBrowserPreloadMockUnregister(browser, 'cmd');

      expect(browser.scriptAddPreloadScript).not.toHaveBeenCalled();
      expect(browser.scriptRemovePreloadScript).not.toHaveBeenCalled();
    });

    it('adds, replaces, resets, and removes the mocks preload script as mocks change', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);

      // Register first mock -> adds preload-2
      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { window.__reg__("get_config"); }');
      expect(browser.scriptRemovePreloadScript).not.toHaveBeenCalled();
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(2);
      const regDecl = browser.scriptAddPreloadScript.mock.calls[1][0].functionDeclaration;
      expect(regDecl).toContain('window.__reg__("get_config")');

      // Configure mock -> removes preload-2, adds preload-3 with registration + config
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { window.__cfg__("dark"); }', 'default');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(1);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-2' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(3);
      const cfgDecl = browser.scriptAddPreloadScript.mock.calls[2][0].functionDeclaration;
      expect(cfgDecl).toContain('window.__reg__("get_config")');
      expect(cfgDecl).toContain('window.__cfg__("dark")');

      // Reset mock -> removes preload-3, adds preload-4 with only registration
      await syncBrowserPreloadMockReset(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(2);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-3' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);
      const resetDecl = browser.scriptAddPreloadScript.mock.calls[3][0].functionDeclaration;
      expect(resetDecl).toContain('window.__reg__("get_config")');
      expect(resetDecl).not.toContain('window.__cfg__("dark")');

      // Repeated reset with identical resulting script is a no-op
      await syncBrowserPreloadMockReset(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(2);
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);

      // Unregister last mock -> removes preload-4 and does not register an empty script
      await syncBrowserPreloadMockUnregister(browser, 'get_config');
      expect(browser.scriptRemovePreloadScript).toHaveBeenCalledTimes(3);
      expect(browser.scriptRemovePreloadScript).toHaveBeenLastCalledWith({ script: 'preload-4' });
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);
    });

    it('replaces persistent default setters instead of accumulating them across updates', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { reg(); }');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { def("v1"); }', 'default');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { def("v2"); }', 'default');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { once("o1"); }', 'once');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { def("v3"); }', 'default');

      const finalDecl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(finalDecl).not.toContain('def("v1")');
      expect(finalDecl).not.toContain('def("v2")');
      expect(finalDecl).toContain('def("v3")');
      expect(finalDecl).toContain('once("o1")');
    });

    it('prunes consumed *Once responses before navigation and keeps unconsumed ones', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'get_config', '() => { reg(); }');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { def("fallback"); }', 'default');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { once("first"); }', 'once');
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { once("second"); }', 'once');

      // Page consumed the first one-time response, leaving 1 pending in _implQueue.
      browser.execute.mockResolvedValueOnce({ get_config: 1 });
      await prepareBrowserPreloadForNavigation(browser);

      const afterFirstNav = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(afterFirstNav).not.toContain('once("first")');
      expect(afterFirstNav).toContain('once("second")');
      expect(afterFirstNav).toContain('def("fallback")');

      // Page consumed the remaining one-time response, leaving 0 pending.
      browser.execute.mockResolvedValueOnce({ get_config: 0 });
      await prepareBrowserPreloadForNavigation(browser);

      const afterSecondNav = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(afterSecondNav).not.toContain('once("second")');
      expect(afterSecondNav).toContain('def("fallback")');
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
      await syncBrowserPreloadMockConfig(root, 'shared_cmd', '() => { def("root-val"); }', 'default');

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
        syncBrowserPreloadMockConfig(browser, 'a', '() => { a1(); }', 'default'),
        syncBrowserPreloadMockRegister(browser, 'b', '() => { b(); }'),
      ]);

      // First add (preload-2), then remove preload-2 + add preload-3 containing both mutations.
      // Because the second queued task sees the same resulting script, it skips redundant churn.
      expect(events).toEqual(['add:preload-2', 'remove:preload-2', 'add:preload-3']);
      const finalDecl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(finalDecl).toContain('a1()');
      expect(finalDecl).toContain('b()');
    });

    it('retries transient add failures once and surfaces persistent add failures without poisoning later syncs', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      // Single transient error recovers automatically on retry.
      browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('transient add error'));
      await expect(syncBrowserPreloadMockRegister(browser, 'cmd', '() => { reg(); }')).resolves.toBeUndefined();
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(3);

      // Persistent error (both attempts fail) rejects the caller rather than silently hiding failure.
      browser.scriptAddPreloadScript
        .mockRejectedValueOnce(new Error('persistent add 1'))
        .mockRejectedValueOnce(new Error('persistent add 2'));
      await expect(syncBrowserPreloadMockConfig(browser, 'cmd', '() => { cfg(); }', 'default')).rejects.toThrow(
        'persistent add 2',
      );

      // Queue is not poisoned: a subsequent sync succeeds with full state.
      await expect(
        syncBrowserPreloadMockConfig(browser, 'cmd', '() => { cfg2(); }', 'default'),
      ).resolves.toBeUndefined();
      const decl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(decl).toContain('reg()');
      expect(decl).toContain('cfg2()');
    });

    it('retains failed-removal preload IDs and retries removing them on subsequent syncs', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');
      await syncBrowserPreloadMockRegister(browser, 'cmd', '() => { reg(); }');
      // mocks preload id is 'preload-2'

      // Both attempts to remove 'preload-2' fail on unregister -> caller sees rejection, ID stays tracked.
      browser.scriptRemovePreloadScript
        .mockRejectedValueOnce(new Error('remove failed 1'))
        .mockRejectedValueOnce(new Error('remove failed 2'));
      await expect(syncBrowserPreloadMockUnregister(browser, 'cmd')).rejects.toThrow('remove failed 2');

      // Retrying unregister removes the retained stale 'preload-2' cleanly.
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
          defaultConfigScript: '() => { window.__wdio_mocks__.ping.value = 42; }',
          onceConfigScripts: ['() => { window.__wdio_mocks__.ping.once = "first"; }'],
        },
      ]);

      // Runs safely when __wdio_spy__ is absent
      const emptyWindow: Record<string, unknown> = {};
      new Function('window', `(${declaration})()`)(emptyWindow);
      expect(emptyWindow.__wdio_mocks__).toBeUndefined();

      // Replays registration + default + once in order when __wdio_spy__ is present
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
