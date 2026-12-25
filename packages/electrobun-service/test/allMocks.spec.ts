import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@wdio/native-cdp-bridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-cdp-bridge')>()),
  MultiTargetCdpBridge: class {},
}));

import { clearAllMocks, isMockFunction, resetAllMocks, restoreAllMocks } from '../src/commands/allMocks.js';
import { createMock } from '../src/mock.js';
import { ElectrobunMockStore } from '../src/mockStore.js';
import type { ActiveMockWindow } from '../src/mockWindow.js';

interface FakeWindow {
  __WDIO_ELECTROBUN_MOCKS__?: Record<string, unknown>;
  [key: string]: unknown;
}

function makeBridge(initialWindow: FakeWindow): { activeWindow: ActiveMockWindow; window: FakeWindow } {
  const sandbox: { window: FakeWindow } = { window: initialWindow };
  vm.createContext(sandbox);
  Object.defineProperty(sandbox, 'globalThis', { value: sandbox });
  const send = vi.fn(async (_method: string, params: { expression: string }) => {
    const value = await Promise.resolve(vm.runInContext(params.expression, sandbox));
    return { result: { value: value === undefined ? undefined : JSON.parse(JSON.stringify(value)) } };
  });
  const activeWindow: ActiveMockWindow = async () => ({ bridge: { send }, isOpen: async () => true });
  return { activeWindow, window: initialWindow };
}

describe('allMocks helpers', () => {
  let store: ElectrobunMockStore;

  beforeEach(() => {
    store = new ElectrobunMockStore();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('isMockFunction', () => {
    it('should return true for an ElectrobunMock', async () => {
      const { activeWindow } = makeBridge({ api: { a: () => 1 } });
      const mock = await createMock('api.a', activeWindow, store);
      expect(isMockFunction(mock, store)).toBe(true);
    });

    it('should return true for a registered target-path string', async () => {
      const { activeWindow } = makeBridge({ api: { a: () => 1 } });
      await createMock('api.a', activeWindow, store);
      expect(isMockFunction('api.a', store)).toBe(true);
      expect(isMockFunction('api.unknown', store)).toBe(false);
    });

    it('should return false for a plain function or non-function', () => {
      expect(isMockFunction(() => 1, store)).toBe(false);
      expect(isMockFunction(undefined, store)).toBe(false);
      expect(isMockFunction(42, store)).toBe(false);
    });
  });

  describe('clear/reset/restore all', () => {
    it('should clear history across all mocks', async () => {
      const { activeWindow, window } = makeBridge({ api: { a: () => 1, b: () => 2 } });
      const a = await createMock('api.a', activeWindow, store);
      const b = await createMock('api.b', activeWindow, store);
      (window.api as { a: () => unknown }).a();
      (window.api as { b: () => unknown }).b();
      await a.update();
      await b.update();
      expect(a.mock.calls).toHaveLength(1);
      expect(b.mock.calls).toHaveLength(1);

      await clearAllMocks(store);

      expect(a.mock.calls).toHaveLength(0);
      expect(b.mock.calls).toHaveLength(0);
    });

    it('should clear only the mocks of a target', async () => {
      const { activeWindow, window } = makeBridge({ fs: { read: () => 1 }, net: { get: () => 2 } });
      const read = await createMock('fs.read', activeWindow, store);
      const get = await createMock('net.get', activeWindow, store);
      (window.fs as { read: () => unknown }).read();
      (window.net as { get: () => unknown }).get();
      await read.update();
      await get.update();

      await clearAllMocks(store, 'fs');

      expect(read.mock.calls).toHaveLength(0);
      expect(get.mock.calls).toHaveLength(1);
    });

    it('should not clear a sibling namespace that shares a prefix string', async () => {
      const { activeWindow, window } = makeBridge({ api: { a: () => 1 }, api2: { b: () => 2 } });
      const a = await createMock('api.a', activeWindow, store);
      const b = await createMock('api2.b', activeWindow, store);
      (window.api as { a: () => unknown }).a();
      (window.api2 as { b: () => unknown }).b();
      await a.update();
      await b.update();

      await clearAllMocks(store, 'api');

      expect(a.mock.calls).toHaveLength(0);
      expect(b.mock.calls).toHaveLength(1);
    });

    it('should finish the bulk op and then report the mock that threw', async () => {
      const { activeWindow, window } = makeBridge({ api: { a: () => 1, b: () => 2 } });
      const a = await createMock('api.a', activeWindow, store);
      const b = await createMock('api.b', activeWindow, store);
      (window.api as { a: () => unknown }).a();
      (window.api as { b: () => unknown }).b();
      await a.update();
      await b.update();
      expect(a.mock.calls).toHaveLength(1);
      expect(b.mock.calls).toHaveLength(1);
      vi.spyOn(a, 'mockClear').mockRejectedValueOnce(new Error('inner recorder missing'));

      await expect(clearAllMocks(store)).rejects.toMatchObject({
        message: 'mockClear failed: api.a: inner recorder missing',
      });

      expect(b.mock.calls).toHaveLength(0);
    });

    it('should attempt every mock against a dead connection and still empty the store', async () => {
      const { activeWindow } = makeBridge({ api: { a: () => 1, b: () => 2, c: () => 3 } });
      await createMock('api.a', activeWindow, store);
      await createMock('api.b', activeWindow, store);
      await createMock('api.c', activeWindow, store);
      const send = vi.mocked((await activeWindow()).bridge.send);
      send.mockClear().mockRejectedValue(new Error('WebSocket is not connected'));

      await expect(restoreAllMocks(store)).rejects.toMatchObject({
        errors: Array(3).fill(expect.objectContaining({ message: 'WebSocket is not connected' })),
      });

      expect(send).toHaveBeenCalledTimes(3);
      expect(store.getMocks()).toEqual([]);
    });

    it('should reset implementations across all mocks', async () => {
      const { activeWindow, window } = makeBridge({ api: { a: () => 1 } });
      const a = await createMock('api.a', activeWindow, store);
      await a.mockReturnValue(5);
      expect((window.api as { a: () => unknown }).a()).toBe(5);

      await resetAllMocks(store);

      expect((window.api as { a: () => unknown }).a()).toBeUndefined();
    });

    it('should restore originals and empty the store on restoreAllMocks', async () => {
      const origA = (): string => 'a';
      const origB = (): string => 'b';
      const { activeWindow, window } = makeBridge({ api: { a: origA, b: origB } });
      await createMock('api.a', activeWindow, store);
      await createMock('api.b', activeWindow, store);

      await restoreAllMocks(store);

      expect((window.api as { a: unknown }).a).toBe(origA);
      expect((window.api as { b: unknown }).b).toBe(origB);
      expect(store.getMocks()).toHaveLength(0);
    });
  });
});
