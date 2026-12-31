import { isAsyncFunction } from 'node:util/types';
import type { ElectronInterface, ElectronType } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { createElectronBrowserModeMock, createMock } from '../src/mock.js';
import { getMockSyncHooks } from '../src/mockFactory.js';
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

type ElectronMockExecuteFn = (
  electron: Partial<ElectronType>,
  apiName: string,
  funcName: string,
  ...additionalArgs: unknown[]
) => void;
type ElectronObj = Partial<Omit<ElectronType[ElectronInterface], 'on'>>;
type ExecuteCalls = [
  executeFn: ElectronMockExecuteFn,
  apiName: string,
  funcName: string,
  ...additionalArgs: unknown[],
][];

async function processExecuteCalls(electron: ElectronObj) {
  const executeCalls = (globalThis.browser.electron.execute as Mock).mock.calls as ExecuteCalls;
  const asyncExecuteCalls = executeCalls.filter(([executeFn]) => isAsyncFunction(executeFn));
  const syncExecuteCalls = executeCalls.filter(([executeFn]) => !isAsyncFunction(executeFn));

  // clear the mock
  (globalThis.browser.electron.execute as Mock).mockClear();

  // process sync calls
  for (const executeCall of syncExecuteCalls) {
    const [executeFn, apiName, funcName, ...additionalArgs] = executeCall;
    executeFn(electron, apiName, funcName, ...additionalArgs);
  }

  // process async calls
  return asyncExecuteCalls.length > 0
    ? Promise.all(
        asyncExecuteCalls.map(([executeFn, apiName, funcName, ...additionalArgs]) =>
          executeFn(electron, apiName, funcName, ...additionalArgs),
        ),
      )
    : Promise.resolve();
}

beforeEach(() => {
  mockFn = vi.fn();
  mockExecute = vi.fn();
  globalThis.browser = {
    electron: {
      execute: mockExecute,
    },
  } as unknown as WebdriverIO.Browser;
});

describe('Mock API', () => {
  describe('createMock()', () => {
    it('should create a mock with the expected name', async () => {
      const mock = await createMock('app', 'getName');

      expect(mock.getMockName()).toBe('electron.app.getName');
    });

    it('should create a mock with the expected methods', async () => {
      const mock = await createMock('app', 'getName');

      expect(mock.mockImplementation).toStrictEqual(expect.any(Function));
      expect(mock.mockImplementationOnce).toStrictEqual(expect.any(Function));
      expect(mock.mockReturnValue).toStrictEqual(expect.any(Function));
      expect(mock.mockReturnValueOnce).toStrictEqual(expect.any(Function));
      expect(mock.mockResolvedValue).toStrictEqual(expect.any(Function));
      expect(mock.mockResolvedValueOnce).toStrictEqual(expect.any(Function));
      expect(mock.mockRejectedValue).toStrictEqual(expect.any(Function));
      expect(mock.mockRejectedValueOnce).toStrictEqual(expect.any(Function));
      expect(mock.mockClear).toStrictEqual(expect.any(Function));
      expect(mock.mockReset).toStrictEqual(expect.any(Function));
      expect(mock.mockRestore).toStrictEqual(expect.any(Function));
      expect(mock.update).toStrictEqual(expect.any(Function));
    });

    it('should register sync hooks that locate the inner mock', async () => {
      const mock = await createMock('app', 'getName');

      expect(getMockSyncHooks(mock)).toStrictEqual({
        accessor: { kind: 'api', apiName: 'app', funcName: 'getName' },
        applyCalls: expect.any(Function),
      });
    });

    it('should initialise the inner mock', async () => {
      await createMock('app', 'getName');
      const electron = { app: { getName: () => 'actual name' } as Omit<ElectronType['app'], 'on'> };
      await processExecuteCalls(electron);

      expect(electron.app.getName).toStrictEqual(expect.anyMockFunction());
    });

    describe('update', () => {
      it('should update according to the status of the inner mock', async () => {
        const mock = await createMock('app', 'getFileIcon');
        mockExecute.mockImplementation((fn, apiName, funcName) => {
          return fn(
            {
              app: {
                getFileIcon: {
                  mock: {
                    calls: [['/path/to/another/icon', { size: 'small' }]],
                  },
                },
              },
            },
            apiName,
            funcName,
          );
        });
        await mock.update();
        const returnedMock = mock as unknown as Mock;

        expect(returnedMock).toHaveBeenCalledTimes(1);
        expect(returnedMock).toHaveBeenCalledWith('/path/to/another/icon', { size: 'small' });
      });

      it('should keep undefined arguments, nested or not, instead of turning them into null', async () => {
        const mock = await createMock('shell', 'openExternal');
        mockExecute.mockImplementation(async (fn, apiName, funcName) => {
          const electron = {
            shell: {
              openExternal: {
                mock: {
                  calls: [
                    ['https://a.test', undefined],
                    [[1, undefined], { b: undefined }],
                  ],
                },
              },
            },
          };
          // CDP returns the result as JSON.
          return JSON.parse(JSON.stringify(await fn(electron, apiName, funcName)));
        });
        await mock.update();
        const returnedMock = mock as unknown as Mock;

        expect(returnedMock.mock.calls).toStrictEqual([
          ['https://a.test', undefined],
          [[1, undefined], { b: undefined }],
        ]);
        expect(returnedMock).toHaveBeenCalledWith('https://a.test', undefined);
      });

      it('should update according to the empty calls', async () => {
        const mock = await createMock('app', 'getFileIcon');
        mockExecute.mockImplementation((fn, apiName, funcName) => {
          return fn(
            {
              app: {
                getFileIcon: {},
              },
            },
            apiName,
            funcName,
          );
        });
        await mock.update();
        const returnedMock = mock as unknown as Mock;

        expect(returnedMock).toHaveBeenCalledTimes(0);
      });

      it("should replace an argument that can't be copied, and keep the rest of the call", async () => {
        const mock = await createMock('app', 'getFileIcon');
        const getFileIcon = { mock: { calls: [['/icon.png', 1n]], results: [{ type: 'return', value: 'icon' }] } };
        mockExecute.mockImplementation((fn, apiName, funcName) => fn({ app: { getFileIcon } }, apiName, funcName));

        await mock.update();

        expect((mock as unknown as Mock).mock.calls).toStrictEqual([
          ['/icon.png', expect.stringContaining('[unserializable: ')],
        ]);
        expect((mock as unknown as Mock).mock.results).toStrictEqual([{ type: 'return', value: 'icon' }]);
      });

      it("should throw, and keep the calls it has, when the app's calls can't be read", async () => {
        const mock = await createMock('app', 'getFileIcon');
        const getFileIcon = { mock: { calls: [['/icon.png']], results: [{ type: 'return', value: 'icon' }] } };
        let readable = true;
        const app = {
          get getFileIcon() {
            if (!readable) {
              throw new Error('app is gone');
            }
            return getFileIcon;
          },
        };
        mockExecute.mockImplementation((fn, apiName, funcName) => fn({ app }, apiName, funcName));
        await mock.update();
        readable = false;

        await expect(mock.update()).rejects.toMatchObject({
          message: 'Native read failed for mock "electron.app.getFileIcon": app is gone',
        });
        expect((mock as unknown as Mock).mock.calls).toStrictEqual([['/icon.png']]);
      });

      it('should throw an error naming the mock when the read itself fails', async () => {
        const mock = await createMock('app', 'getFileIcon');
        mockExecute.mockRejectedValue(new Error('CDP connection closed'));

        await expect(mock.update()).rejects.toMatchObject({
          message: 'Native read failed for mock "electron.app.getFileIcon": CDP connection closed',
        });
      });

      it("should copy the app's results, including a value set with mockReturnValue", async () => {
        const mock = await createMock('app', 'getName');
        await mock.mockReturnValue('mocked');
        mockExecute.mockImplementation((fn, ...args) =>
          fn({ app: { getName: { mock: { calls: [[]], results: [{ type: 'return', value: 'mocked' }] } } } }, ...args),
        );

        await mock.update();

        expect(mock).toHaveReturnedWith('mocked');
      });

      it('should copy the value an async result settled with, and keep it a promise', async () => {
        const mock = await createMock('app', 'getName');
        const results = [
          { type: 'return', value: Promise.resolve('mocked') },
          { type: 'return', value: Promise.reject(new Error('denied')) },
        ];
        mockExecute.mockImplementation(async (fn, ...args) =>
          // CDP returns the result as JSON.
          JSON.parse(JSON.stringify(await fn({ app: { getName: { mock: { calls: [[], []], results } } } }, ...args))),
        );

        await mock.update();

        const [resolved, rejected] = (mock as unknown as Mock).mock.results;
        await expect(resolved.value).resolves.toBe('mocked');
        await expect(rejected.value).rejects.toThrow('denied');
      });

      it('should keep a result that is still pending as a pending promise', async () => {
        const mock = await createMock('app', 'getName');
        const results = [{ type: 'return', value: new Promise(() => {}) }];
        mockExecute.mockImplementation(async (fn, ...args) =>
          JSON.parse(JSON.stringify(await fn({ app: { getName: { mock: { calls: [[]], results } } } }, ...args))),
        );

        await mock.update();

        const [pending] = (mock as unknown as Mock).mock.results;
        const settled = await Promise.race([pending.value, Promise.resolve('pending')]);
        expect(settled).toBe('pending');
      });

      it('should settle a pending result once a later sync finds it settled in the app', async () => {
        const mock = await createMock('app', 'getName');
        let resolveInApp: (value: string) => void = () => {};
        const results = [{ type: 'return', value: new Promise((resolve) => (resolveInApp = resolve)) }];
        mockExecute.mockImplementation(async (fn, ...args) =>
          JSON.parse(JSON.stringify(await fn({ app: { getName: { mock: { calls: [[]], results } } } }, ...args))),
        );
        await mock.update();
        const [pending] = (mock as unknown as Mock).mock.results;

        resolveInApp('mocked');
        await mock.update();

        const [result] = (mock as unknown as Mock).mock.results;
        expect(result.value).toBe(pending.value);
        await expect(result.value).resolves.toBe('mocked');
      });

      it('should reject a pending result once a later sync finds it rejected in the app', async () => {
        const mock = await createMock('app', 'getName');
        let rejectInApp: (error: Error) => void = () => {};
        const inApp = new Promise((_resolve, reject) => (rejectInApp = reject));
        inApp.catch(() => {});
        const results = [{ type: 'return', value: inApp }];
        mockExecute.mockImplementation(async (fn, ...args) =>
          JSON.parse(JSON.stringify(await fn({ app: { getName: { mock: { calls: [[]], results } } } }, ...args))),
        );
        await mock.update();

        rejectInApp(new Error('denied'));
        await mock.update();

        const [result] = (mock as unknown as Mock).mock.results;
        await expect(result.value).rejects.toThrow('denied');
      });

      it('should not leave an unhandled rejection when a pending result later rejects unread', async () => {
        const unhandled = vi.fn();
        process.on('unhandledRejection', unhandled);
        try {
          const mock = await createMock('app', 'getName');
          let rejectInApp: (error: Error) => void = () => {};
          const inApp = new Promise((_resolve, reject) => (rejectInApp = reject));
          inApp.catch(() => {});
          const results = [{ type: 'return', value: inApp }];
          mockExecute.mockImplementation(async (fn, ...args) =>
            JSON.parse(JSON.stringify(await fn({ app: { getName: { mock: { calls: [[]], results } } } }, ...args))),
          );
          await mock.update();

          rejectInApp(new Error('denied'));
          await mock.update();
          await new Promise((resolve) => setTimeout(resolve, 10));

          expect(unhandled).not.toHaveBeenCalled();
        } finally {
          process.off('unhandledRejection', unhandled);
        }
      });

      it("should replace a result that can't be copied, and keep the calls", async () => {
        const mock = await createMock('app', 'getName');
        const results = [
          { type: 'return', value: 1n },
          { type: 'return', value: 'fine' },
        ];
        mockExecute.mockImplementation(async (fn, ...args) =>
          JSON.parse(
            JSON.stringify(await fn({ app: { getName: { mock: { calls: [['a'], ['b']], results } } } }, ...args)),
          ),
        );

        await mock.update();

        const returnedMock = mock as unknown as Mock;
        expect(returnedMock.mock.calls).toStrictEqual([['a'], ['b']]);
        expect(returnedMock.mock.results[0]).toStrictEqual({
          type: 'return',
          value: expect.stringContaining('[unserializable: '),
        });
        expect(returnedMock.mock.results[1]).toStrictEqual({ type: 'return', value: 'fine' });
      });

      it('should replace only the reference that closes a cycle, and copy large values in full', async () => {
        const mock = await createMock('app', 'getName');
        const cyclic: Record<string, unknown> = { id: 1 };
        cyclic.self = cyclic;
        const owner = { name: 'x' };
        const rows = Array.from({ length: 20_000 }, (_, id) => ({ id, owner }));
        const getName = { mock: { calls: [[cyclic, rows]], results: [{ type: 'return', value: 'fine' }] } };
        mockExecute.mockImplementation(async (fn, ...args) => fn({ app: { getName } }, ...args));

        await mock.update();

        expect((mock as unknown as Mock).mock.calls).toStrictEqual([[{ id: 1, self: '[Circular]' }, rows]]);
      });

      it('should copy what follows an undefined property the same way', async () => {
        const mock = await createMock('app', 'getName');
        const cyclic: Record<string, unknown> = { empty: undefined, onDone: () => 1 };
        cyclic.self = cyclic;
        const getName = { mock: { calls: [[cyclic]], results: [{ type: 'return', value: 'fine' }] } };
        mockExecute.mockImplementation(async (fn, ...args) => fn({ app: { getName } }, ...args));

        await mock.update();

        expect((mock as unknown as Mock).mock.calls).toStrictEqual([[{ empty: undefined, self: '[Circular]' }]]);
      });

      it('should mark a function that is a whole argument, and leave it out of objects', async () => {
        const mock = await createMock('app', 'getName');
        const onDone = () => 1;
        const getName = {
          mock: { calls: [[onDone, { id: 1, onDone }]], results: [{ type: 'return', value: onDone }] },
        };
        mockExecute.mockImplementation(async (fn, ...args) => fn({ app: { getName } }, ...args));

        await mock.update();

        const { calls, results } = (mock as unknown as Mock).mock;
        expect(calls).toStrictEqual([['[Function]', { id: 1 }]]);
        expect(results).toStrictEqual([{ type: 'return', value: '[Function]' }]);
      });

      it('should stop copying a value that nests too deep', async () => {
        const mock = await createMock('app', 'getName');
        let node: Record<string, unknown> = {};
        for (let i = 0; i < 1_000; i++) {
          node = { node };
        }
        const getName = { mock: { calls: [[node]], results: [{ type: 'return', value: 'fine' }] } };
        mockExecute.mockImplementation(async (fn, ...args) => fn({ app: { getName } }, ...args));

        await mock.update();

        const copied = JSON.stringify((mock as unknown as Mock).mock.calls[0][0]);
        expect(copied.split('{')).toHaveLength(101);
        expect(copied).toContain('"[Too deep]"');
      });

      it("should not run the mock's implementation in the test process when syncing its calls", async () => {
        const mock = await createMock('dialog', 'showMessageBox');
        await mock.mockImplementation(() => {
          throw new Error('denied');
        });
        mockExecute.mockImplementation(async (fn, ...args) => {
          const electron = {
            dialog: {
              showMessageBox: { mock: { calls: [[]], results: [{ type: 'throw', value: new Error('denied') }] } },
            },
          };
          // CDP returns the result as JSON.
          return JSON.parse(JSON.stringify(await fn(electron, ...args)));
        });

        await mock.update();

        const [result] = (mock as unknown as Mock).mock.results;
        expect(mock).toHaveBeenCalledTimes(1);
        expect(result.type).toBe('throw');
        expect(result.value).toBeInstanceOf(Error);
        expect((result.value as Error).message).toBe('denied');
      });

      it('should place synced calls in the call order shared with other mocks', async () => {
        const first = await createMock('app', 'getName');
        const second = await createMock('app', 'getVersion');
        const callsOf = (funcName: string) => ({ app: { [funcName]: { mock: { calls: [[]] } } } });

        mockExecute.mockImplementation((fn, ...args) => fn(callsOf('getName'), ...args));
        await first.update();
        mockExecute.mockImplementation((fn, ...args) => fn(callsOf('getVersion'), ...args));
        await second.update();

        const [firstOrder] = (first as unknown as Mock).mock.invocationCallOrder;
        const [secondOrder] = (second as unknown as Mock).mock.invocationCallOrder;
        expect(secondOrder).toBeGreaterThan(firstOrder);
      });
    });

    describe('mockImplementation', () => {
      it('should set mockImplementation of the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = { app: { getName: () => 'actual name' } as Omit<ElectronType['app'], 'on'> };
        await processExecuteCalls(electron);
        await mock.mockImplementation(() => 'mock implementation');
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('mock implementation');
      });
    });

    describe('mockImplementationOnce', () => {
      it('should set mockImplementationOnce of the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = { app: { getName: () => 'actual name' } as Omit<ElectronType['app'], 'on'> };
        await processExecuteCalls(electron);
        await mock.mockImplementation(() => 'default mock implementation');
        await mock.mockImplementationOnce(() => 'first mock implementation');
        await mock.mockImplementationOnce(() => 'second mock implementation');
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('first mock implementation');
        expect(electron.app.getName()).toBe('second mock implementation');
        expect(electron.app.getName()).toBe('default mock implementation');
        expect(electron.app.getName()).toBe('default mock implementation');
      });
    });

    describe('mockReturnValue', () => {
      it('should set mockReturnValue of the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = { app: { getName: () => 'actual name' } as Omit<ElectronType['app'], 'on'> };
        await processExecuteCalls(electron);
        await mock.mockReturnValue('mock return value');
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('mock return value');
      });
    });

    describe('mockReturnValueOnce', () => {
      it('should set mockReturnValueOnce of the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = { app: { getName: () => 'actual name' } as Omit<ElectronType['app'], 'on'> };
        await processExecuteCalls(electron);
        await mock.mockReturnValue('default mock return value');
        await mock.mockReturnValueOnce('first mock return value');
        await mock.mockReturnValueOnce('second mock return value');
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('first mock return value');
        expect(electron.app.getName()).toBe('second mock return value');
        expect(electron.app.getName()).toBe('default mock return value');
      });
    });

    describe('mockResolvedValue', () => {
      it('should set mockResolvedValue of the inner mock', async () => {
        const mock = await createMock('app', 'getFileIcon');
        const electron = {
          app: { getFileIcon: () => Promise.resolve('actual fileIcon') } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.mockResolvedValue('mock resolved value');
        await processExecuteCalls(electron);

        expect(await electron.app.getFileIcon('/path/to/icon')).toBe('mock resolved value');
      });
    });

    describe('mockResolvedValueOnce', () => {
      it('should set mockResolvedValueOnce of the inner mock', async () => {
        const mock = await createMock('app', 'getFileIcon');
        const electron = {
          app: { getFileIcon: () => Promise.resolve('actual fileIcon') } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.mockResolvedValue('default mock resolved value');
        await mock.mockResolvedValueOnce('first mock resolved value');
        await mock.mockResolvedValueOnce('second mock resolved value');
        await processExecuteCalls(electron);

        expect(await electron.app.getFileIcon('/path/to/icon')).toBe('first mock resolved value');
        expect(await electron.app.getFileIcon('/path/to/icon')).toBe('second mock resolved value');
        expect(await electron.app.getFileIcon('/path/to/icon')).toBe('default mock resolved value');
      });
    });

    describe('mockRejectedValue', () => {
      it('should set mockRejectedValue of the inner mock', async () => {
        const mock = await createMock('app', 'getFileIcon');
        const electron = {
          app: { getFileIcon: () => Promise.resolve('actual fileIcon') } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.mockRejectedValue('mock rejected value');
        await processExecuteCalls(electron);

        await expect(() => electron.app.getFileIcon('/path/to/icon')).rejects.toThrow('mock rejected value');
      });
    });

    describe('mockRejectedValueOnce', () => {
      it('should set mockRejectedValueOnce of the inner mock', async () => {
        const mock = await createMock('app', 'getFileIcon');
        const electron = {
          app: { getFileIcon: () => Promise.resolve('actual fileIcon') } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.mockRejectedValue('default mock rejected value');
        await mock.mockRejectedValueOnce('first mock rejected value');
        await mock.mockRejectedValueOnce('second mock rejected value');
        await processExecuteCalls(electron);

        await expect(electron.app.getFileIcon('/path/to/icon')).rejects.toThrow('first mock rejected value');
        await expect(electron.app.getFileIcon('/path/to/icon')).rejects.toThrow('second mock rejected value');
        await expect(electron.app.getFileIcon('/path/to/icon')).rejects.toThrow('default mock rejected value');
      });
    });

    describe('mockClear', () => {
      it('should clear the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);

        electron.app.getName();
        electron.app.getName();
        electron.app.getName();

        expect((electron.app.getName as Mock).mock.calls).toStrictEqual([[], [], []]);

        await mock.mockClear();
        await processExecuteCalls(electron);

        expect((electron.app.getName as Mock).mock.calls).toStrictEqual([]);
      });
    });

    describe('mockReset', () => {
      it('should reset the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.mockImplementation(() => 'mocked name');
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('mocked name');
        expect((electron.app.getName as Mock).mock.calls).toStrictEqual([[]]);

        await mock.mockReset();
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBeUndefined();
        expect((electron.app.getName as Mock).mock.calls).toStrictEqual([[]]);
      });
    });

    describe('mockRestore', () => {
      it('should restore the inner mock', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        globalThis.originalApi = {
          app: { getName: () => 'actual name' },
        } as ElectronType;
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBeUndefined();
        expect((electron.app.getName as Mock).mock.calls).toStrictEqual([[]]);

        await mock.mockRestore();
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('actual name');
      });

      const createRestored = async () => {
        mockStore.clear();
        const original = () => 'actual name';
        const electron = { app: { getName: original } as unknown as Omit<ElectronType['app'], 'on'> };
        const mock = await createMock('app', 'getName');
        await processExecuteCalls(electron);
        mockStore.setMock(globalThis.browser, mock);
        const heldByApp = electron.app.getName;

        await mock.mockRestore();
        await processExecuteCalls(electron);

        return { mock, electron, original, heldByApp };
      };

      it('should put the original function back in the app', async () => {
        const { electron, original } = await createRestored();

        expect(electron.app.getName).toBe(original);
      });

      it('should restore the original for a copy of the mock the app saved', async () => {
        const { heldByApp } = await createRestored();

        expect(heldByApp()).toBe('actual name');
      });

      it('should remove the mock from the store', async () => {
        await createRestored();

        expect(mockStore.getMocks(globalThis.browser)).toEqual([]);
      });

      it('should leave the original in place when the mock is reset afterwards', async () => {
        const { mock, electron } = await createRestored();

        await mock.mockReset();
        await processExecuteCalls(electron);

        expect(electron.app.getName()).toBe('actual name');
      });
    });

    describe('mockReturnThis', () => {
      it('should allow chaining', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name', getVersion: () => 'actual version' } as unknown as Omit<
            ElectronType['app'],
            'on'
          >,
        };
        await processExecuteCalls(electron);
        await mock.mockReturnThis();
        await processExecuteCalls(electron);

        expect((electron.app.getName() as unknown as Omit<ElectronType['app'], 'on'>).getVersion()).toBe(
          'actual version',
        );
      });
    });

    describe('withImplementation', () => {
      it('should temporarily override mock implementation with sync callback', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.withImplementation(
          () => 'temporary name',
          (electron) => electron.app.getName(),
        );
        const executeResults = await processExecuteCalls(electron);

        expect(executeResults).toStrictEqual(['temporary name']);
      });

      it('should temporarily override mock implementation with async callback', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.withImplementation(
          () => 'temporary name',
          async (electron) => electron.app.getName(),
        );
        const executeResults = await processExecuteCalls(electron);

        expect(executeResults).toStrictEqual(['temporary name']);
      });

      it('should keep the temporary implementation until an async callback settles', async () => {
        const mock = await createMock('app', 'getName');
        const electron = {
          app: { getName: () => 'actual name' } as unknown as Omit<ElectronType['app'], 'on'>,
        };
        await processExecuteCalls(electron);
        await mock.withImplementation(
          () => 'temporary name',
          async (electron) => {
            await Promise.resolve();
            return electron.app.getName();
          },
        );
        const executeResults = await processExecuteCalls(electron);

        expect(executeResults).toStrictEqual(['temporary name']);
      });

      it('should run as a user script, so callback errors reject and the mocks sync', async () => {
        const mock = await createMock('app', 'getName');
        mockExecute.mockClear();

        await mock.withImplementation(
          () => 'temporary name',
          () => undefined,
        );

        expect(mockExecute.mock.calls[0]).not.toContainEqual({ internal: true });
      });

      it('should throw when the function is no longer mocked', async () => {
        const mock = await createMock('app', 'getName');
        const app = { getName: () => 'actual name' };
        const electron = { app: app as unknown as Omit<ElectronType['app'], 'on'> };
        await processExecuteCalls(electron);
        app.getName = () => 'actual name';

        await mock.withImplementation(
          () => 'temporary name',
          (electron) => electron.app.getName(),
        );

        await expect(processExecuteCalls(electron)).rejects.toMatchObject({ message: 'app.getName is not mocked' });
      });
    });
  });
});

describe('createElectronBrowserModeMock()', () => {
  let mockBrowser: { execute: Mock };

  beforeEach(() => {
    mockBrowser = {
      execute: vi.fn().mockResolvedValue(undefined),
    };
  });

  afterEach(() => {
    mockStore.clear();
  });

  function makeCallData(
    calls: unknown[][] = [],
    results: { type: string; value: unknown }[] = [],
    invocationCallOrder: number[] = [],
  ) {
    return { calls, results, invocationCallOrder };
  }

  it('should create a mock with the expected name', async () => {
    const mock = await createElectronBrowserModeMock('get-user-data', mockBrowser as unknown as WebdriverIO.Browser);
    expect(mock.getMockName()).toBe('electron.get-user-data');
  });

  it('should set __isElectronMock to true', async () => {
    const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
    expect(mock.__isElectronMock).toBe(true);
  });

  it("should register sync hooks that locate the page's mock", async () => {
    const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
    expect(getMockSyncHooks(mock)).toStrictEqual({
      accessor: { kind: 'browser', channel: 'my-channel' },
      applyCalls: expect.any(Function),
    });
  });

  it('should call browser.execute once during construction to register the channel', async () => {
    await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
    expect(mockBrowser.execute).toHaveBeenCalledTimes(1);
  });

  it.each(['mockClear', 'mockReset'] as const)('should keep the outer calls when %s fails in the page', async (op) => {
    const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
    mockBrowser.execute.mockResolvedValueOnce(makeCallData([['alice']], [{ type: 'return', value: 1 }], [1]));
    await mock.update();
    mockBrowser.execute.mockRejectedValueOnce(new Error('page closed'));

    await expect(mock[op]()).rejects.toMatchObject({ message: 'page closed' });

    expect(mock.mock.calls).toStrictEqual([['alice']]);
    expect(mock.getMockName()).toBe('electron.get-user');
    // One call each for registration, update and the failed op.
    expect(mockBrowser.execute).toHaveBeenCalledTimes(3);
  });

  describe('update()', () => {
    it('should populate mock.calls from browser-side call data', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce(
        makeCallData(
          [['alice'], ['bob']],
          [
            { type: 'return', value: 1 },
            { type: 'return', value: 2 },
          ],
          [1, 2],
        ),
      );

      await mock.update();

      expect(mock.mock.calls).toStrictEqual([['alice'], ['bob']]);
      expect(mock.mock.results).toStrictEqual([
        { type: 'return', value: 1 },
        { type: 'return', value: 2 },
      ]);
      expect(mock.mock.invocationCallOrder).toStrictEqual([1, 2]);
    });

    it('should fully replace existing calls — reset+same-count does not silently skip', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);

      // First sync: 2 calls with old arguments
      mockBrowser.execute.mockResolvedValueOnce(
        makeCallData(
          [['old-a'], ['old-b']],
          [
            { type: 'return', value: 'old1' },
            { type: 'return', value: 'old2' },
          ],
          [1, 2],
        ),
      );
      await mock.update();
      expect(mock.mock.calls).toStrictEqual([['old-a'], ['old-b']]);

      // Browser was cleared and re-invoked the same number of times with different args
      mockBrowser.execute.mockResolvedValueOnce(
        makeCallData(
          [['new-a'], ['new-b']],
          [
            { type: 'return', value: 'new1' },
            { type: 'return', value: 'new2' },
          ],
          [3, 4],
        ),
      );
      await mock.update();

      // Must replace, not keep stale calls
      expect(mock.mock.calls).toStrictEqual([['new-a'], ['new-b']]);
      expect(mock.mock.invocationCallOrder).toStrictEqual([3, 4]);
    });

    it('should apply incremental, unchanged, reset, and stale batch slices cleanly', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
      const applyCalls = getMockSyncHooks(mock)?.applyCalls;
      expect(applyCalls).toBeDefined();

      applyCalls?.({ unchanged: true, calls: [], results: [], invocationCallOrder: [] });
      expect(mock.mock.calls).toStrictEqual([]);

      applyCalls?.({
        start: 0,
        calls: [['a']],
        results: [{ type: 'return', value: 1 }],
        invocationCallOrder: [10],
      });
      applyCalls?.({
        start: 1,
        calls: [['b']],
        results: [{ type: 'return', value: 2 }],
        invocationCallOrder: [11],
      });
      expect(mock.mock.calls).toStrictEqual([['a'], ['b']]);
      expect(mock.mock.invocationCallOrder).toStrictEqual([10, 11]);

      applyCalls?.({
        reset: true,
        start: 0,
        calls: [['fresh']],
        results: [{ type: 'return', value: 3 }],
        invocationCallOrder: [20],
      });
      expect(mock.mock.calls).toStrictEqual([['fresh']]);
      expect(mock.mock.invocationCallOrder).toStrictEqual([20]);

      mockBrowser.execute.mockResolvedValueOnce(undefined);
      await mock.mockClear();
      applyCalls?.({
        start: 1,
        calls: [['stale']],
        results: [{ type: 'return', value: 4 }],
        invocationCallOrder: [21],
      });
      expect(mock.mock.calls).toStrictEqual([]);
    });

    it('should clear outer mock when browser reports zero calls', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);

      mockBrowser.execute.mockResolvedValueOnce(makeCallData([['arg']], [{ type: 'return', value: 'v' }], [1]));
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);

      mockBrowser.execute.mockResolvedValueOnce(makeCallData());
      await mock.update();

      expect(mock.mock.calls).toHaveLength(0);
      expect(mock.mock.results).toHaveLength(0);
      expect(mock.mock.invocationCallOrder).toHaveLength(0);
    });

    it('should handle missing results gracefully by substituting a default result', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce({ calls: [['arg']], results: [], invocationCallOrder: [1] });

      await mock.update();

      expect(mock.mock.results).toStrictEqual([{ type: 'return', value: undefined }]);
    });

    it("should throw an error naming the mock, and keep its calls, when the page's calls can't be read", async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce(makeCallData([['alice']], [{ type: 'return', value: 1 }], [1]));
      await mock.update();
      mockBrowser.execute.mockRejectedValueOnce(new Error('Do not know how to serialize a BigInt'));

      await expect(mock.update()).rejects.toMatchObject({
        message: 'Browser-mode read failed for mock "electron.get-user": Do not know how to serialize a BigInt',
      });
      expect(mock.mock.calls).toStrictEqual([['alice']]);
    });

    it('should throw, and keep its calls, when the page returns no call data', async () => {
      const mock = await createElectronBrowserModeMock('get-user', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce(makeCallData([['alice']], [{ type: 'return', value: 1 }], [1]));
      await mock.update();
      mockBrowser.execute.mockResolvedValueOnce(null);

      await expect(mock.update()).rejects.toMatchObject({
        message: 'Browser-mode read failed for mock "electron.get-user": the page returned no call data',
      });
      expect(mock.mock.calls).toStrictEqual([['alice']]);
    });
  });

  describe('mockClear()', () => {
    it('should clear call history on both browser-side and outer mock', async () => {
      const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce(makeCallData([['arg']], [{ type: 'return', value: 1 }], [1]));
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);

      await mock.mockClear();

      expect(mock.mock.calls).toHaveLength(0);
    });
  });

  describe('withImplementation()', () => {
    it('should call mock.update() after the browser callback so call data is synced to the outer mock', async () => {
      const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);

      mockBrowser.execute
        .mockResolvedValueOnce('callback-result')
        .mockResolvedValueOnce(makeCallData([['arg']], [{ type: 'return', value: 'callback-result' }], [1]));

      await mock.withImplementation(
        () => 'impl',
        () => undefined,
      );

      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });

    it('throws when the browser-side callback fails', async () => {
      const mock = await createElectronBrowserModeMock('err-channel', mockBrowser as unknown as WebdriverIO.Browser);

      mockBrowser.execute.mockResolvedValueOnce({ __wdioAsyncErr__: 'boom' });

      await expect(
        mock.withImplementation(
          () => undefined,
          () => undefined,
        ),
      ).rejects.toThrow('boom');
    });

    it('should sync the calls made before the browser-side callback failed', async () => {
      const mock = await createElectronBrowserModeMock('err-channel', mockBrowser as unknown as WebdriverIO.Browser);

      mockBrowser.execute
        .mockResolvedValueOnce({ __wdioAsyncErr__: 'boom' })
        .mockResolvedValueOnce(makeCallData([['arg']], [{ type: 'return', value: undefined }], [1]));

      await expect(
        mock.withImplementation(
          () => undefined,
          () => undefined,
        ),
      ).rejects.toMatchObject({ message: 'boom' });
      expect(mock.mock.calls).toStrictEqual([['arg']]);
    });
  });

  describe('mockRestore()', () => {
    it('should unregister the channel in the page and remove the mock from the store', async () => {
      const browser = mockBrowser as unknown as WebdriverIO.Browser;
      const mock = await createElectronBrowserModeMock('my-channel', browser);
      mockStore.setMock(browser, mock);
      mockBrowser.execute.mockClear();

      await mock.mockRestore();

      expect(mockBrowser.execute).toHaveBeenCalledOnce();
      expect(mockBrowser.execute.mock.calls[0][0]).toContain('delete window.__wdio_mocks__["my-channel"]');
      expect(mockStore.getMocks(browser)).toEqual([]);
    });

    it('should still remove the mock from the store when the page call fails', async () => {
      const browser = mockBrowser as unknown as WebdriverIO.Browser;
      const mock = await createElectronBrowserModeMock('my-channel', browser);
      mockStore.setMock(browser, mock);
      mockBrowser.execute.mockRejectedValueOnce(new Error('page closed'));

      await expect(mock.mockRestore()).rejects.toMatchObject({ message: 'page closed' });

      expect(mockStore.getMocks(browser)).toEqual([]);
    });

    it('should retry a failed unregistration, then stop once it succeeds', async () => {
      const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockClear();
      mockBrowser.execute.mockRejectedValueOnce(new Error('page closed'));

      await expect(mock.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
      await mock.mockRestore();
      await mock.mockRestore();

      expect(mockBrowser.execute).toHaveBeenCalledTimes(2);
      expect(mockBrowser.execute.mock.calls[1][0]).toContain('delete window.__wdio_mocks__["my-channel"]');
    });

    it('should leave a newer mock of the channel alone when retried after a failure', async () => {
      const browser = mockBrowser as unknown as WebdriverIO.Browser;
      const old = await createElectronBrowserModeMock('my-channel', browser);
      mockStore.setMock(browser, old);
      mockBrowser.execute.mockRejectedValueOnce(new Error('page closed'));
      await expect(old.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
      const newer = await createElectronBrowserModeMock('my-channel', browser);
      mockStore.setMock(browser, newer);
      mockBrowser.execute.mockClear();

      await old.mockRestore();

      expect(mockBrowser.execute).not.toHaveBeenCalled();
      expect(mockStore.getMocks(browser)).toEqual([['electron.my-channel', newer]]);
    });

    it('should leave a newer mock of the channel alone when called again', async () => {
      const browser = mockBrowser as unknown as WebdriverIO.Browser;
      const old = await createElectronBrowserModeMock('my-channel', browser);
      await old.mockRestore();
      const newer = await createElectronBrowserModeMock('my-channel', browser);
      mockStore.setMock(browser, newer);
      mockBrowser.execute.mockClear();

      await old.mockRestore();

      expect(mockBrowser.execute).not.toHaveBeenCalled();
      expect(mockStore.getMocks(browser)).toEqual([['electron.my-channel', newer]]);
    });

    it('should clear the outer mock call history on restore', async () => {
      const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);
      mockBrowser.execute.mockResolvedValueOnce(makeCallData([['arg']], [{ type: 'return', value: 1 }], [1]));
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);

      await mock.mockRestore();

      expect(mock.mock.calls).toHaveLength(0);
    });

    it('should preserve the mock name across restore', async () => {
      const mock = await createElectronBrowserModeMock('my-channel', mockBrowser as unknown as WebdriverIO.Browser);

      await mock.mockRestore();

      expect(mock.getMockName()).toBe('electron.my-channel');
    });
  });
});
