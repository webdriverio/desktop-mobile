import type { CdpBridge } from '@wdio/native-cdp-bridge';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MetroBridge } from '../src/metroBridge.js';
import { ReactNativeMockStore } from '../src/mockStore.js';
import ReactNativeWorkerService from '../src/service.js';
import type { ReactNativeCapabilities, ReactNativeServiceGlobalOptions } from '../src/types.js';

vi.mock('../src/logCapture.js', () => ({
  collectDeviceLogs: vi.fn(),
  forwardDeviceLogs: vi.fn(),
  startJsLogForwarding: vi.fn(),
}));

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

describe('ReactNativeWorkerService.afterTest', () => {
  it.each([
    [{ clearMocks: true }, 'mockClear'],
    [{ clearMocks: true, resetMocks: true }, 'mockReset'],
    [{ clearMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ resetMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ clearMocks: true, resetMocks: true, restoreMocks: true }, 'mockRestore'],
  ] as const)('should run only the widest pass for %o', async (options, expected) => {
    const { service, mock } = connectedService(options);

    await service.afterTest();

    for (const op of ['mockClear', 'mockReset', 'mockRestore'] as const) {
      expect(mock[op]).toHaveBeenCalledTimes(op === expected ? 1 : 0);
    }
  });

  it('should run no pass when no option is set', async () => {
    const { service, mock } = connectedService({});

    await service.afterTest();

    expect(mock.mockClear).not.toHaveBeenCalled();
    expect(mock.mockReset).not.toHaveBeenCalled();
    expect(mock.mockRestore).not.toHaveBeenCalled();
  });

  it('should still clear mocks when device-log forwarding throws', async () => {
    const { collectDeviceLogs } = await import('../src/logCapture.js');
    vi.mocked(collectDeviceLogs).mockRejectedValueOnce(new Error('logcat failed'));
    const { service, mock } = connectedService({ clearMocks: true, captureBackendLogs: true });
    Object.assign(service, { browser: {} as WebdriverIO.Browser, platform: 'android' });

    await expect(service.afterTest()).rejects.toThrow('logcat failed');

    expect(mock.mockClear).toHaveBeenCalledTimes(1);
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
});
