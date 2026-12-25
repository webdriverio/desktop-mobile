import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@wdio/native-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wdio/native-utils')>();
  return {
    ...actual,
    createLogger: () => ({
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  };
});

vi.mock('../src/mockStore.js', () => ({
  default: {
    deleteMock: vi.fn(),
    getMock: vi.fn(),
    getMocks: vi.fn(() => []),
    setMock: vi.fn(),
  },
}));

vi.mock('../src/commands/execute.js', () => ({
  execute: vi.fn(),
}));

import { execute as tauriExecute } from '../src/commands/execute.js';
import { createMock, getMockBatchHooks, type MockApplyData, registerNativeMockAgain } from '../src/mock.js';
import mockStore from '../src/mockStore.js';
import { clearWindowState } from '../src/window.js';
import { setCurrentWindowLabel } from '../src/windowState.js';

const mockExecute = vi.mocked(tauriExecute);

function makeBrowser(): WebdriverIO.Browser {
  return { isMultiremote: false, sessionId: 'test-session' } as unknown as WebdriverIO.Browser;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(mockStore.getMocks).mockReturnValue([]);
  clearWindowState();
  mockExecute.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  clearWindowState();
});

describe('createMock', () => {
  it('should call tauriExecute once for registration', async () => {
    const browser = makeBrowser();
    await createMock('my_cmd', browser);
    expect(mockExecute).toHaveBeenCalledTimes(1);
  });

  it('should return a TauriMock with __isTauriMock', async () => {
    const browser = makeBrowser();
    const mock = await createMock('my_cmd', browser);
    expect(mock.__isTauriMock).toBe(true);
  });

  it('should give native and browser-mode mocks batch hooks', async () => {
    const nativeBrowser = makeBrowser();
    mockExecute.mockResolvedValueOnce('popup');
    const nativeMock = await createMock('read_clipboard', nativeBrowser);
    expect(getMockBatchHooks(nativeMock)?.accessor).toStrictEqual({
      kind: 'native',
      command: 'read_clipboard',
      windowLabel: 'popup',
    });
    expect(typeof getMockBatchHooks(nativeMock)?.applyCalls).toBe('function');

    mockExecute.mockResolvedValueOnce(undefined);
    const unlabelledMock = await createMock('ping', nativeBrowser);
    expect(getMockBatchHooks(unlabelledMock)?.accessor).toStrictEqual({
      kind: 'native',
      command: 'ping',
      windowLabel: undefined,
    });

    const browserMode = {
      isMultiremote: false,
      __wdioBrowserMode__: true,
      execute: vi.fn().mockResolvedValue(undefined),
    } as unknown as WebdriverIO.Browser;
    const browserMock = await createMock('greet', browserMode);
    expect(getMockBatchHooks(browserMock)?.accessor).toStrictEqual({ kind: 'browser', command: 'greet' });
    expect(typeof getMockBatchHooks(browserMock)?.applyCalls).toBe('function');
  });

  it('should apply incremental, unchanged, reset, and stale batch slices cleanly', async () => {
    const browser = makeBrowser();
    mockExecute.mockResolvedValueOnce('main');
    const mock = await createMock('batch_cmd', browser);
    const applyCalls = (data: MockApplyData) => getMockBatchHooks(mock)?.applyCalls(data);

    applyCalls({ unchanged: true, calls: [], results: [], invocationCallOrder: [] });
    expect(mock.mock.calls).toEqual([]);

    applyCalls({
      start: 0,
      calls: [['a']],
      results: [{ type: 'return', value: 1 }],
      invocationCallOrder: [10],
    });
    expect(mock.mock.calls).toEqual([['a']]);

    applyCalls({
      start: 1,
      calls: [['b'], ['c']],
      results: [
        { type: 'return', value: 2 },
        { type: 'return', value: 3 },
      ],
      invocationCallOrder: [11, 12],
    });
    expect(mock.mock.calls).toEqual([['a'], ['b'], ['c']]);
    expect(mock.mock.invocationCallOrder).toEqual([10, 11, 12]);

    applyCalls({
      start: 2,
      calls: [['c'], ['d']],
      results: [
        { type: 'return', value: 3 },
        { type: 'return', value: 4 },
      ],
      invocationCallOrder: [12, 13],
    });
    expect(mock.mock.calls).toEqual([['a'], ['b'], ['c'], ['d']]);

    applyCalls({
      reset: true,
      start: 0,
      calls: [['fresh']],
      results: [{ type: 'return', value: 'ok' }],
      invocationCallOrder: [20],
    });
    expect(mock.mock.calls).toEqual([['fresh']]);
    expect(mock.mock.invocationCallOrder).toEqual([20]);

    mockExecute.mockResolvedValueOnce(undefined);
    await mock.mockClear();
    applyCalls({
      start: 1,
      calls: [['stale']],
      results: [{ type: 'return', value: 'stale' }],
      invocationCallOrder: [21],
    });
    expect(mock.mock.calls).toEqual([]);
  });

  it('should set mock name to tauri.<command>', async () => {
    const browser = makeBrowser();
    const mock = await createMock('platform_info', browser);
    expect(mock.getMockName()).toBe('tauri.platform_info');
  });

  describe('update()', () => {
    it('should populate calls from parsed call data', async () => {
      const browser = makeBrowser();
      mockExecute.mockResolvedValueOnce(undefined).mockResolvedValueOnce({
        calls: [['arg1'], ['arg2']],
        results: [
          { type: 'return', value: 'a' },
          { type: 'return', value: 'b' },
        ],
        invocationCallOrder: [0, 1],
      });

      const mock = await createMock('my_cmd', browser);
      await mock.update();

      expect(mock.mock.calls).toHaveLength(2);
      expect(mock.mock.calls[0]).toEqual(['arg1']);
      expect(mock.mock.calls[1]).toEqual(['arg2']);
    });

    it('should not duplicate existing calls on a second update', async () => {
      const browser = makeBrowser();
      const syncPayload = {
        calls: [['arg1']],
        results: [{ type: 'return', value: 'x' }],
        invocationCallOrder: [0],
      };
      mockExecute
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(syncPayload)
        .mockResolvedValueOnce(syncPayload);

      const mock = await createMock('my_cmd', browser);
      await mock.update();
      await mock.update();

      expect(mock.mock.calls).toHaveLength(1);
    });

    it('should replace outer data when inner call count shrinks', async () => {
      const browser = makeBrowser();
      const twoCallsPayload = {
        calls: [['a'], ['b']],
        results: [
          { type: 'return', value: 1 },
          { type: 'return', value: 2 },
        ],
        invocationCallOrder: [0, 1],
      };
      const zeroCallsPayload = { calls: [], results: [], invocationCallOrder: [] };
      mockExecute
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(twoCallsPayload)
        .mockResolvedValueOnce(zeroCallsPayload);

      const mock = await createMock('my_cmd', browser);
      await mock.update();
      expect(mock.mock.calls).toHaveLength(2);

      await mock.update();
      expect(mock.mock.calls).toHaveLength(0);
      expect(mock.mock.results).toHaveLength(0);
      expect(mock.mock.invocationCallOrder).toHaveLength(0);
    });

    it('should use fallback result when syncData.results entry is missing', async () => {
      const browser = makeBrowser();
      mockExecute.mockResolvedValueOnce(undefined).mockResolvedValueOnce({
        calls: [['arg1']],
        results: [],
        invocationCallOrder: [],
      });

      const mock = await createMock('my_cmd', browser);
      await mock.update();

      expect(mock.mock.results[0]).toEqual({ type: 'return', value: undefined });
    });

    it('should return a mock object for chaining', async () => {
      const browser = makeBrowser();
      mockExecute
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ calls: [], results: [], invocationCallOrder: [] });

      const mock = await createMock('my_cmd', browser);
      const result = await mock.update();
      expect(typeof result).toBe('function');
      expect((result as { __isTauriMock?: boolean }).__isTauriMock).toBe(true);
    });
  });

  describe('mockReset() race-condition hack', () => {
    it('should preserve mock name after mockReset', async () => {
      const browser = makeBrowser();
      const mock = await createMock('my_cmd', browser);
      const nameBefore = mock.getMockName();

      mockExecute.mockResolvedValueOnce(undefined);
      await mock.mockReset();

      expect(mock.getMockName()).toBe(nameBefore);
    });

    it('should restore async mockClear after mockReset completes', async () => {
      const browser = makeBrowser();
      const mock = await createMock('my_cmd', browser);

      mockExecute.mockResolvedValueOnce(undefined);
      await mock.mockReset();

      // After mockReset, calling mockClear should again go through tauriExecute (async path)
      // If the sync outerMockClear was accidentally left in place, mockExecute wouldn't be called
      mockExecute.mockResolvedValueOnce(undefined);
      await mock.mockClear();
      expect(mockExecute).toHaveBeenCalled();
    });

    it('should clear calls after mockReset', async () => {
      const browser = makeBrowser();
      const syncPayload = { calls: [['arg']], results: [{ type: 'return', value: 1 }], invocationCallOrder: [0] };
      mockExecute.mockResolvedValueOnce(undefined).mockResolvedValueOnce(syncPayload).mockResolvedValueOnce(undefined);

      const mock = await createMock('my_cmd', browser);
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);

      await mock.mockReset();
      expect(mock.mock.calls).toHaveLength(0);
    });
  });

  describe('mockRestore()', () => {
    it("should delete the tauri-prefixed name from the browser's mocks", async () => {
      const browser = makeBrowser();
      const mock = await createMock('my_cmd', browser);

      mockExecute.mockResolvedValueOnce(undefined);
      await mock.mockRestore();

      expect(mockStore.deleteMock).toHaveBeenCalledWith(browser, 'tauri.my_cmd');
    });

    it('should retry a failed unregistration in native mode, then stop once it succeeds', async () => {
      const browser = makeBrowser();
      const mock = await createMock('my_cmd', browser);
      mockExecute.mockClear();
      mockExecute.mockRejectedValueOnce(new Error('window busy')).mockResolvedValueOnce(undefined);

      await expect(mock.mockRestore()).rejects.toMatchObject({ message: 'window busy' });
      await mock.mockRestore();
      await mock.mockRestore();

      expect(mockExecute).toHaveBeenCalledTimes(2);
    });

    it('should leave a newer native mock alone on repeat or post-failure retry', async () => {
      const browser = makeBrowser();
      const old = await createMock('my_cmd', browser);
      mockExecute.mockRejectedValueOnce(new Error('window busy'));
      await expect(old.mockRestore()).rejects.toMatchObject({ message: 'window busy' });
      const newer = await createMock('my_cmd', browser);
      vi.mocked(mockStore.getMocks).mockReturnValue([['tauri.my_cmd', newer]]);
      mockExecute.mockClear();
      vi.mocked(mockStore.deleteMock).mockClear();

      await old.mockRestore();

      expect(mockExecute).not.toHaveBeenCalled();
      expect(mockStore.deleteMock).not.toHaveBeenCalled();
    });

    it('should guard browser-mode mockRestore against repeat calls and newer mocks', async () => {
      const execute = vi.fn().mockResolvedValue(undefined);
      const browser = { isMultiremote: false, __wdioBrowserMode__: true, execute } as unknown as WebdriverIO.Browser;
      const old = await createMock('my_cmd', browser);
      execute.mockClear();
      execute.mockRejectedValueOnce(new Error('page closed')).mockResolvedValueOnce(undefined);

      await expect(old.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
      await old.mockRestore();
      await old.mockRestore();
      expect(execute).toHaveBeenCalledTimes(2);

      const second = await createMock('my_cmd', browser);
      execute.mockRejectedValueOnce(new Error('page closed'));
      await expect(second.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
      const newer = await createMock('my_cmd', browser);
      vi.mocked(mockStore.getMocks).mockReturnValue([['tauri.my_cmd', newer]]);
      execute.mockClear();
      vi.mocked(mockStore.deleteMock).mockClear();

      await second.mockRestore();

      expect(execute).not.toHaveBeenCalled();
      expect(mockStore.deleteMock).not.toHaveBeenCalled();
    });
  });

  describe('when the app call fails', () => {
    async function mockWithOneCall(browser = makeBrowser()) {
      const syncPayload = { calls: [['arg']], results: [{ type: 'return', value: 1 }], invocationCallOrder: [0] };
      mockExecute.mockResolvedValueOnce(undefined).mockResolvedValueOnce(syncPayload);
      const mock = await createMock('my_cmd', browser);
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);
      mockExecute.mockRejectedValueOnce(new Error('invalid session id'));
      return mock;
    }

    it('should keep the outer calls on mockClear, so they stay in step with the app', async () => {
      const mock = await mockWithOneCall();

      await expect(mock.mockClear()).rejects.toMatchObject({ message: 'invalid session id' });

      expect(mock.mock.calls).toHaveLength(1);
    });

    it('should keep the outer calls, its name and its async mockClear on mockReset', async () => {
      const mock = await mockWithOneCall();

      await expect(mock.mockReset()).rejects.toMatchObject({ message: 'invalid session id' });

      expect(mock.mock.calls).toHaveLength(1);
      expect(mock.getMockName()).toBe('tauri.my_cmd');
      mockExecute.mockClear();
      await mock.mockClear();
      expect(mockExecute).toHaveBeenCalledOnce();
    });

    it('should still clear the outer calls and drop the store entry on mockRestore', async () => {
      const browser = makeBrowser();
      const mock = await mockWithOneCall(browser);

      await expect(mock.mockRestore()).rejects.toMatchObject({ message: 'invalid session id' });

      expect(mock.mock.calls).toHaveLength(0);
      expect(mockStore.deleteMock).toHaveBeenCalledWith(browser, 'tauri.my_cmd');
    });

    it('should still drop the store entry on mockRestore in browser mode', async () => {
      const execute = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('page closed'));
      const browser = { isMultiremote: false, __wdioBrowserMode__: true, execute } as unknown as WebdriverIO.Browser;
      const mock = await createMock('my_cmd', browser);

      await expect(mock.mockRestore()).rejects.toMatchObject({ message: 'page closed' });

      expect(mockStore.deleteMock).toHaveBeenCalledWith(browser, 'tauri.my_cmd');
    });
  });

  describe('withImplementation()', () => {
    const callData = { calls: [['arg']], results: [{ type: 'return', value: 'temporary' }], invocationCallOrder: [0] };

    it('should resolve with the callback result and sync the calls made in it', async () => {
      mockExecute.mockResolvedValueOnce(undefined).mockResolvedValueOnce('temporary').mockResolvedValueOnce(callData);
      const mock = await createMock('my_cmd', makeBrowser());

      const result = await mock.withImplementation(
        () => 'temporary',
        ({ core }) => core.invoke('my_cmd'),
      );

      expect(result).toBe('temporary');
      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });

    it('should sync the calls made in the callback in browser mode', async () => {
      const execute = vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce('temporary')
        .mockResolvedValueOnce(callData);
      const browser = { isMultiremote: false, __wdioBrowserMode__: true, execute } as unknown as WebdriverIO.Browser;
      const mock = await createMock('my_cmd', browser);

      const result = await mock.withImplementation(
        () => 'temporary',
        ({ core }) => core.invoke('my_cmd'),
      );

      expect(result).toBe('temporary');
      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });

    it('should sync the calls made before the callback rejected', async () => {
      mockExecute
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('boom'))
        .mockResolvedValueOnce(callData);
      const mock = await createMock('my_cmd', makeBrowser());

      await expect(
        mock.withImplementation(
          () => 'temporary',
          ({ core }) => core.invoke('my_cmd'),
        ),
      ).rejects.toMatchObject({ message: 'boom' });
      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });

    it("should reject with the callback's error when the sync fails too", async () => {
      mockExecute
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('boom'))
        .mockRejectedValueOnce(new Error('page closed'));
      const mock = await createMock('my_cmd', makeBrowser());

      await expect(
        mock.withImplementation(
          () => 'temporary',
          ({ core }) => core.invoke('my_cmd'),
        ),
      ).rejects.toMatchObject({ message: 'boom' });
    });

    it('should sync the calls made before the callback rejected in browser mode', async () => {
      const execute = vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ __wdioAsyncErr__: 'boom' })
        .mockResolvedValueOnce(callData);
      const browser = { isMultiremote: false, __wdioBrowserMode__: true, execute } as unknown as WebdriverIO.Browser;
      const mock = await createMock('my_cmd', browser);

      await expect(
        mock.withImplementation(
          () => 'temporary',
          ({ core }) => core.invoke('my_cmd'),
        ),
      ).rejects.toMatchObject({ message: 'boom' });
      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });
  });

  describe('wrapperMock', () => {
    it('should return the outer mock state', async () => {
      const browser = makeBrowser();
      const wrapper = await createMock('my_cmd', browser);
      expect(wrapper.mock).toBeDefined();
      expect(Array.isArray(wrapper.mock.calls)).toBe(true);
    });

    it('should have bound and functional wrapperMock.update', async () => {
      const browser = makeBrowser();
      const wrapper = await createMock('my_cmd', browser);

      mockExecute.mockResolvedValueOnce({ calls: [], results: [], invocationCallOrder: [] });
      const result = await wrapper.update();
      expect(result).toBeDefined();
    });
  });

  describe('window routing', () => {
    it('should route every mock operation to the window the mock was registered in', async () => {
      const browser = makeBrowser();
      mockExecute.mockResolvedValueOnce('main');
      const mock = await createMock('read_clipboard', browser);

      setCurrentWindowLabel(browser, 'settings');
      mockExecute.mockClear();

      await mock.mockReturnValue('clip');
      await mock.mockReturnValueOnce('clip-once');
      await mock.mockResolvedValue('res');
      await mock.mockResolvedValueOnce('res-once');
      await mock.mockRejectedValue(new Error('err'));
      await mock.mockRejectedValueOnce(new Error('err-once'));
      await mock.mockImplementation(() => 'impl');
      await mock.mockImplementationOnce(() => 'impl-once');
      await mock.mockReturnThis();
      mockExecute.mockResolvedValueOnce({ calls: [], results: [], invocationCallOrder: [] });
      await mock.update();
      await mock.mockClear();
      await mock.mockReset();
      mockExecute.mockResolvedValueOnce('cb-result');
      await mock.withImplementation(
        () => 'temp',
        () => 'cb-result',
      );
      await mock.mockRestore();

      // 15, as withImplementation syncs the mock once its callback returns.
      expect(mockExecute).toHaveBeenCalledTimes(15);
      for (const call of mockExecute.mock.calls) {
        expect(call[0]).toBe(browser);
        expect(call[2]).toEqual({ windowLabel: 'main', __wdioOptions__: true });
      }
    });

    it('should register again, after a navigation, in the window the mock was registered in', async () => {
      const browser = makeBrowser();
      mockExecute.mockResolvedValueOnce('main');
      const mock = await createMock('read_clipboard', browser);
      setCurrentWindowLabel(browser, 'settings');
      mockExecute.mockClear().mockResolvedValueOnce(false);

      await registerNativeMockAgain(mock);

      expect(mockExecute).toHaveBeenCalledTimes(2);
      expect(mockExecute.mock.calls[1][1]).toContain('window.__wdio_mocks__["read_clipboard"] = mockFn');
      for (const call of mockExecute.mock.calls) {
        expect(call[2]).toEqual({ windowLabel: 'main', __wdioOptions__: true });
      }
    });

    it('should not register again while the page still holds the mock', async () => {
      mockExecute.mockResolvedValueOnce('main');
      const mock = await createMock('read_clipboard', makeBrowser());
      mockExecute.mockClear().mockResolvedValueOnce(true);

      await registerNativeMockAgain(mock);

      expect(mockExecute).toHaveBeenCalledOnce();
    });

    it('should not register again a mock with no window label, which would land in the current window', async () => {
      const mock = await createMock('read_clipboard', makeBrowser());
      mockExecute.mockClear();

      await registerNativeMockAgain(mock);

      expect(mockExecute).not.toHaveBeenCalled();
    });

    it('should use the window label the registration script returns', async () => {
      const browser = makeBrowser();
      mockExecute.mockResolvedValueOnce('popup');

      const mock = await createMock('read_clipboard', browser);
      setCurrentWindowLabel(browser, 'settings');
      mockExecute.mockClear();

      await mock.mockReturnValue('from-popup');
      await mock.mockRestore();

      expect(mockExecute).toHaveBeenCalledTimes(2);
      for (const call of mockExecute.mock.calls) {
        expect(call[2]).toEqual({ windowLabel: 'popup', __wdioOptions__: true });
      }
    });

    it("should follow the session's window when registration returns no label", async () => {
      const mock = await createMock('read_clipboard', makeBrowser());
      mockExecute.mockClear();

      await mock.mockReturnValue('x');
      await mock.mockRestore();

      expect(mockExecute).toHaveBeenCalledTimes(2);
      for (const call of mockExecute.mock.calls) {
        expect(call[2]).toStrictEqual({ windowLabel: undefined, __wdioOptions__: true });
      }
    });

    describe.each([
      ['embedded', "Window 'popup' not found. Available: [main]"],
      ['external', 'Execute error: Window with label \'popup\' not found. Available windows: ["main"]'],
    ])('once the mock window has closed (%s provider)', (_provider, closedError) => {
      async function mockInClosedWindow() {
        mockExecute.mockResolvedValueOnce('popup');
        const mock = await createMock('read_clipboard', makeBrowser());
        mockExecute.mockResolvedValueOnce({ calls: [['a']], results: [], invocationCallOrder: [1] });
        await mock.update();
        mockExecute.mockRejectedValue(new Error(closedError));
        return mock;
      }

      it('should keep the calls synced before it closed, and drop the mock from the store', async () => {
        const mock = await mockInClosedWindow();
        await mock.update();
        expect(mock.mock.calls).toEqual([['a']]);
        expect(mockStore.deleteMock).toHaveBeenCalledWith(expect.anything(), 'tauri.read_clipboard');
      });

      it('should clear, reset and restore without an error, and leave the app and store alone once dropped', async () => {
        const mock = await mockInClosedWindow();
        await mock.mockClear();
        expect(mock.mock.calls).toEqual([]);
        expect(mockStore.deleteMock).toHaveBeenCalledOnce();
        mockExecute.mockClear();
        await mock.mockReset();
        await mock.mockRestore();
        expect(mockExecute).not.toHaveBeenCalled();
        expect(mockStore.deleteMock).toHaveBeenCalledOnce();
      });

      it('should not register again, and drop the mock from the store', async () => {
        const mock = await mockInClosedWindow();
        await registerNativeMockAgain(mock);
        expect(mockStore.deleteMock).toHaveBeenCalledWith(expect.anything(), 'tauri.read_clipboard');
        mockExecute.mockClear();
        await registerNativeMockAgain(mock);
        expect(mockExecute).not.toHaveBeenCalled();
      });

      it('should still reject a setter', async () => {
        const mock = await mockInClosedWindow();
        await expect(mock.mockReturnValue('x')).rejects.toMatchObject({ message: closedError });
      });
    });

    it('should still reject an update that fails for another reason', async () => {
      mockExecute.mockResolvedValueOnce('popup');
      const mock = await createMock('read_clipboard', makeBrowser());
      mockExecute.mockRejectedValueOnce(new Error('Direct eval HTTP error: 500 Internal Server Error'));
      await expect(mock.update()).rejects.toMatchObject({
        message: 'Direct eval HTTP error: 500 Internal Server Error',
      });
    });
  });
});
