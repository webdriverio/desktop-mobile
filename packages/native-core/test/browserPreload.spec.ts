import { describe, expect, it, vi } from 'vitest';
import {
  type BidiPreloadBrowser,
  buildMocksPreloadFunctionDeclaration,
  clearBrowserPreloadState,
  hasBrowserIpcPreload,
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
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => {}');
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
      await syncBrowserPreloadMockConfig(browser, 'get_config', '() => { window.__cfg__("dark"); }');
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
        syncBrowserPreloadMockConfig(browser, 'a', '() => { a1(); }'),
        syncBrowserPreloadMockRegister(browser, 'b', '() => { b(); }'),
      ]);

      // First add (preload-2), then remove preload-2 + add preload-3 containing both mutations.
      // Because the second queued task sees the same resulting script, it skips redundant churn.
      expect(events).toEqual(['add:preload-2', 'remove:preload-2', 'add:preload-3']);
      const finalDecl = browser.scriptAddPreloadScript.mock.calls.at(-1)?.[0].functionDeclaration ?? '';
      expect(finalDecl).toContain('a1()');
      expect(finalDecl).toContain('b()');
    });

    it('recovers cleanly when removing or adding the mocks preload fails', async () => {
      const browser = makeFakeBrowser({ isBidi: true });
      await registerBrowserIpcPreload(browser, '/* base */');

      browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('transient add error'));
      await expect(syncBrowserPreloadMockRegister(browser, 'cmd', '() => { reg(); }')).resolves.toBeUndefined();

      // Next mutation succeeds and registers the full state.
      await syncBrowserPreloadMockConfig(browser, 'cmd', '() => { cfg(); }');
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(3);
      const decl = browser.scriptAddPreloadScript.mock.calls[2][0].functionDeclaration;
      expect(decl).toContain('reg()');
      expect(decl).toContain('cfg()');

      // Failure during remove does not prevent adding the updated script.
      browser.scriptRemovePreloadScript.mockRejectedValueOnce(new Error('remove failed'));
      await expect(syncBrowserPreloadMockReset(browser, 'cmd')).resolves.toBeUndefined();
      expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(4);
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
          configScripts: ['() => { window.__wdio_mocks__.ping.value = 42; }'],
        },
      ]);

      // Runs safely when __wdio_spy__ is absent
      const emptyWindow: Record<string, unknown> = {};
      new Function('window', `(${declaration})()`)(emptyWindow);
      expect(emptyWindow.__wdio_mocks__).toBeUndefined();

      // Replays registration + config in order when __wdio_spy__ is present
      const liveWindow: Record<string, unknown> = {
        __wdio_spy__: { fn: () => ({}) },
        __wdio_mocks__: {},
      };
      new Function('window', `(${declaration})()`)(liveWindow);
      expect((liveWindow.__wdio_mocks__ as Record<string, { value?: number }>).ping?.value).toBe(42);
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
