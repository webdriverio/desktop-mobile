import type { ElectronFunctionMock } from '@wdio/native-types';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { buildMockMethods, restoreElectronFunctionality } from '../src/mockFactory.js';
import mockStore from '../src/mockStore.js';

let mockFn: Mock;
let mockExecute: Mock;

vi.doMock('@wdio/native-spy', () => ({
  fn: (_impl: unknown, options?: { original?: (...args: unknown[]) => unknown }) => {
    if (options?.original) {
      const originalFn = options.original;
      mockFn.mockRestore = vi.fn(function () {
        mockFn.mockClear();
        mockFn.mockImplementation(originalFn);
        return mockFn;
      }) as unknown as typeof mockFn.mockRestore;
    }
    return mockFn;
  },
}));

beforeEach(() => {
  mockStore.clear();
  mockFn = vi.fn();
  mockExecute = vi.fn();
  globalThis.browser = {
    electron: {
      execute: mockExecute,
    },
  } as unknown as WebdriverIO.Browser;
});

describe('restoreElectronFunctionality()', () => {
  it('should call mockRestore on the function when available and restore originalApi reference', async () => {
    const mockRestoreFn = vi.fn();
    const originalFn = () => 'original';
    const electronApp: Record<string, unknown> = { getName: { mockRestore: mockRestoreFn } };
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      (globalThis as Record<string, unknown>).originalApi = { app: { getName: originalFn } };
      return fn({ app: electronApp }, ...args);
    });

    const result = await restoreElectronFunctionality('app', 'getName', globalThis.browser);

    expect(mockRestoreFn).toHaveBeenCalledTimes(1);
    expect(electronApp.getName).toBe(originalFn);
    expect(result).toBe('SUCCESS_MOCK_RESTORE');
  });

  it('should restore from originalApi as a fallback', async () => {
    const originalFn = () => 'original';
    const electronApp: Record<string, unknown> = { getName: () => 'current' };
    const electron = { app: electronApp };

    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      (globalThis as Record<string, unknown>).originalApi = { app: { getName: originalFn } };
      return fn(electron, ...args);
    });

    const result = await restoreElectronFunctionality('app', 'getName', globalThis.browser);

    expect(electronApp.getName).toBe(originalFn);
    expect(result).toBe('SUCCESS_FALLBACK');
  });

  it('should return the in-app error rather than reject, so a mock of a missing API still restores', async () => {
    const electron = {
      get app(): never {
        throw new Error('app is gone');
      },
    };
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(electron, ...args));

    await expect(restoreElectronFunctionality('app', 'getName', globalThis.browser)).resolves.toBe(
      'ERROR: Error: app is gone',
    );
  });

  it('should return NO_RESTORE_AVAILABLE when no restore path exists', async () => {
    const electronApp: Record<string, unknown> = { getName: () => 'current' };
    const electron = { app: electronApp };

    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      delete (globalThis as Record<string, unknown>).originalApi;
      return fn(electron, ...args);
    });

    const result = await restoreElectronFunctionality('app', 'getName', globalThis.browser);

    expect(result).toBe('NO_RESTORE_AVAILABLE');
  });
});

describe('buildMockMethods() when the app call fails', () => {
  let outerMock: Mock;
  let mock: ElectronFunctionMock;

  beforeEach(async () => {
    outerMock = vi.fn() as unknown as Mock;
    outerMock.getMockName = vi.fn(() => 'electron.app.getName');
    outerMock.mockName = vi.fn();
    outerMock.mockClear = vi.fn();
    outerMock.mockReset = vi.fn();
    outerMock.mockImplementation = vi.fn();
    outerMock.mockImplementationOnce = vi.fn();
    mock = vi.fn() as unknown as ElectronFunctionMock;

    await buildMockMethods(mock, {
      accessor: { kind: 'api', apiName: 'app', funcName: 'getName' },
      outerMock,
      outerMockClear: outerMock.mockClear.bind(outerMock),
      outerMockReset: outerMock.mockReset.bind(outerMock),
      outerMockImplementation: outerMock.mockImplementation.bind(outerMock),
      outerMockImplementationOnce: outerMock.mockImplementationOnce.bind(outerMock),
      browserToUse: globalThis.browser,
    });
    mockExecute.mockRejectedValue(new Error('WebSocket is not connected'));
  });

  it.each(['mockClear', 'mockReset', 'mockRestore'] as const)(
    'should leave the outer mock alone when %s fails',
    async (op) => {
      mockStore.setMock(globalThis.browser, { getMockName: () => 'electron.app.getName' } as ElectronFunctionMock);
      await expect(mock[op]()).rejects.toMatchObject({ message: 'WebSocket is not connected' });

      expect(outerMock.mockClear).not.toHaveBeenCalled();
      expect(outerMock.mockReset).not.toHaveBeenCalled();
      expect(mockStore.getMocks(globalThis.browser)).toHaveLength(1);
      expect(mockExecute).toHaveBeenCalledOnce();
    },
  );

  it.each(['ERROR: Error: app is gone', 'NO_RESTORE_AVAILABLE'])(
    'should keep the mock in mockStore when restoreElectronFunctionality returns %s',
    async (restoreStatus) => {
      mockStore.setMock(globalThis.browser, { getMockName: () => 'electron.app.getName' } as ElectronFunctionMock);
      mockExecute.mockResolvedValueOnce(restoreStatus);

      await mock.mockRestore();

      expect(outerMock.mockClear).not.toHaveBeenCalled();
      expect(mockStore.getMocks(globalThis.browser)).toHaveLength(1);
    },
  );

  it('should delete by canonical accessor key even if the mock was renamed with mockName()', async () => {
    const apiEntry = { getMockName: () => 'electron.app.getName' } as ElectronFunctionMock;
    const otherEntry = { getMockName: () => 'custom-name' } as ElectronFunctionMock;
    mockStore.setMock(globalThis.browser, apiEntry);
    mockStore.setMock(globalThis.browser, otherEntry);
    outerMock.getMockName = vi.fn(() => 'custom-name');
    mockExecute.mockResolvedValueOnce('SUCCESS_MOCK_RESTORE');

    await mock.mockRestore();

    expect(outerMock.mockClear).toHaveBeenCalledOnce();
    expect(mockStore.getMocks(globalThis.browser)).toStrictEqual([['custom-name', otherEntry]]);
  });
});

describe('buildMockMethods() with prototype accessor', () => {
  let innerMock: Record<string, Mock>;
  let outerMock: Mock;
  let mock: ElectronFunctionMock;

  beforeEach(async () => {
    innerMock = {
      mockImplementation: vi.fn(),
      mockImplementationOnce: vi.fn(),
      mockReturnValue: vi.fn(),
      mockReturnValueOnce: vi.fn(),
      mockResolvedValue: vi.fn(),
      mockResolvedValueOnce: vi.fn(),
      mockRejectedValue: vi.fn(),
      mockRejectedValueOnce: vi.fn(),
      mockClear: vi.fn(),
      mockReset: vi.fn(),
      mockReturnThis: vi.fn(),
    };

    class MockTray {}
    MockTray.prototype.setTitle = innerMock;

    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
      fn({ Tray: MockTray }, ...args),
    );

    outerMock = vi.fn() as unknown as Mock;
    outerMock.getMockName = vi.fn(() => 'electron.Tray.setTitle');
    outerMock.mockName = vi.fn();
    outerMock.mockClear = vi.fn();
    outerMock.mockReset = vi.fn();
    outerMock.mockImplementation = vi.fn();
    outerMock.mockImplementationOnce = vi.fn();

    mock = vi.fn() as unknown as ElectronFunctionMock;

    await buildMockMethods(mock, {
      accessor: { kind: 'prototype', className: 'Tray', methodName: 'setTitle' },
      outerMock,
      outerMockClear: outerMock.mockClear.bind(outerMock),
      outerMockReset: outerMock.mockReset.bind(outerMock),
      outerMockImplementation: outerMock.mockImplementation.bind(outerMock),
      outerMockImplementationOnce: outerMock.mockImplementationOnce.bind(outerMock),
      browserToUse: globalThis.browser,
    });

    mockExecute.mockClear();
  });

  it('should route mockImplementation to the prototype method', async () => {
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      class MockTray {}
      MockTray.prototype.setTitle = innerMock;
      return fn({ Tray: MockTray }, ...args);
    });

    await mock.mockImplementation(() => 'mocked');

    expect(innerMock.mockImplementation).toHaveBeenCalledTimes(1);
  });

  it('should route mockClear to the prototype method and outer mock', async () => {
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      class MockTray {}
      MockTray.prototype.setTitle = innerMock;
      return fn({ Tray: MockTray }, ...args);
    });

    await mock.mockClear();

    expect(innerMock.mockClear).toHaveBeenCalledTimes(1);
    expect(outerMock.mockClear).toHaveBeenCalledTimes(1);
  });

  it('should restore prototype method from __protoOriginals on mockRestore', async () => {
    const originalFn = () => 'original setTitle';
    const trayPrototype: Record<string, unknown> = { setTitle: () => 'current' };

    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      (globalThis as Record<string, unknown>).__protoOriginals = { Tray: { setTitle: originalFn } };
      return fn({ Tray: { prototype: trayPrototype } }, ...args);
    });

    await mock.mockRestore();

    expect(trayPrototype.setTitle).toBe(originalFn);
  });

  it('should remove the mock from mockStore on mockRestore', async () => {
    mockStore.setMock(globalThis.browser, { getMockName: () => 'electron.Tray.setTitle' } as ElectronFunctionMock);
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
      fn({ Tray: { prototype: {} } }, ...args),
    );

    await mock.mockRestore();

    expect(mockStore.getMocks(globalThis.browser)).toEqual([]);
  });

  it('should delete the prototype method if __protoOriginals has no entry on mockRestore', async () => {
    const trayPrototype: Record<string, unknown> = { setTitle: () => 'current' };

    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      delete (globalThis as Record<string, unknown>).__protoOriginals;
      return fn({ Tray: { prototype: trayPrototype } }, ...args);
    });

    await mock.mockRestore();

    expect(Object.hasOwn(trayPrototype, 'setTitle')).toBe(false);
  });
});

describe('buildMockMethods() with constructor accessor', () => {
  let outerMock: Mock;
  let mock: ElectronFunctionMock;

  beforeEach(async () => {
    outerMock = vi.fn() as unknown as Mock;
    mock = vi.fn() as unknown as ElectronFunctionMock;
    await buildMockMethods(mock, {
      accessor: { kind: 'constructor', className: 'Tray' },
      outerMock,
      outerMockClear: vi.fn(),
      outerMockReset: vi.fn(),
      outerMockImplementation: vi.fn(),
      outerMockImplementationOnce: vi.fn(),
      browserToUse: globalThis.browser,
    });
  });

  it('should route mockReturnValue to the class itself', async () => {
    const Tray = { mockReturnValue: vi.fn() };
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn({ Tray }, ...args));

    await mock.mockReturnValue({ fake: 'tray' });

    expect(Tray.mockReturnValue).toHaveBeenCalledWith({ fake: 'tray' });
  });

  it('should remove only its own class mock on mockRestore', async () => {
    const classMocks = { Tray: vi.fn(), Menu: vi.fn() };
    (globalThis as Record<string, unknown>).__electronClassMocks = classMocks;
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn({}, ...args));

    await mock.mockRestore();

    expect(Object.keys(classMocks)).toEqual(['Menu']);
    delete (globalThis as Record<string, unknown>).__electronClassMocks;
  });

  it('should name the class when withImplementation finds it unmocked', async () => {
    mockExecute.mockImplementation((fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
      fn({ Tray: class {} }, ...args),
    );

    await expect(mock.withImplementation(vi.fn(), vi.fn())).rejects.toMatchObject({ message: 'Tray is not mocked' });
  });
});
