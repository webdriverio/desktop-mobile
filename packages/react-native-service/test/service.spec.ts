import type { CdpBridge } from '@wdio/native-cdp-bridge';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MetroBridge } from '../src/metroBridge.js';
import { ReactNativeMockStore } from '../src/mockStore.js';
import ReactNativeWorkerService from '../src/service.js';
import type { ReactNativeCapabilities, ReactNativeServiceGlobalOptions } from '../src/types.js';

function connectedService(options: ReactNativeServiceGlobalOptions) {
  const service = new ReactNativeWorkerService(options, {} as ReactNativeCapabilities);
  const store = new ReactNativeMockStore();
  const mock = {
    __isReactNativeMock: true as const,
    mockClear: vi.fn(async () => {}),
    mockReset: vi.fn(async () => {}),
    mockRestore: vi.fn(async () => {}),
  };
  store.setMock(
    'nativeModuleProxy.Clipboard.getString',
    mock as unknown as import('@wdio/native-types').ReactNativeMock,
  );
  Object.assign(service, { mockStore: store, metroBridge: { connected: true } });
  return { service, mock };
}

describe('ReactNativeWorkerService.beforeTest', () => {
  it.each([
    [{ clearMocks: true }, 'mockClear'],
    [{ clearMocks: true, resetMocks: true }, 'mockReset'],
    [{ clearMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ resetMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ clearMocks: true, resetMocks: true, restoreMocks: true }, 'mockRestore'],
  ] as const)('should run only the widest pass for %o', async (options, expected) => {
    const { service, mock } = connectedService(options);

    await service.beforeTest();

    for (const op of ['mockClear', 'mockReset', 'mockRestore'] as const) {
      expect(mock[op]).toHaveBeenCalledTimes(op === expected ? 1 : 0);
    }
  });

  it('should run no pass when no option is set', async () => {
    const { service, mock } = connectedService({});

    await service.beforeTest();

    expect(mock.mockClear).not.toHaveBeenCalled();
    expect(mock.mockReset).not.toHaveBeenCalled();
    expect(mock.mockRestore).not.toHaveBeenCalled();
  });
});

describe('ReactNativeWorkerService in multiremote', () => {
  it('should make browser.reactNative throw without connecting to Metro', async () => {
    const connect = vi.spyOn(MetroBridge.prototype, 'connect');
    const instance = {} as WebdriverIO.Browser;
    const root = { isMultiremote: true, instances: ['phoneA'], getInstance: () => instance };
    const browser = root as unknown as WebdriverIO.Browser;
    const caps = {} as ReactNativeCapabilities;

    await new ReactNativeWorkerService({}, caps).before(caps, [], browser);

    expect(() => browser.reactNative).toThrow("doesn't support multiremote yet");
    expect(() => instance.reactNative).toThrow("doesn't support multiremote yet");
    expect(connect).not.toHaveBeenCalled();
  });
});

describe('ReactNativeWorkerService reconnect rewiring', () => {
  afterEach(() => vi.restoreAllMocks());

  it('should rewire existing mocks without resetting them on reconnect', async () => {
    const send = vi.fn(async () => ({ result: { value: undefined } }));
    vi.spyOn(MetroBridge.prototype, 'connect').mockResolvedValue(undefined);
    vi.spyOn(MetroBridge.prototype, 'connected', 'get').mockReturnValueOnce(true).mockReturnValue(false);
    vi.spyOn(MetroBridge.prototype, 'bridge', 'get').mockReturnValue({ send } as unknown as CdpBridge);
    const caps = {} as ReactNativeCapabilities;
    const browser = {} as WebdriverIO.Browser;
    await new ReactNativeWorkerService({}, caps).before(caps, [], browser);
    const mock = await browser.reactNative.mock('greet');
    (mock as unknown as { _vitestFn: ReturnType<typeof vi.fn> })._vitestFn('arg');
    send.mockClear();
    await browser.reactNative.execute('1');
    expect(mock.mock.calls).toEqual([['arg']]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  describe('mock cleanup', () => {
    async function setUp(options: ReactNativeServiceGlobalOptions) {
      const app = { connected: true };
      vi.spyOn(MetroBridge.prototype, 'connect').mockImplementation(async () => {
        app.connected = true;
      });
      vi.spyOn(MetroBridge.prototype, 'connected', 'get').mockImplementation(() => app.connected);
      vi.spyOn(MetroBridge.prototype, 'bridge', 'get').mockReturnValue({
        send: vi.fn(async () => ({ result: { value: undefined } })),
      } as unknown as CdpBridge);
      const caps = {} as ReactNativeCapabilities;
      const browser = {} as WebdriverIO.Browser;
      const service = new ReactNativeWorkerService(options, caps);
      await service.before(caps, [], browser);
      return { app, browser, service };
    }

    it('should keep a mock that beforeEach creates with restoreMocks, and remove older ones', async () => {
      const { browser, service } = await setUp({ restoreMocks: true });
      await browser.reactNative.mock('old');

      await service.beforeHook({}, {}, 'beforeEach');
      await browser.reactNative.mock('new');
      await service.beforeTest();

      expect(browser.reactNative.isMockFunction('old')).toBe(false);
      expect(browser.reactNative.isMockFunction('new')).toBe(true);
    });

    it('should remove old mocks once beforeEach reconnects to the app', async () => {
      const { app, browser, service } = await setUp({ restoreMocks: true });
      await browser.reactNative.mock('old');
      app.connected = false;

      await service.beforeHook({}, {}, 'beforeEach');
      expect(browser.reactNative.isMockFunction('old')).toBe(true);
      await browser.reactNative.mock('new');
      await service.beforeTest();

      expect(browser.reactNative.isMockFunction('old')).toBe(false);
      expect(browser.reactNative.isMockFunction('new')).toBe(true);
    });

    it('should still remove old mocks when the app only reconnects during the test', async () => {
      const { app, browser, service } = await setUp({ restoreMocks: true });
      await browser.reactNative.mock('old');
      app.connected = false;

      await service.beforeHook({}, {}, 'beforeEach');
      await service.beforeTest();
      await browser.reactNative.execute('1');

      expect(browser.reactNative.isMockFunction('old')).toBe(false);
    });

    it('should keep every mock created in parallel while the app reconnects', async () => {
      const { app, browser, service } = await setUp({ restoreMocks: true });
      await browser.reactNative.mock('old');
      app.connected = false;
      await service.beforeTest();

      await Promise.all(['a', 'b', 'c'].map((target) => browser.reactNative.mock(target)));

      expect(browser.reactNative.isMockFunction('old')).toBe(false);
      expect(['a', 'b', 'c'].filter((target) => browser.reactNative.isMockFunction(target))).toEqual(['a', 'b', 'c']);
    });

    it('should hold a command sent after the app reconnects until old mocks are removed', async () => {
      const { app, browser, service } = await setUp({ restoreMocks: true });
      await browser.reactNative.mock('old');
      app.connected = false;
      await service.beforeTest();

      const first = browser.reactNative.execute('1');
      expect(app.connected).toBe(true);
      await browser.reactNative.execute('2');

      expect(browser.reactNative.isMockFunction('old')).toBe(false);
      await first;
    });
  });
});
