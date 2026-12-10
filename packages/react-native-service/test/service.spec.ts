import { describe, expect, it, vi } from 'vitest';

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
