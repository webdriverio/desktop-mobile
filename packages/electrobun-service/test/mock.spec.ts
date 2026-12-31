import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock at the boundary — the bridge — not the local modules. send() runs the
// emitted Runtime.evaluate expression in a Node vm sandbox holding a shared
// `window`, so the actual inner-recorder JS (innerRecorder.ts) is exercised
// end-to-end: install → record real calls → read-back → impl/return/clear/etc.
// (No CEF in unit tests; the in-webview round-trip itself is only fully proven
// against a real app — see the E2E-validation gap note in the PR.)
vi.mock('@wdio/native-cdp-bridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-cdp-bridge')>()),
  MultiTargetCdpBridge: class {},
}));

import { createMock } from '../src/mock.js';
import { ElectrobunMockStore } from '../src/mockStore.js';
import type { ActiveMockWindow } from '../src/mockWindow.js';

interface FakeWindow {
  __WDIO_ELECTROBUN_MOCKS__?: Record<string, unknown>;
  [key: string]: unknown;
}

/**
 * A bridge whose `send('Runtime.evaluate', { expression })` runs the expression
 * against a persistent sandbox. The expression form the service emits is
 * `(function(){ ... })()` / `(async()=>{...})()`, which `vm.runInContext`
 * evaluates and returns. Results are JSON-cloned to mimic CDP returnByValue.
 */
function makeBridge(initialWindow: FakeWindow = {}): {
  activeWindow: ActiveMockWindow;
  send: ReturnType<typeof vi.fn>;
  window: FakeWindow;
} {
  const window = initialWindow;
  const sandbox: { window: FakeWindow } = { window };
  // Inside the page `window.x` and bare `x` are the same global; expose both.
  vm.createContext(sandbox);
  Object.defineProperty(sandbox, 'globalThis', { value: sandbox });

  const send = vi.fn(async (method: string, params: { expression: string }) => {
    if (method !== 'Runtime.evaluate') {
      throw new Error(`unexpected CDP method ${method}`);
    }
    let resolved: unknown;
    try {
      resolved = await Promise.resolve(vm.runInContext(params.expression, sandbox));
    } catch (error) {
      // Like CDP, report a thrown or rejected script as exceptionDetails rather than failing the call.
      const description = error instanceof Error ? (error.stack ?? String(error)) : String(error);
      return { exceptionDetails: { text: 'Uncaught', exception: { description } } };
    }
    // returnByValue semantics: serialise then revive.
    const cloned = resolved === undefined ? undefined : JSON.parse(JSON.stringify(resolved));
    return { result: { value: cloned } };
  });

  const activeWindow: ActiveMockWindow = async () => ({ bridge: { send }, isOpen: async () => true });
  return { activeWindow, send, window };
}

// Two chains whose nodes link to each other and back, like React fibers and their alternates.
function crossLinked(depth: number) {
  type Node = { child?: Node; alternate?: Node };
  const a: Node[] = Array.from({ length: depth }, () => ({}));
  const b: Node[] = Array.from({ length: depth }, () => ({}));
  for (let i = 0; i < depth; i++) {
    a[i].alternate = b[i];
    b[i].alternate = a[i];
    a[i].child = a[i + 1];
    b[i].child = b[i + 1];
  }
  return a[0];
}

describe('createMock (Electrobun mocking)', () => {
  let store: ElectrobunMockStore;

  beforeEach(() => {
    store = new ElectrobunMockStore();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('install', () => {
    it('should inject the inner recorder over the dotted target path on mock()', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });

      await createMock('api.fetchData', activeWindow, store);

      const reg = window.__WDIO_ELECTROBUN_MOCKS__ as Record<string, { original: unknown }>;
      expect(reg['api.fetchData']).toBeDefined();
      // The live function is now the spy, not the original.
      expect((window.api as { fetchData: unknown }).fetchData).not.toBe(reg['api.fetchData'].original);
    });

    it('should register the outer mock in the store and flag it as an electrobun mock', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 1 } });

      const mock = await createMock('api.fetchData', activeWindow, store);

      expect(store.getMock('api.fetchData')).toBe(mock);
      expect((mock as unknown as { __isElectrobunMock: boolean }).__isElectrobunMock).toBe(true);
      expect(mock.getMockName()).toBe('electrobun.api.fetchData');
    });

    it('should reject a target that is not a valid dotted property path', async () => {
      const { activeWindow, send } = makeBridge({ api: { fetchData: () => 1 } });

      await expect(createMock("api['fetch-data']", activeWindow, store)).rejects.toThrow(/valid dotted property path/);
      await expect(createMock("x'); doEvil(); //", activeWindow, store)).rejects.toThrow(/valid dotted property path/);
      // Rejected before any script reaches the page.
      expect(send).not.toHaveBeenCalled();
    });

    it('should throw inside the page when the target is not a function', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: 42 } });

      await expect(createMock('api.fetchData', activeWindow, store)).rejects.toThrow(/is not a function/);
    });

    it('should return the existing handle (idempotent install) when re-mocking the same target', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 1 } });

      const first = await createMock('api.fetchData', activeWindow, store);
      const second = await createMock('api.fetchData', activeWindow, store);

      expect(second).toBe(first);
      expect(store.getMocks()).toHaveLength(1);
    });

    it('should reset the existing mock when re-mocking the same target', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const first = await createMock('api.fetchData', activeWindow, store);
      await first.mockReturnValue(7);
      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      spy();
      await first.update();
      expect(first.mock.calls).toHaveLength(1);

      const second = await createMock('api.fetchData', activeWindow, store);

      expect(second.mock.calls).toHaveLength(0);
      await second.update();
      expect(second.mock.calls).toHaveLength(0);
      expect(spy()).toBeUndefined();
      expect(second.getMockName()).toBe('electrobun.api.fetchData');
    });

    it('should reinstall the recorder when re-mocking after a page reload', async () => {
      const original = (): number => 1;
      const { activeWindow, window } = makeBridge({ api: { fetchData: original } });
      const first = await createMock('api.fetchData', activeWindow, store);
      await first.mockReturnValue(7);

      // A reload clears the registry, and the page defines its own function again.
      delete window.__WDIO_ELECTROBUN_MOCKS__;
      (window.api as { fetchData: unknown }).fetchData = original;

      const second = await createMock('api.fetchData', activeWindow, store);

      expect(second).toBe(first);
      expect(window.__WDIO_ELECTROBUN_MOCKS__?.['api.fetchData']).toBeDefined();
      expect((window.api as { fetchData: () => unknown }).fetchData()).toBeUndefined();
    });
  });

  describe('update', () => {
    it('should read inner call data back and populate the outer mock.calls/results', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      // Drive real calls through the installed spy in the page.
      const spy = (window.api as { fetchData: (...a: unknown[]) => unknown }).fetchData;
      spy('a', 1);
      spy('b', 2);

      await mock.update();

      expect(mock.mock.calls).toEqual([
        ['a', 1],
        ['b', 2],
      ]);
      expect(mock.mock.results).toHaveLength(2);
      expect(mock.mock.invocationCallOrder).toHaveLength(2);
    });

    it('should keep undefined arguments, nested or not, instead of turning them into null', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const spy = (window.api as { fetchData: (...a: unknown[]) => unknown }).fetchData;

      spy({ a: 1 }, undefined);
      spy([1, undefined], { b: undefined }, null);

      await mock.update();

      expect(mock.mock.calls).toStrictEqual([
        [{ a: 1 }, undefined],
        [[1, undefined], { b: undefined }, null],
      ]);
      expect(mock).toHaveBeenCalledWith({ a: 1 }, undefined);
    });

    it('should read an object in each call that passes it, and limit the copies in a linked graph', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const spy = (window.api as { fetchData: (...a: unknown[]) => unknown }).fetchData;
      const cfg = { a: 1 };

      spy(cfg);
      spy(cfg);
      spy(crossLinked(20));

      await mock.update();

      expect(mock.mock.calls.slice(0, 2)).toStrictEqual([[{ a: 1 }], [{ a: 1 }]]);
      // Without a limit, each level would double the size
      expect(JSON.stringify(mock.mock.calls[2]).length).toBeLessThan(1_000_000);
    });

    it('should replace outer state wholesale when the inner history shrinks', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const spy = (window.api as { fetchData: (...a: unknown[]) => unknown }).fetchData;

      spy('x');
      await mock.update();
      expect(mock.mock.calls).toEqual([['x']]);

      await mock.mockClear();
      await mock.update();
      expect(mock.mock.calls).toEqual([]);
    });
  });

  describe('behaviour setters push to the inner recorder', () => {
    it('should make the inner spy return the mockReturnValue', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockReturnValue(99);

      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      expect(spy()).toBe(99);
    });

    it('should make the inner spy resolve the mockResolvedValue', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockResolvedValue({ ok: true });

      const spy = (window.api as { fetchData: () => Promise<unknown> }).fetchData;
      await expect(spy()).resolves.toEqual({ ok: true });
    });

    it('should reconstruct an Error for mockRejectedValue inside the page', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockRejectedValue(new Error('boom'));

      const spy = (window.api as { fetchData: () => Promise<unknown> }).fetchData;
      await expect(spy()).rejects.toThrow(/boom/);
    });

    it('should preserve the Error name and stack through reconstruction', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const original = new TypeError('bad shape');
      original.stack = 'TypeError: bad shape\n    at original (api.ts:1:1)';

      await mock.mockRejectedValue(original);

      const spy = (window.api as { fetchData: () => Promise<unknown> }).fetchData;
      const rejected = await spy().then(
        () => undefined,
        (e: Error) => e,
      );
      expect(rejected?.name).toBe('TypeError');
      expect(rejected?.stack).toBe(original.stack);
    });

    it('should run the pushed mockImplementation in the page', async () => {
      const { activeWindow, window } = makeBridge({ api: { add: () => 0 } });
      const mock = await createMock('api.add', activeWindow, store);

      await mock.mockImplementation((...args: unknown[]) => (args[0] as number) + (args[1] as number));

      const spy = (window.api as { add: (...a: unknown[]) => unknown }).add;
      expect(spy(2, 3)).toBe(5);
    });

    it('should label in-page failures with the mock context, not execute', async () => {
      const failing: ActiveMockWindow = async () => ({
        bridge: { send: async () => ({ exceptionDetails: { text: 'boom' } }) },
        isOpen: async () => true,
      });

      await expect(createMock('api.fetchData', failing, store)).rejects.toThrow(
        'browser.electrobun.mock("api.fetchData") failed: boom',
      );
    });

    it('should reject a native function passed as a mockImplementation', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await expect(mock.mockImplementation(Array.prototype.push as (...args: unknown[]) => unknown)).rejects.toThrow(
        /native or bound functions/,
      );
    });

    it('should round-trip a mockReturnValue containing U+2028/U+2029', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockReturnValue('a\u2028b\u2029c');

      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      expect(spy()).toBe('a\u2028b\u2029c');
    });

    it('should round-trip a mockRejectedValue whose message contains U+2028', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockRejectedValue(new Error('line\u2028break'));

      const spy = (window.api as { fetchData: () => Promise<unknown> }).fetchData;
      const rejected = await spy().then(
        () => undefined,
        (e: Error) => e,
      );
      expect(rejected?.message).toBe('line\u2028break');
    });

    it('should reject a method shorthand passed as a mockImplementation', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const shorthand = {
        fetch(x: unknown) {
          return x;
        },
      }.fetch;

      await expect(mock.mockImplementation(shorthand as (...args: unknown[]) => unknown)).rejects.toThrow(
        /method shorthands/,
      );
    });

    it('should reject a function passed as a mockReturnValue (not JSON-serialisable)', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await expect(mock.mockReturnValue(() => 1)).rejects.toThrow(/not JSON-serialisable/);
    });
  });

  describe('lifecycle', () => {
    it('should clear inner + outer call history on mockClear', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      const spy = (window.api as { fetchData: (...a: unknown[]) => unknown }).fetchData;

      spy('x');
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);

      await mock.mockClear();
      expect(mock.mock.calls).toHaveLength(0);
      // Inner cleared too: a fresh read shows no calls.
      await mock.update();
      expect(mock.mock.calls).toHaveLength(0);
    });

    it('should reset the inner implementation on mockReset and keep the mock name', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 1 } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      await mock.mockReturnValue(7);
      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      expect(spy()).toBe(7);

      await mock.mockReset();
      // Default behaviour after reset is undefined.
      expect(spy()).toBeUndefined();
      expect(mock.getMockName()).toBe('electrobun.api.fetchData');
    });

    it('should restore the original function and drop the store entry on mockRestore', async () => {
      const original = (): string => 'real';
      const { activeWindow, window } = makeBridge({ api: { fetchData: original } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      expect((window.api as { fetchData: unknown }).fetchData).not.toBe(original);

      await mock.mockRestore();

      expect((window.api as { fetchData: unknown }).fetchData).toBe(original);
      expect(store.getMock('api.fetchData')).toBeUndefined();
      expect(window.__WDIO_ELECTROBUN_MOCKS__?.['api.fetchData']).toBeUndefined();
    });
  });

  describe('withImplementation', () => {
    it('should use the temporary implementation until an async callback settles', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      await mock.mockReturnValue('default');

      const result = await mock.withImplementation(
        () => 'temporary',
        async () => {
          await Promise.resolve();
          return (window.api as { fetchData: () => unknown }).fetchData();
        },
      );

      expect(result).toBe('temporary');
      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      expect(spy()).toBe('default');
    });

    it('should resolve to undefined when the callback returns nothing', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      const result = await mock.withImplementation(
        () => 'temporary',
        () => undefined,
      );

      expect(result).toBeUndefined();
    });

    it('should pass window.__WDIO_ELECTROBUN__ to the callback and restore the implementation and once-queue', async () => {
      const { activeWindow, window } = makeBridge({
        __WDIO_ELECTROBUN__: { tag: 'eb-surface' },
        api: { fetchData: () => 'real' },
      });
      const mock = await createMock('api.fetchData', activeWindow, store);
      await mock.mockImplementation(() => 'base-impl');
      await mock.mockReturnValueOnce('queued-once');

      const result = await mock.withImplementation(
        () => 'temp-impl',
        (eb) => {
          const val = (window.api as { fetchData: (arg: string) => unknown }).fetchData('inside');
          return { val, tag: eb.tag };
        },
      );

      expect(result).toEqual({ val: 'temp-impl', tag: 'eb-surface' });
      expect(mock.mock.calls).toEqual([['inside']]);

      const spy = (window.api as { fetchData: () => unknown }).fetchData;
      expect(spy()).toBe('queued-once');
      expect(spy()).toBe('base-impl');
    });

    it('should pass an empty object when window.__WDIO_ELECTROBUN__ is absent', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);

      const keys = await mock.withImplementation(
        () => 'temp',
        (eb) => Object.keys(eb),
      );

      expect(keys).toEqual([]);
    });

    it('should restore the implementation and sync calls when an async callback rejects', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      await mock.mockReturnValue('default');

      await expect(
        mock.withImplementation(
          () => 'temporary',
          async () => {
            (window.api as { fetchData: (x: string) => unknown }).fetchData('before-error');
            await Promise.resolve();
            throw new Error('callback error');
          },
        ),
      ).rejects.toMatchObject({ message: 'callback error' });

      expect(mock.mock.calls).toEqual([['before-error']]);
      expect((window.api as { fetchData: () => unknown }).fetchData()).toBe('default');
    });

    it('should restore the implementation and sync calls when a sync callback throws', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      await mock.mockResolvedValue('resolved-default');

      await expect(
        mock.withImplementation(
          () => 'temporary',
          () => {
            (window.api as { fetchData: (x: string) => unknown }).fetchData('sync-before-throw');
            throw new Error('sync boom');
          },
        ),
      ).rejects.toMatchObject({ message: 'sync boom' });

      expect(mock.mock.calls).toEqual([['sync-before-throw']]);
      await expect((window.api as { fetchData: () => Promise<unknown> }).fetchData()).resolves.toBe('resolved-default');
    });

    it('should still reject with the callback error if syncing calls fails afterwards', async () => {
      const { activeWindow } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      vi.spyOn(mock, 'update').mockRejectedValue(new Error('page closed'));

      await expect(
        mock.withImplementation(
          () => 'temporary',
          async () => {
            throw new Error('callback error');
          },
        ),
      ).rejects.toMatchObject({ message: 'callback error' });
    });

    it('should reject without running the callback when the target is not mocked in the window', async () => {
      const { activeWindow, window } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      delete (window.__WDIO_ELECTROBUN_MOCKS__ as Record<string, unknown>)['api.fetchData'];

      await expect(
        mock.withImplementation(
          () => 'temporary',
          () => {
            throw new Error('callback should not run');
          },
        ),
      ).rejects.toMatchObject({ message: 'api.fetchData is not mocked in this window' });
    });

    it('should reject native functions or method shorthands before sending a script to the page', async () => {
      const { activeWindow, send } = makeBridge({ api: { fetchData: () => 'real' } });
      const mock = await createMock('api.fetchData', activeWindow, store);
      send.mockClear();

      const shorthand = {
        run() {
          return 1;
        },
      }.run;

      await expect(
        mock.withImplementation(Array.prototype.push as (...args: unknown[]) => unknown, () => 1),
      ).rejects.toThrow(/native or bound functions/);
      await expect(mock.withImplementation(() => 1, shorthand as () => unknown)).rejects.toThrow(/method shorthands/);
      expect(send).not.toHaveBeenCalled();
    });
  });
});
