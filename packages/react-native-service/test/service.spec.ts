import type { CdpBridge } from '@wdio/native-cdp-bridge';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildInstallScript, buildRestoreScript } from '../src/innerRecorder.js';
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
});

describe('ReactNativeWorkerService.onReload', () => {
  afterEach(() => vi.restoreAllMocks());

  async function startedService() {
    const send = vi.fn(async (_method: string, _params?: { expression?: string }) => ({
      result: { value: undefined },
    }));
    let connected = false;
    const connect = vi.spyOn(MetroBridge.prototype, 'connect').mockImplementation(async () => {
      connected = true;
    });
    const close = vi.spyOn(MetroBridge.prototype, 'close').mockImplementation(async () => {
      connected = false;
    });
    vi.spyOn(MetroBridge.prototype, 'connected', 'get').mockImplementation(() => connected);
    vi.spyOn(MetroBridge.prototype, 'bridge', 'get').mockReturnValue({ send } as unknown as CdpBridge);
    const caps = {} as ReactNativeCapabilities;
    const browser = {} as WebdriverIO.Browser;
    const service = new ReactNativeWorkerService({}, caps);
    await service.before(caps, [], browser);
    return { service, browser, send, connect, close };
  }

  const sentScripts = (send: Awaited<ReturnType<typeof startedService>>['send']) =>
    send.mock.calls.map(([, params]) => params?.expression ?? '');

  it('should close the old connection and open a new one', async () => {
    const { service, connect, close } = await startedService();
    connect.mockClear();

    await service.onReload();

    expect(close).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(close.mock.invocationCallOrder[0]).toBeLessThan(connect.mock.invocationCallOrder[0]);
  });

  it('should restore the old mocks without installing them again', async () => {
    const { service, browser, send } = await startedService();
    await browser.reactNative.mock('greet');
    send.mockClear();

    await service.onReload();

    expect(sentScripts(send)).toEqual([buildRestoreScript('greet')]);
    expect(browser.reactNative.isMockFunction('greet')).toBe(false);
  });

  it('should restore the old mocks on the next command when the app is not ready yet', async () => {
    const { service, browser, send, connect } = await startedService();
    await browser.reactNative.mock('greet');
    send.mockClear();
    connect.mockRejectedValueOnce(new Error('no target'));

    await service.onReload();
    expect(send).not.toHaveBeenCalled();
    await browser.reactNative.execute('1');

    expect(sentScripts(send)[0]).toBe(buildRestoreScript('greet'));
    expect(browser.reactNative.isMockFunction('greet')).toBe(false);
  });

  it('should keep mocks made after the reload when the connection drops', async () => {
    const { service, browser, send, close } = await startedService();
    await service.onReload();
    await browser.reactNative.mock('greet');
    await close.getMockImplementation()?.();
    send.mockClear();

    await browser.reactNative.execute('1');

    expect(sentScripts(send)[0]).toBe(buildInstallScript('greet'));
    expect(browser.reactNative.isMockFunction('greet')).toBe(true);
  });

  it('should do nothing before the service has started', async () => {
    const connect = vi.spyOn(MetroBridge.prototype, 'connect');

    await new ReactNativeWorkerService({}, {} as ReactNativeCapabilities).onReload();

    expect(connect).not.toHaveBeenCalled();
  });
});
