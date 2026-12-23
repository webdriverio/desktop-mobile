import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { BrowserExtension, ElectronFunctionMock, ElectronServiceOptions } from '@wdio/native-types';
import { waitUntilWindowAvailable } from '@wdio/native-utils';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { clearAllMocks } from '../src/commands/clearAllMocks.js';
import { execute } from '../src/commands/executeCdp.js';
import { isMockFunction } from '../src/commands/isMockFunction.js';
import { mock } from '../src/commands/mock.js';
import { mockAll } from '../src/commands/mockAll.js';
import { resetAllMocks } from '../src/commands/resetAllMocks.js';
import { restoreAllMocks } from '../src/commands/restoreAllMocks.js';
import { type MockReadAccessor, setMockSyncHooks } from '../src/mockFactory.js';
import mockStore from '../src/mockStore.js';
import ElectronWorkerService from '../src/service.js';
import { clearPuppeteerSessions, ensureActiveWindowFocus } from '../src/window.js';
import { mockProcessProperty } from './helpers.js';

const commands = {
  clearAllMocks,
  isMockFunction,
  mock,
  mockAll,
  resetAllMocks,
  restoreAllMocks,
};

vi.mock('@wdio/native-utils', () => import('./mocks/native-utils.js'));

vi.mock('../src/window.js', () => {
  return {
    getActiveWindowHandle: vi.fn(),
    ensureActiveWindowFocus: vi.fn(),
    getPuppeteer: vi.fn(),
    clearPuppeteerSessions: vi.fn(),
  };
});

vi.mock('../src/commands/isMockFunction.js', () => ({ isMockFunction: vi.fn() }));
vi.mock('../src/commands/mock.js', async (importOriginal) => {
  const { multiremoteRootError } = await importOriginal<typeof import('../src/commands/mock.js')>();
  return { mock: vi.fn(), multiremoteRootError };
});
vi.mock('../src/commands/mockAll.js', () => ({ mockAll: vi.fn() }));
vi.mock('../src/commands/clearAllMocks.js', () => ({ clearAllMocks: vi.fn() }));
vi.mock('../src/commands/resetAllMocks.js', () => ({ resetAllMocks: vi.fn() }));
vi.mock('../src/commands/restoreAllMocks.js', () => ({ restoreAllMocks: vi.fn() }));

vi.mock('../src/commands/executeCdp', () => {
  return {
    execute: vi.fn(),
  };
});

vi.mock('../src/bridge', () => {
  const ElectronCdpBridge = vi.fn();
  ElectronCdpBridge.prototype.connect = vi.fn();
  ElectronCdpBridge.prototype.send = vi.fn();
  ElectronCdpBridge.prototype.on = vi.fn();
  return {
    getDebuggerEndpoint: vi.fn(),
    ElectronCdpBridge,
  };
});

vi.mock('../src/fuses', () => {
  return {
    checkInspectFuse: vi.fn().mockResolvedValue({ canUseCdpBridge: true }),
  };
});

vi.mock('../src/mockStore', () => {
  return {
    default: {
      getMocks: vi.fn().mockReturnValue([]),
      setMock: vi.fn(),
      getMock: vi.fn().mockImplementation(() => {
        throw new Error('No mock registered for key');
      }),
      deleteMock: vi.fn(),
      clear: vi.fn(),
    },
  };
});

vi.mock('../src/mock.js', () => ({
  createElectronBrowserModeMock: vi.fn().mockResolvedValue({ __isElectronMock: true }),
}));

vi.mock('../src/logCapture', () => {
  return {
    LogCaptureManager: vi.fn().mockImplementation(() => ({
      captureMainProcessLogs: vi.fn().mockResolvedValue(undefined),
      captureRendererLogs: vi.fn().mockResolvedValue(undefined),
      stopCapture: vi.fn(),
    })),
  };
});

const { mockSpawn } = vi.hoisted(() => ({ mockSpawn: vi.fn() }));

vi.mock('node:child_process', () => ({ default: { spawn: mockSpawn }, spawn: mockSpawn }));

let instance: ElectronWorkerService | undefined;

const emptyReads = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { calls: [], results: [] }]));

beforeEach(async () => {
  mockProcessProperty('platform', 'darwin');
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();

  // clearAllMocks() resets call records but not return values, so a test that
  // points getMocks at a failing mock would leak into the next; re-establish the
  // empty default each test (the scheduler now throws on a failed update).
  vi.mocked(mockStore.getMocks).mockReturnValue([]);

  vi.mocked(waitUntilWindowAvailable).mockImplementation(async () => Promise.resolve());
});

function syncedMock(accessor: MockReadAccessor) {
  const applyCalls = vi.fn();
  const fake = { applyCalls };
  setMockSyncHooks(fake, { accessor, applyCalls });
  return fake;
}

describe('Electron Worker Service', () => {
  let browser: WebdriverIO.Browser;

  describe('before()', () => {
    beforeEach(() => {
      vi.clearAllMocks();

      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {}, // Let the service initialize this
      } as unknown as WebdriverIO.Browser;
    });

    it('should initialize CDP bridge and add all electron commands to the browser object', async () => {
      instance = new ElectronWorkerService({}, {});

      await instance.before({}, [], browser);

      const { getDebuggerEndpoint, ElectronCdpBridge } = await import('../src/bridge.js');
      expect(getDebuggerEndpoint).toHaveBeenCalled();
      expect(ElectronCdpBridge).toHaveBeenCalled();

      const serviceApi = browser.electron as BrowserExtension['electron'];
      expect(serviceApi.clearAllMocks).toEqual(expect.any(Function));
      expect(serviceApi.execute).toEqual(expect.any(Function));
      expect(serviceApi.isMockFunction).toEqual(expect.any(Function));
      expect(serviceApi.mock).toEqual(expect.any(Function));
      expect(serviceApi.mockAll).toEqual(expect.any(Function));
      expect(serviceApi.resetAllMocks).toEqual(expect.any(Function));
      expect(serviceApi.restoreAllMocks).toEqual(expect.any(Function));
      expect(serviceApi.triggerDeeplink).toEqual(expect.any(Function));
      expect(serviceApi.emitEvent).toEqual(expect.any(Function));
    });

    it('should route emitEvent through electron.execute in native mode', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);
      const serviceApi = browser.electron as BrowserExtension['electron'];

      await serviceApi.emitEvent('did-update-info', { count: 3 }, 'extra');

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      expect(executeMock).toHaveBeenCalled();
      const lastCall = executeMock.mock.calls[executeMock.mock.calls.length - 1];
      // [browser, cdpBridge, fn, channel, args]
      expect(typeof lastCall[2]).toBe('function');
      expect(lastCall[3]).toBe('did-update-info');
      expect(lastCall[4]).toEqual([{ count: 3 }, 'extra']);
    });

    it('should run the mock commands on the browser', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      await browser.electron.mock('app', 'getName');
      await browser.electron.mockAll('dialog');
      await browser.electron.clearAllMocks('app');
      await browser.electron.resetAllMocks();
      await browser.electron.restoreAllMocks('dialog');

      expect(commands.mock).toHaveBeenCalledWith('app', 'getName');
      expect(commands.mockAll).toHaveBeenCalledWith('dialog');
      expect(commands.clearAllMocks).toHaveBeenCalledWith('app');
      expect(commands.restoreAllMocks).toHaveBeenCalledWith('dialog');
      for (const command of [
        commands.mock,
        commands.mockAll,
        commands.clearAllMocks,
        commands.resetAllMocks,
        commands.restoreAllMocks,
      ]) {
        expect(vi.mocked(command).mock.contexts).toEqual([{ browser }]);
      }
    });

    it('should provide a stubbed API when CDP bridge is unavailable', async () => {
      // Mock the CDP bridge initialization to fail
      const { checkInspectFuse } = await import('../src/fuses.js');
      vi.mocked(checkInspectFuse).mockResolvedValueOnce({ canUseCdpBridge: false });

      instance = new ElectronWorkerService({}, {});

      // Provide capabilities with a binary path to trigger the fuse check
      const capabilities = {
        'goog:chromeOptions': {
          binary: '/path/to/electron',
        },
      };

      await instance.before(capabilities, [], browser);

      const serviceApi = browser.electron as BrowserExtension['electron'];
      expect(serviceApi.clearAllMocks).toEqual(expect.any(Function));
      expect(serviceApi.execute).toEqual(expect.any(Function));
      expect(serviceApi.mock).toEqual(expect.any(Function));
      expect(serviceApi.mockAll).toEqual(expect.any(Function));
      expect(serviceApi.resetAllMocks).toEqual(expect.any(Function));
      expect(serviceApi.restoreAllMocks).toEqual(expect.any(Function));

      // triggerDeeplink does not require CDP, so it should not throw
      expect(() => serviceApi.triggerDeeplink).not.toThrow();

      vi.mocked(isMockFunction).mockReturnValueOnce(false);
      expect(serviceApi.isMockFunction(() => {})).toBe(false);
      expect(serviceApi.isMockFunction('app.getName')).toBe(false);

      // Test that CDP-dependent methods throw appropriate errors
      expect(() => serviceApi.execute(() => {})).toThrow('CDP bridge is not available, API is disabled');
      expect(() => serviceApi.clearAllMocks()).toThrow('CDP bridge is not available, API is disabled');
      expect(() => serviceApi.mock('app', 'getName')).toThrow('CDP bridge is not available, API is disabled');
      expect(() => serviceApi.mockAll('app')).toThrow('CDP bridge is not available, API is disabled');
      expect(() => serviceApi.resetAllMocks()).toThrow('CDP bridge is not available, API is disabled');
      expect(() => serviceApi.restoreAllMocks()).toThrow('CDP bridge is not available, API is disabled');
    });

    it('should disable the API with the connection error when the CDP bridge cannot connect', async () => {
      const { ElectronCdpBridge } = await import('../src/bridge.js');
      const connectionError = new Error('Connection refused');
      vi.mocked(ElectronCdpBridge.prototype.connect).mockRejectedValueOnce(connectionError);

      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const serviceApi = browser.electron as BrowserExtension['electron'];
      let thrown: unknown;
      try {
        serviceApi.execute(() => {});
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toMatchObject({
        message: 'CDP bridge could not connect to the main process, API is disabled: Connection refused',
        cause: connectionError,
      });
      expect(() => serviceApi.mock('app', 'getName')).toThrow('CDP bridge could not connect to the main process');
    });

    it('should log warning when fuse check has non-fatal error', async () => {
      const { checkInspectFuse } = await import('../src/fuses.js');
      vi.mocked(checkInspectFuse).mockResolvedValueOnce({
        canUseCdpBridge: true,
        error: 'Could not read fuse config, proceeding anyway',
      });

      instance = new ElectronWorkerService({}, {});
      const capabilities = {
        'goog:chromeOptions': {
          binary: '/path/to/electron',
        },
      };
      await instance.before(capabilities, [], browser);

      const serviceApi = browser.electron as BrowserExtension['electron'];
      expect(serviceApi.execute).toEqual(expect.any(Function));
    });

    it('should reject when waitUntilWindowAvailable fails', async () => {
      // Mock the @wdio/native-utils version which the service actually calls
      const nativeUtils = await import('@wdio/native-utils');
      vi.mocked(nativeUtils.waitUntilWindowAvailable).mockRejectedValueOnce(new Error('Window not found'));

      instance = new ElectronWorkerService({}, {});

      await expect(instance.before({}, [], browser)).rejects.toThrow('Window not found');
    });

    it('should install element command overrides with overwriteCommand', async () => {
      instance = new ElectronWorkerService({}, {});

      await instance.before({}, [], browser);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const calls = oc.mock.calls;
      const overridden = calls.map((c: unknown[]) => ({ name: c[0], options: c[2] }));
      expect(overridden).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'click', options: { attachToElement: true } }),
          expect.objectContaining({ name: 'doubleClick', options: { attachToElement: true } }),
          expect.objectContaining({ name: 'setValue', options: { attachToElement: true } }),
          expect.objectContaining({ name: 'clearValue', options: { attachToElement: true } }),
        ]),
      );
    });

    it('should update mocks after overridden element command executes', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockObj = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      storeModule.default.getMocks.mockReturnValueOnce([['electron.app.getName', mockObj]]);
      vi.mocked(execute).mockResolvedValueOnce(emptyReads('electron.app.getName'));

      const oc = vi.mocked((browser as any).overwriteCommand);
      const clickCall = oc.mock.calls.find((c: unknown[]) => c[0] === 'click');
      expect(clickCall).toBeDefined();
      const overrideFn = clickCall?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      await overrideFn?.call({} as unknown as WebdriverIO.Element, original);

      // The override syncs mocks through the batched scheduler
      expect(mockObj.applyCalls).toHaveBeenCalledTimes(1);
      expect(original).toHaveBeenCalled();
    });

    it('should chain a user-registered override instead of clobbering it', async () => {
      const order: string[] = [];
      // A user's own overwriteCommand('click', ...), as WDIO stores it.
      const userOverride = vi.fn(async function (
        this: unknown,
        origCommand: (...a: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) {
        order.push('user');
        return origCommand(...args);
      });
      (browser as any).__propertiesObject__ = { __elementOverrides__: { value: { click: userOverride } } };

      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockObj = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      storeModule.default.getMocks.mockReturnValueOnce([['electron.app.getName', mockObj]]);
      vi.mocked(execute).mockResolvedValueOnce(emptyReads('electron.app.getName'));

      const oc = vi.mocked((browser as any).overwriteCommand);
      const clickCall = oc.mock.calls.find((c: unknown[]) => c[0] === 'click');
      const overrideFn = clickCall?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn(async () => {
        order.push('original');
        return 'ok';
      });
      await overrideFn?.call({} as unknown as WebdriverIO.Element, original);

      // User's override stays the outer wrapper; its origClick ran the original
      // command AND drove the scheduler mock sync.
      expect(userOverride).toHaveBeenCalledOnce();
      expect(original).toHaveBeenCalled();
      expect(mockObj.applyCalls).toHaveBeenCalledTimes(1);
      expect(order).toEqual(['user', 'original']);
    });

    it('should batch updates for ≥2 mocks into a single browser.electron.execute call', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      executeMock.mockClear();
      executeMock.mockResolvedValue(
        emptyReads('electron.app.getName', 'electron.Tray.setImage', 'electron.Tray.__constructor'),
      );

      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockA = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      const mockB = syncedMock({ kind: 'prototype', className: 'Tray', methodName: 'setImage' });
      const mockC = syncedMock({ kind: 'constructor', className: 'Tray' });
      storeModule.default.getMocks.mockReturnValueOnce([
        ['electron.app.getName', mockA],
        ['electron.Tray.setImage', mockB],
        ['electron.Tray.__constructor', mockC],
      ]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      await overrideFn.call({} as unknown as WebdriverIO.Element, original);

      // One CDP round trip, however many mocks
      expect(executeMock).toHaveBeenCalledTimes(1);
      expect(mockA.applyCalls).toHaveBeenCalledTimes(1);
      expect(mockB.applyCalls).toHaveBeenCalledTimes(1);
      expect(mockC.applyCalls).toHaveBeenCalledTimes(1);
    });

    it('should keep undefined arguments in the native batch', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      executeMock.mockClear();
      const electron = { app: { getName: { mock: { calls: [['x', undefined], [{ b: undefined }]], results: [] } } } };
      // Run the main-process read against a fake electron. CDP returns the result as JSON.
      executeMock.mockImplementationOnce((async (
        _browser: unknown,
        _bridge: unknown,
        script: unknown,
        ...args: unknown[]
      ) =>
        JSON.parse(
          JSON.stringify(await (script as (...a: unknown[]) => unknown)(electron, ...args)),
        )) as unknown as typeof executeMock);

      const mockObj = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      vi.mocked(mockStore.getMocks).mockReturnValueOnce([
        ['electron.app.getName', mockObj as unknown as ElectronFunctionMock],
      ]);

      const oc = browser.overwriteCommand as unknown as Mock;
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;
      await overrideFn.call({} as unknown as WebdriverIO.Element, vi.fn().mockResolvedValue('ok'));

      expect(mockObj.applyCalls).toHaveBeenCalledTimes(1);
      expect(mockObj.applyCalls.mock.calls[0][0].calls).toStrictEqual([['x', undefined], [{ b: undefined }]]);
    });

    it("should keep a class constructor's thrown errors in the native batch", async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      executeMock.mockClear();
      const electron = { Tray: { mock: { calls: [[]], results: [{ type: 'throw', value: new Error('no tray') }] } } };
      // Run the main-process read against a fake electron. CDP returns the result as JSON.
      executeMock.mockImplementationOnce((async (
        _browser: unknown,
        _bridge: unknown,
        script: unknown,
        ...args: unknown[]
      ) =>
        JSON.parse(
          JSON.stringify(await (script as (...a: unknown[]) => unknown)(electron, ...args)),
        )) as unknown as typeof executeMock);

      const mockObj = syncedMock({ kind: 'constructor', className: 'Tray' });
      vi.mocked(mockStore.getMocks).mockReturnValueOnce([
        ['electron.Tray.__constructor', mockObj as unknown as ElectronFunctionMock],
      ]);

      const oc = browser.overwriteCommand as unknown as Mock;
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;
      await overrideFn.call({} as unknown as WebdriverIO.Element, vi.fn().mockResolvedValue('ok'));

      const [result] = mockObj.applyCalls.mock.calls[0][0].results;
      expect(result.type).toBe('throw');
      expect(result.value).toBeInstanceOf(Error);
      expect(result.value.message).toBe('no tray');
    });

    it("should apply the other browser-mode mocks, then throw, when one mock's calls can't be read", async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const keyA = 'electron.ipc-a';
      const keyB = 'electron.ipc-b';
      const mockA = syncedMock({ kind: 'browser', channel: 'ipc-a' });
      const mockB = syncedMock({ kind: 'browser', channel: 'ipc-b' });

      // The in-page reader for ipc-b threw and returned an __error marker in its place.
      const browserExecute = browser.execute as unknown as ReturnType<typeof vi.fn>;
      browserExecute.mockReset();
      browserExecute.mockResolvedValue({
        [keyA]: { calls: [['x']], results: [{ type: 'return', value: undefined }], invocationCallOrder: [1] },
        [keyB]: { calls: [], results: [], invocationCallOrder: [], __error: 'reader threw' },
      });

      const storeModule = (await import('../src/mockStore.js')) as any;
      storeModule.default.getMocks.mockReturnValueOnce([
        [keyA, mockA],
        [keyB, mockB],
      ]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      await expect(
        overrideFn.call({} as unknown as WebdriverIO.Element, vi.fn().mockResolvedValue('ok')),
      ).rejects.toMatchObject({
        message: 'Mock updates failed: Browser-mode read failed for mock "electron.ipc-b": reader threw',
        errors: [
          expect.objectContaining({ message: 'Browser-mode read failed for mock "electron.ipc-b": reader threw' }),
        ],
      });
      expect(mockA.applyCalls).toHaveBeenCalledWith(expect.objectContaining({ calls: [['x']] }));
      expect(mockB.applyCalls).not.toHaveBeenCalled();
    });

    it("should apply the other native mocks, then throw, when one mock's calls can't be read", async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      executeMock.mockClear();
      // The in-app read caught this mock's failure and returned an __error marker in its place.
      executeMock.mockResolvedValue({
        'electron.app.getName': { calls: [], results: [], __error: 'boom: app undefined' },
        'electron.app.getPath': { calls: [['home']], results: [{ type: 'return', value: '/home' }] },
      });

      const storeModule = (await import('../src/mockStore.js')) as any;
      const failingMock = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      const healthyMock = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getPath' });
      storeModule.default.getMocks.mockReturnValueOnce([
        ['electron.app.getName', failingMock],
        ['electron.app.getPath', healthyMock],
      ]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      await expect(
        overrideFn.call({} as unknown as WebdriverIO.Element, vi.fn().mockResolvedValue('ok')),
      ).rejects.toMatchObject({
        message: 'Mock updates failed: Native read failed for mock "electron.app.getName": boom: app undefined',
        errors: [
          expect.objectContaining({
            message: 'Native read failed for mock "electron.app.getName": boom: app undefined',
          }),
        ],
      });
      expect(healthyMock.applyCalls).toHaveBeenCalledWith(expect.objectContaining({ calls: [['home']] }));
      expect(failingMock.applyCalls).not.toHaveBeenCalled();
    });

    it('should batch updates for ≥2 browser-mode mocks into a single browser.execute call', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const storeModule = (await import('../src/mockStore.js')) as any;
      const keyA = 'electron.ipc-a';
      const keyB = 'electron.ipc-b';
      const mockA = syncedMock({ kind: 'browser', channel: 'ipc-a' });
      const mockB = syncedMock({ kind: 'browser', channel: 'ipc-b' });

      // browser.execute is the transport for browser-mode batch reads. The
      // default `(fn) => fn()` impl from beforeEach would try to invoke our
      // return-script string as a function — swap in a resolver that yields a
      // parseable {[mockStoreKey]: {calls, results, invocationCallOrder}} map.
      const browserExecute = browser.execute as unknown as ReturnType<typeof vi.fn>;
      browserExecute.mockReset();
      browserExecute.mockResolvedValue({
        [keyA]: { calls: [['x']], results: [{ type: 'return', value: undefined }], invocationCallOrder: [1] },
        [keyB]: { calls: [['y']], results: [{ type: 'return', value: undefined }], invocationCallOrder: [2] },
      });
      storeModule.default.getMocks.mockReturnValueOnce([
        [keyA, mockA],
        [keyB, mockB],
      ]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      await overrideFn.call({} as unknown as WebdriverIO.Element, original);

      expect(browserExecute).toHaveBeenCalledTimes(1);
      expect(mockA.applyCalls).toHaveBeenCalledTimes(1);
      expect(mockB.applyCalls).toHaveBeenCalledTimes(1);
      // parseCallData should have round-tripped the calls payload intact.
      expect(mockA.applyCalls.mock.calls[0][0]).toMatchObject({ calls: [['x']] });
      expect(mockB.applyCalls.mock.calls[0][0]).toMatchObject({ calls: [['y']] });
    });

    it('should split native and browser-mode mocks across exactly two round-trips', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const executeMock = vi.mocked(await import('../src/commands/executeCdp.js')).execute;
      executeMock.mockClear();
      executeMock.mockResolvedValue(emptyReads('electron.app.getName'));

      const browserExecute = browser.execute as unknown as ReturnType<typeof vi.fn>;
      browserExecute.mockReset();
      browserExecute.mockResolvedValue(emptyReads('electron.ipc-x'));

      const storeModule = (await import('../src/mockStore.js')) as any;
      const nativeMock = syncedMock({ kind: 'api', apiName: 'app', funcName: 'getName' });
      const browserMock = syncedMock({ kind: 'browser', channel: 'ipc-x' });
      storeModule.default.getMocks.mockReturnValueOnce([
        ['electron.app.getName', nativeMock],
        ['electron.ipc-x', browserMock],
      ]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      await overrideFn.call({} as unknown as WebdriverIO.Element, original);

      // Mixed registration: one CDP call for native, one renderer call for browser-mode.
      expect(executeMock).toHaveBeenCalledTimes(1);
      expect(browserExecute).toHaveBeenCalledTimes(1);
      expect(nativeMock.applyCalls).toHaveBeenCalledTimes(1);
      expect(browserMock.applyCalls).toHaveBeenCalledTimes(1);
    });

    it('should run two scheduler batches when two overrides fire concurrently', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockObj = { update: vi.fn().mockResolvedValue(undefined) };
      storeModule.default.getMocks.mockReturnValue([['id', mockObj]]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      const p1 = overrideFn.call({} as unknown as WebdriverIO.Element, original);
      const p2 = overrideFn.call({} as unknown as WebdriverIO.Element, original);
      await Promise.all([p1, p2]);

      expect(mockObj.update).toHaveBeenCalledTimes(2);
    });

    it('should recover the scheduler after a batch update rejects', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockObj = { update: vi.fn().mockResolvedValue(undefined) };
      (mockObj.update as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('boom'));
      storeModule.default.getMocks.mockReturnValue([['id', mockObj]]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;

      const original = vi.fn().mockResolvedValue('ok');
      // First batch's only update rejects once, then the retry succeeds (2 calls);
      // the second batch succeeds on the first try (1 call).
      await overrideFn.call({} as unknown as WebdriverIO.Element, original);
      await overrideFn.call({} as unknown as WebdriverIO.Element, original);

      expect(mockObj.update).toHaveBeenCalledTimes(3);
    });

    it('should not leak an unhandled rejection when a queued batch fails', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);

      // Every attempt (initial + retry) fails, so both the running batch and the
      // promoted queued batch reject. The promoted batch's internal wrapper is held
      // only by the scheduler, so its rejection must be swallowed — otherwise it
      // surfaces as an unhandled rejection that crashes the worker.
      const storeModule = (await import('../src/mockStore.js')) as any;
      const mockObj = { update: vi.fn().mockRejectedValue(new Error('boom')) };
      storeModule.default.getMocks.mockReturnValue([['id', mockObj]]);

      const oc = vi.mocked((browser as any).overwriteCommand);
      const overrideFn = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as unknown as (
        this: WebdriverIO.Element,
        original: (...args: unknown[]) => Promise<unknown>,
        ...args: unknown[]
      ) => Promise<unknown>;
      const original = vi.fn().mockResolvedValue('ok');

      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);
      try {
        // Two concurrent interactions: the second is queued then promoted; both reject.
        // Callers observe their own rejections; only the orphaned wrapper would leak.
        const p1 = overrideFn.call({} as unknown as WebdriverIO.Element, original).catch(() => undefined);
        const p2 = overrideFn.call({} as unknown as WebdriverIO.Element, original).catch(() => undefined);
        await Promise.all([p1, p2]);
        // Let the promoted wrapper settle so Node can flag any unhandled rejection.
        await new Promise((resolve) => setTimeout(resolve, 0));
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }

      expect(unhandled).toEqual([]);
    });

    it('should copy original api', async () => {
      instance = new ElectronWorkerService({}, {});

      await instance.before({}, [], browser);

      // emulate the call to copyOriginalApi
      const internalCopyOriginalApi = vi.mocked(execute).mock.calls[0][2] as any;
      const dummyElectron = {
        dialog: {
          showOpenDialog: vi.fn(),
        },
      };
      await internalCopyOriginalApi(dummyElectron);

      // check if the originalApi is copied from the electron object
      expect(globalThis.originalApi).toMatchObject(dummyElectron);
    });

    describe('when multiremote', () => {
      it('should add electron commands to the browser object', async () => {
        instance = new ElectronWorkerService({}, {});
        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {},
          },
        };

        const rootBrowser = {
          instances: ['electron'],
          getInstance: (name: string) => (name === 'electron' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // expect electron is set to root browser
        const rootServiceApi = rootBrowser.electron;
        expect(rootServiceApi.clearAllMocks).toEqual(expect.any(Function));
        expect(rootServiceApi.execute).toEqual(expect.any(Function));
        expect(rootServiceApi.mock).toEqual(expect.any(Function));
        expect(rootServiceApi.mockAll).toEqual(expect.any(Function));
        expect(rootServiceApi.resetAllMocks).toEqual(expect.any(Function));
        expect(rootServiceApi.restoreAllMocks).toEqual(expect.any(Function));

        // expect electron is set to electron browser
        const serviceApi = browser.electron;
        expect(serviceApi.clearAllMocks).toEqual(expect.any(Function));
        expect(serviceApi.execute).toEqual(expect.any(Function));
        expect(serviceApi.mock).toEqual(expect.any(Function));
        expect(serviceApi.mockAll).toEqual(expect.any(Function));
        expect(serviceApi.resetAllMocks).toEqual(expect.any(Function));
        expect(serviceApi.restoreAllMocks).toEqual(expect.any(Function));
      });

      it('should provide functional electron API on root multiremote browser', async () => {
        instance = new ElectronWorkerService({}, {});
        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {},
          },
        };

        const rootBrowser = {
          instances: ['electron'],
          getInstance: (name: string) => (name === 'electron' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // The root browser should have a functional electron API
        const rootServiceApi = rootBrowser.electron;
        expect(rootServiceApi.clearAllMocks).toEqual(expect.any(Function));
        expect(rootServiceApi.execute).toEqual(expect.any(Function));
        expect(rootServiceApi.mock).toEqual(expect.any(Function));
        expect(rootServiceApi.mockAll).toEqual(expect.any(Function));
        expect(rootServiceApi.resetAllMocks).toEqual(expect.any(Function));
        expect(rootServiceApi.restoreAllMocks).toEqual(expect.any(Function));

        // Test that the root browser's execute method doesn't throw (it should work)
        expect(() => rootServiceApi.execute(() => {})).not.toThrow();
      });

      it('should send emitEvent to every instance from the root, and name the instance it failed on', async () => {
        instance = new ElectronWorkerService({}, {});
        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {},
          },
        };
        const rootBrowser = {
          instances: ['electron'],
          getInstance: (name: string) => (name === 'electron' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;
        await instance.before({}, [], rootBrowser);
        const cause = new Error('emitEvent: no BrowserWindow available to receive event');
        const instanceExecute = vi.fn().mockRejectedValue(cause);
        browser.electron = { ...browser.electron, execute: instanceExecute } as unknown as typeof browser.electron;

        await expect(rootBrowser.electron.emitEvent('did-update-info', { count: 3 })).rejects.toMatchObject({
          message:
            "emitEvent('did-update-info') failed on electron: emitEvent: no BrowserWindow available to receive event",
          cause,
        });
        expect(instanceExecute).toHaveBeenCalledWith(expect.any(Function), 'did-update-info', [{ count: 3 }]);
      });

      it('should continue with non-electron capabilities', async () => {
        instance = new ElectronWorkerService({}, {});

        browser.requestedCapabilities = {
          browserName: 'chrome',
        };

        const rootBrowser = {
          instances: ['electron'],
          getInstance: (name: string) => (name === 'electron' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // expect electron is not set to electron browser
        const serviceApi = browser.electron;

        expect(serviceApi).toStrictEqual({});
      });

      it("should run each instance's mock commands on that instance, and the root's on the root", async () => {
        instance = new ElectronWorkerService({}, {});
        const requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };
        const browserA = { ...browser, requestedCapabilities, electron: {} } as unknown as WebdriverIO.Browser;
        const browserB = { ...browser, requestedCapabilities, electron: {} } as unknown as WebdriverIO.Browser;
        const rootBrowser = {
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        await browserA.electron.mock('app', 'getName');
        await browserB.electron.mock('app', 'getName');
        await browserA.electron.mockAll('dialog');
        await browserB.electron.clearAllMocks();
        await browserA.electron.resetAllMocks();
        await rootBrowser.electron.restoreAllMocks();

        const browserOf = (command: (...args: never[]) => unknown) =>
          vi.mocked(command).mock.contexts.map((context) => (context as { browser: unknown }).browser);
        expect(browserOf(commands.mock)).toHaveLength(2);
        expect(browserOf(commands.mock)[0]).toBe(browserA);
        expect(browserOf(commands.mock)[1]).toBe(browserB);
        expect(browserOf(commands.mockAll)[0]).toBe(browserA);
        expect(browserOf(commands.clearAllMocks)[0]).toBe(browserB);
        expect(browserOf(commands.resetAllMocks)[0]).toBe(browserA);
        expect(browserOf(commands.restoreAllMocks)[0]).toBe(rootBrowser);
      });

      it('should handle CDP bridge unavailability in multiremote instances', async () => {
        // Mock the CDP bridge initialization to fail for multiremote instances
        const { checkInspectFuse } = await import('../src/fuses.js');
        vi.mocked(checkInspectFuse).mockResolvedValue({ canUseCdpBridge: false });

        instance = new ElectronWorkerService({}, {});

        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {},
            'goog:chromeOptions': {
              binary: '/path/to/electron',
            },
          },
        };

        const rootBrowser = {
          instances: ['electron'],
          getInstance: (name: string) => (name === 'electron' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // The multiremote instance should have error-throwing API methods
        const serviceApi = browser.electron;
        expect(serviceApi.clearAllMocks).toEqual(expect.any(Function));
        expect(serviceApi.execute).toEqual(expect.any(Function));
        expect(serviceApi.mock).toEqual(expect.any(Function));
        expect(serviceApi.mockAll).toEqual(expect.any(Function));
        expect(serviceApi.resetAllMocks).toEqual(expect.any(Function));
        expect(serviceApi.restoreAllMocks).toEqual(expect.any(Function));

        // Test that methods throw appropriate errors
        expect(() => serviceApi.execute(() => {})).toThrow('CDP bridge is not available, API is disabled');
        expect(() => serviceApi.clearAllMocks()).toThrow('CDP bridge is not available, API is disabled');
        expect(() => serviceApi.mock('app', 'getName')).toThrow('CDP bridge is not available, API is disabled');
        expect(() => serviceApi.mockAll('app')).toThrow('CDP bridge is not available, API is disabled');
        expect(() => serviceApi.resetAllMocks()).toThrow('CDP bridge is not available, API is disabled');
        expect(() => serviceApi.restoreAllMocks()).toThrow('CDP bridge is not available, API is disabled');
        expect(rootBrowser.overwriteCommand).not.toHaveBeenCalled();
      });

      it("should install element command overrides and sync only the element's owning instance in native multiremote", async () => {
        const { checkInspectFuse } = await import('../src/fuses.js');
        vi.mocked(checkInspectFuse).mockResolvedValue({ canUseCdpBridge: true });

        instance = new ElectronWorkerService({}, {});
        const requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };
        const browserA = {
          ...browser,
          overwriteCommand: vi.fn(),
          requestedCapabilities,
          electron: {},
        } as unknown as WebdriverIO.Browser;
        const browserB = {
          ...browser,
          overwriteCommand: vi.fn(),
          requestedCapabilities,
          electron: {},
        } as unknown as WebdriverIO.Browser;
        const rootBrowser = {
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        const oc = vi.mocked(rootBrowser.overwriteCommand);
        const overridden = oc.mock.calls.map((c: unknown[]) => ({ name: c[0], options: c[2] }));
        expect(overridden).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ name: 'click', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'doubleClick', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'setValue', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'clearValue', options: { attachToElement: true } }),
          ]),
        );
        expect(browserA.overwriteCommand).not.toHaveBeenCalled();
        expect(browserB.overwriteCommand).not.toHaveBeenCalled();

        const mockA = { update: vi.fn().mockResolvedValue(undefined) } as unknown as ElectronFunctionMock;
        const mockB = { update: vi.fn().mockResolvedValue(undefined) } as unknown as ElectronFunctionMock;
        vi.mocked(mockStore.getMocks).mockImplementation((owner) => {
          if (owner === browserA) {
            return [['electron.dialog.showOpenDialog', mockA]];
          }
          if (owner === browserB) {
            return [['electron.dialog.showOpenDialog', mockB]];
          }
          return [];
        });

        const clickOverride = oc.mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as (
          this: WebdriverIO.Element,
          original: (...args: unknown[]) => Promise<unknown>,
          ...args: unknown[]
        ) => Promise<unknown>;
        const origClick = vi.fn().mockResolvedValue('clicked');

        // Direct element owned by browserA (WebdriverIO elements link via .parent, not .browser)
        await clickOverride.call({ parent: browserA } as unknown as WebdriverIO.Element, origClick);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).not.toHaveBeenCalled();

        // Nested element owned by browserB: browserB.$('#form').$('#btn')
        await clickOverride.call({ parent: { parent: browserB } } as unknown as WebdriverIO.Element, origClick);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).toHaveBeenCalledTimes(1);

        // Element under a browsing context whose .browser is browserA
        await clickOverride.call({ parent: { browser: browserA } } as unknown as WebdriverIO.Element, origClick);
        expect(mockA.update).toHaveBeenCalledTimes(2);
        expect(mockB.update).toHaveBeenCalledTimes(1);

        // Simulated root multiremote click fans out to each instance's element
        await Promise.all([
          clickOverride.call({ parent: browserA } as unknown as WebdriverIO.Element, origClick),
          clickOverride.call({ parent: browserB } as unknown as WebdriverIO.Element, origClick),
        ]);
        expect(mockA.update).toHaveBeenCalledTimes(3);
        expect(mockB.update).toHaveBeenCalledTimes(2);
      });

      it("should preserve and chain each instance's existing element overrides in native multiremote", async () => {
        const { checkInspectFuse } = await import('../src/fuses.js');
        vi.mocked(checkInspectFuse).mockResolvedValue({ canUseCdpBridge: true });

        const order: string[] = [];
        const userClickA = vi.fn(async function (
          this: unknown,
          origCommand: (...args: unknown[]) => Promise<unknown>,
          ...args: unknown[]
        ) {
          order.push('userA:before');
          const result = await origCommand(...args);
          order.push('userA:after');
          return result;
        });

        instance = new ElectronWorkerService({}, {});
        const requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };
        const browserA = {
          ...browser,
          overwriteCommand: vi.fn(),
          requestedCapabilities,
          electron: {},
          __propertiesObject__: { __elementOverrides__: { value: { click: userClickA } } },
        } as unknown as WebdriverIO.Browser;
        const browserB = {
          ...browser,
          overwriteCommand: vi.fn(),
          requestedCapabilities,
          electron: {},
          __propertiesObject__: { __elementOverrides__: { value: {} } },
        } as unknown as WebdriverIO.Browser;
        const rootBrowser = {
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn((name: string, fn: unknown) => {
            // Mirror WDIO's multiremote overwriteCommand propagating into each instance's map
            for (const inst of [browserA, browserB]) {
              const map = (
                inst as unknown as {
                  __propertiesObject__: { __elementOverrides__: { value: Record<string, unknown> } };
                }
              ).__propertiesObject__.__elementOverrides__.value;
              map[name] = fn;
            }
          }),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        const mockA = {
          update: vi.fn(async () => {
            order.push('syncA');
          }),
        } as unknown as ElectronFunctionMock;
        const mockB = {
          update: vi.fn(async () => {
            order.push('syncB');
          }),
        } as unknown as ElectronFunctionMock;
        vi.mocked(mockStore.getMocks).mockImplementation((owner) => {
          if (owner === browserA) {
            return [['electron.dialog.showOpenDialog', mockA]];
          }
          if (owner === browserB) {
            return [['electron.dialog.showOpenDialog', mockB]];
          }
          return [];
        });

        const clickOverride = vi
          .mocked(rootBrowser.overwriteCommand)
          .mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as (
          this: WebdriverIO.Element,
          original: (...args: unknown[]) => Promise<unknown>,
          ...args: unknown[]
        ) => Promise<unknown>;
        const origClick = vi.fn(async (...args: unknown[]) => {
          order.push(`original:${String(args[0])}`);
          return 'clicked';
        });

        const resA = await clickOverride.call(
          { parent: { parent: browserA } } as unknown as WebdriverIO.Element,
          origClick,
          'optA',
        );
        expect(resA).toBe('clicked');
        expect(userClickA).toHaveBeenCalledTimes(1);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).not.toHaveBeenCalled();
        expect(order).toEqual(['userA:before', 'original:optA', 'syncA', 'userA:after']);

        order.length = 0;
        const resB = await clickOverride.call(
          { parent: browserB } as unknown as WebdriverIO.Element,
          origClick,
          'optB',
        );
        expect(resB).toBe('clicked');
        expect(userClickA).toHaveBeenCalledTimes(1);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).toHaveBeenCalledTimes(1);
        expect(order).toEqual(['original:optB', 'syncB']);
      });

      it("should call the root's mock() and mockAll() without CDP, so they can throw the root error", async () => {
        const { checkInspectFuse } = await import('../src/fuses.js');
        vi.mocked(checkInspectFuse).mockResolvedValue({ canUseCdpBridge: false });
        instance = new ElectronWorkerService({}, {});
        const rootBrowser = {
          instances: ['electron'],
          getInstance: () => browser,
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);
        await rootBrowser.electron.mock('app', 'getName');
        await rootBrowser.electron.mockAll('app');

        expect(vi.mocked(mock).mock.contexts).toEqual([{ browser: rootBrowser }]);
        expect(vi.mocked(mockAll).mock.contexts).toEqual([{ browser: rootBrowser }]);
      });
    });
  });

  describe('beforeTest()', () => {
    beforeEach(() => {
      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {},
      } as unknown as WebdriverIO.Browser;
    });

    function createLifecycleMock(name = 'electron.app.getName') {
      return { getMockName: () => name, mockClear: vi.fn(), mockReset: vi.fn(), mockRestore: vi.fn() };
    }

    function storeMocks(mocks: Map<unknown, ReturnType<typeof createLifecycleMock>>) {
      vi.mocked(mockStore.getMocks).mockImplementation((owner) => {
        const mock = mocks.get(owner);
        return mock ? [[mock.getMockName(), mock as unknown as ElectronFunctionMock]] : [];
      });
    }

    it.each([
      [`clearMocks`, 'mockClear'],
      [`resetMocks`, 'mockReset'],
      [`restoreMocks`, 'mockRestore'],
    ] as const)('should run %s on every mock before each test', async (option, op) => {
      instance = new ElectronWorkerService({ [option]: true }, {});
      await instance.before({}, [], browser);
      const mock = createLifecycleMock();
      storeMocks(new Map([[browser, mock]]));

      await instance.beforeTest();

      expect(mock[op]).toHaveBeenCalledOnce();
      expect(mockStore.getMocks).toHaveBeenCalledWith(browser);
    });

    it('should read the options set in the capabilities', async () => {
      instance = new ElectronWorkerService({}, { 'wdio:electronServiceOptions': { restoreMocks: true } });
      await instance.before({}, [], browser);
      const mock = createLifecycleMock();
      storeMocks(new Map([[browser, mock]]));

      await instance.beforeTest();

      expect(mock.mockRestore).toHaveBeenCalledOnce();
      expect(mock.mockClear).not.toHaveBeenCalled();
    });

    it('should still reset and restore when clearing fails, then report the failure', async () => {
      instance = new ElectronWorkerService({ clearMocks: true, resetMocks: true, restoreMocks: true }, {});
      await instance.before({}, [], browser);
      const mock = createLifecycleMock();
      mock.mockClear.mockRejectedValueOnce(new Error('clear failed'));
      storeMocks(new Map([[browser, mock]]));

      await expect(instance.beforeTest()).rejects.toMatchObject({
        message: 'mockClear failed: electron.app.getName: clear failed',
      });

      expect(mock.mockReset).toHaveBeenCalled();
      expect(mock.mockRestore).toHaveBeenCalled();
    });

    describe('in multiremote', () => {
      let browserA: WebdriverIO.Browser;
      let browserB: WebdriverIO.Browser;
      let rootBrowser: WebdriverIO.MultiRemoteBrowser;
      let mocks: Map<unknown, ReturnType<typeof createLifecycleMock>>;

      function setUp(
        serviceOptions: Record<string, boolean>,
        instanceOptions: Record<'browserA' | 'browserB', Record<string, boolean>>,
      ) {
        browserA = {
          requestedCapabilities: { alwaysMatch: { 'wdio:electronServiceOptions': instanceOptions.browserA } },
        } as unknown as WebdriverIO.Browser;
        browserB = {
          requestedCapabilities: { 'wdio:electronServiceOptions': instanceOptions.browserB },
        } as unknown as WebdriverIO.Browser;
        rootBrowser = {
          isMultiremote: true,
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
        } as unknown as WebdriverIO.MultiRemoteBrowser;
        mocks = new Map<unknown, ReturnType<typeof createLifecycleMock>>([
          [browserA, createLifecycleMock()],
          [browserB, createLifecycleMock()],
        ]);
        storeMocks(mocks);
        instance = new ElectronWorkerService(serviceOptions, {
          browserA: { capabilities: {} },
          browserB: { capabilities: {} },
        } as unknown as WebdriverIO.Capabilities);
        instance.browser = rootBrowser;
      }

      const mockOf = (owner: unknown) => mocks.get(owner) as ReturnType<typeof createLifecycleMock>;

      it("should apply each instance's own mock options to its own mocks", async () => {
        setUp({}, { browserA: { restoreMocks: true }, browserB: { clearMocks: true } });

        await instance?.beforeTest();

        expect(mockOf(browserA).mockRestore).toHaveBeenCalledOnce();
        expect(mockOf(browserA).mockClear).not.toHaveBeenCalled();
        expect(mockOf(browserB).mockClear).toHaveBeenCalledOnce();
        expect(mockOf(browserB).mockRestore).not.toHaveBeenCalled();
      });

      it("should apply the service options to every instance that doesn't override them", async () => {
        setUp({ resetMocks: true }, { browserA: { resetMocks: false }, browserB: {} });

        await instance?.beforeTest();

        expect(mockOf(browserA).mockReset).not.toHaveBeenCalled();
        expect(mockOf(browserB).mockReset).toHaveBeenCalledOnce();
      });

      it('should finish the other instances before naming the one that failed', async () => {
        setUp({ restoreMocks: true }, { browserA: {}, browserB: {} });
        mockOf(browserB).mockRestore.mockRejectedValueOnce(new Error('session gone'));

        await expect(instance?.beforeTest()).rejects.toMatchObject({
          message: 'restoreAllMocks failed on browserB: mockRestore failed: electron.app.getName: session gone',
        });

        expect(mockOf(browserA).mockRestore).toHaveBeenCalledOnce();
      });
    });
  });

  describe('beforeCommand()', () => {
    beforeEach(() => {
      vi.mocked(ensureActiveWindowFocus).mockClear();

      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {},
      } as unknown as WebdriverIO.Browser;
    });

    it('should call `ensureActiveWindowFocus` for all commands', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);
      await instance.beforeCommand('dummyCommand', []);

      expect(ensureActiveWindowFocus).toHaveBeenCalledWith(browser, 'dummyCommand');
    });

    it('should not call `ensureActiveWindowFocus` for excluded commands', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);
      await instance.beforeCommand('getWindowHandles', []);

      expect(ensureActiveWindowFocus).toHaveBeenCalledTimes(0);
    });

    it('should not call `ensureActiveWindowFocus` for internal commands', async () => {
      instance = new ElectronWorkerService({}, {});
      await instance.before({}, [], browser);
      await instance.beforeCommand('dummyCommand', [{ internal: true }]);

      expect(ensureActiveWindowFocus).toHaveBeenCalledTimes(0);
    });
  });

  describe('after()', () => {
    it('should call clearPuppeteerSessions', async () => {
      instance = new ElectronWorkerService({}, {});
      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {},
      } as unknown as WebdriverIO.Browser;

      await instance.before({}, [], browser);
      instance.after();

      expect(clearPuppeteerSessions).toHaveBeenCalled();
    });

    it('should stop log capture if it was initialized', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockStopCapture = vi.fn();
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: vi.fn().mockResolvedValue(undefined),
          captureRendererLogs: vi.fn().mockResolvedValue(undefined),
          stopCapture: mockStopCapture,
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureMainProcessLogs: true,
        },
        {},
      );

      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {},
      } as unknown as WebdriverIO.Browser;

      await instance.before({}, [], browser);
      instance.after();

      expect(mockStopCapture).toHaveBeenCalled();
      expect(clearPuppeteerSessions).toHaveBeenCalled();
    });
  });

  describe('Log Capture', () => {
    beforeEach(async () => {
      vi.clearAllMocks();

      // Mock getPuppeteer to return a Puppeteer browser object
      const { getPuppeteer } = await import('../src/window.js');
      vi.mocked(getPuppeteer).mockResolvedValue({} as any);

      browser = {
        sessionId: 'dummyId',
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => fn()),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn().mockResolvedValue({}),
        overwriteCommand: vi.fn(),
        electron: {},
      } as unknown as WebdriverIO.Browser;
    });

    it('should initialize log capture when main process logging is enabled', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: mockCaptureMainProcessLogs,
          captureRendererLogs: vi.fn().mockResolvedValue(undefined),
          stopCapture: vi.fn(),
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureMainProcessLogs: true,
          mainProcessLogLevel: 'debug',
        },
        {},
      );

      await instance.before({}, [], browser);

      expect(LogCaptureManager).toHaveBeenCalled();
      expect(mockCaptureMainProcessLogs).toHaveBeenCalledWith(
        expect.anything(), // cdpBridge
        expect.objectContaining({
          captureMainProcessLogs: true,
          captureRendererLogs: false,
          mainProcessLogLevel: 'debug',
          rendererLogLevel: 'info',
        }),
        undefined, // instanceId
      );
    });

    it('should initialize log capture when renderer process logging is enabled', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockCaptureRendererLogs = vi.fn().mockResolvedValue(undefined);
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: vi.fn().mockResolvedValue(undefined),
          captureRendererLogs: mockCaptureRendererLogs,
          stopCapture: vi.fn(),
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureRendererLogs: true,
          rendererLogLevel: 'warn',
        },
        {},
      );

      await instance.before({}, [], browser);

      expect(LogCaptureManager).toHaveBeenCalled();
      expect(mockCaptureRendererLogs).toHaveBeenCalledWith(
        expect.any(Object), // puppeteerBrowser
        expect.objectContaining({
          captureMainProcessLogs: false,
          captureRendererLogs: true,
          mainProcessLogLevel: 'info',
          rendererLogLevel: 'warn',
        }),
        undefined, // instanceId
      );
    });

    it('should initialize log capture for both main and renderer processes', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
      const mockCaptureRendererLogs = vi.fn().mockResolvedValue(undefined);
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: mockCaptureMainProcessLogs,
          captureRendererLogs: mockCaptureRendererLogs,
          stopCapture: vi.fn(),
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureMainProcessLogs: true,
          captureRendererLogs: true,
          mainProcessLogLevel: 'info',
          rendererLogLevel: 'debug',
        },
        {},
      );

      await instance.before({}, [], browser);

      expect(LogCaptureManager).toHaveBeenCalled();
      expect(mockCaptureMainProcessLogs).toHaveBeenCalled();
      expect(mockCaptureRendererLogs).toHaveBeenCalled();
    });

    it('should not initialize log capture when logging is disabled', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');

      instance = new ElectronWorkerService({}, {});

      await instance.before({}, [], browser);

      expect(LogCaptureManager).not.toHaveBeenCalled();
    });

    it('should allow renderer logs to work even when CDP bridge is unavailable', async () => {
      const { checkInspectFuse } = await import('../src/fuses.js');
      vi.mocked(checkInspectFuse).mockResolvedValueOnce({ canUseCdpBridge: false });

      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
      const mockCaptureRendererLogs = vi.fn().mockResolvedValue(undefined);
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: mockCaptureMainProcessLogs,
          captureRendererLogs: mockCaptureRendererLogs,
          stopCapture: vi.fn(),
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureMainProcessLogs: true, // This won't work without CDP bridge
          captureRendererLogs: true, // This should still work
        },
        {},
      );

      const capabilities = {
        'goog:chromeOptions': {
          binary: '/path/to/electron',
        },
      };

      await instance.before(capabilities, [], browser);

      // LogCaptureManager should still be created
      expect(LogCaptureManager).toHaveBeenCalled();

      // Main process logs should not be captured (CDP bridge unavailable)
      expect(mockCaptureMainProcessLogs).not.toHaveBeenCalled();

      // Renderer logs should still be captured (works independently)
      expect(mockCaptureRendererLogs).toHaveBeenCalled();
    });

    it('should pass logDir option to log capture', async () => {
      const { LogCaptureManager } = await import('../src/logCapture.js');
      const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        return {
          captureMainProcessLogs: mockCaptureMainProcessLogs,
          captureRendererLogs: vi.fn().mockResolvedValue(undefined),
          stopCapture: vi.fn(),
        } as any;
      });

      instance = new ElectronWorkerService(
        {
          captureMainProcessLogs: true,
          logDir: './custom-logs',
        },
        {},
      );

      await instance.before({}, [], browser);

      expect(mockCaptureMainProcessLogs).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          logDir: './custom-logs',
        }),
        undefined,
      );
    });

    describe('multiremote', () => {
      it('should initialize log capture for multiremote instances', async () => {
        const { LogCaptureManager } = await import('../src/logCapture.js');
        const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
        const mockCaptureRendererLogs = vi.fn().mockResolvedValue(undefined);
        vi.mocked(LogCaptureManager).mockImplementation(function () {
          return {
            captureMainProcessLogs: mockCaptureMainProcessLogs,
            captureRendererLogs: mockCaptureRendererLogs,
            stopCapture: vi.fn(),
          } as any;
        });

        instance = new ElectronWorkerService({}, {});

        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {
              captureMainProcessLogs: true,
              captureRendererLogs: true,
            },
          },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // Should be called with instance ID
        expect(mockCaptureMainProcessLogs).toHaveBeenCalledWith(
          expect.anything(),
          expect.objectContaining({
            captureMainProcessLogs: true,
            captureRendererLogs: true,
          }),
          'app1', // instanceId
        );

        expect(mockCaptureRendererLogs).toHaveBeenCalledWith(
          expect.any(Object),
          expect.objectContaining({
            captureMainProcessLogs: true,
            captureRendererLogs: true,
          }),
          'app1', // instanceId
        );
      });

      it('should allow multiremote renderer logs without CDP bridge', async () => {
        const { checkInspectFuse } = await import('../src/fuses.js');
        vi.mocked(checkInspectFuse).mockResolvedValue({ canUseCdpBridge: false });

        const { LogCaptureManager } = await import('../src/logCapture.js');
        const mockCaptureMainProcessLogs = vi.fn().mockResolvedValue(undefined);
        const mockCaptureRendererLogs = vi.fn().mockResolvedValue(undefined);
        vi.mocked(LogCaptureManager).mockImplementation(function () {
          return {
            captureMainProcessLogs: mockCaptureMainProcessLogs,
            captureRendererLogs: mockCaptureRendererLogs,
            stopCapture: vi.fn(),
          } as any;
        });

        instance = new ElectronWorkerService({}, {});

        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {
              captureMainProcessLogs: true,
              captureRendererLogs: true,
            },
            'goog:chromeOptions': {
              binary: '/path/to/electron',
            },
          },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // Main process logs should not be captured (CDP bridge unavailable)
        expect(mockCaptureMainProcessLogs).not.toHaveBeenCalled();

        // Renderer logs should still be captured
        expect(mockCaptureRendererLogs).toHaveBeenCalledWith(
          expect.any(Object),
          expect.objectContaining({
            captureMainProcessLogs: true,
            captureRendererLogs: true,
          }),
          'app1',
        );
      });

      it('should not initialize log capture for multiremote instances without logging options', async () => {
        const { LogCaptureManager } = await import('../src/logCapture.js');

        instance = new ElectronWorkerService({}, {});

        browser.requestedCapabilities = {
          alwaysMatch: {
            browserName: 'electron',
            'wdio:electronServiceOptions': {},
          },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browser : undefined),
          execute: vi.fn().mockResolvedValue(true),
          isMultiremote: true,
          overwriteCommand: vi.fn(),
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // LogCaptureManager should not be called
        expect(LogCaptureManager).not.toHaveBeenCalled();
      });
    });
  });

  describe('browser mode', () => {
    let browserModeBrowser: WebdriverIO.Browser;

    beforeEach(() => {
      browserModeBrowser = {
        url: vi.fn().mockResolvedValue(undefined),
        execute: vi.fn().mockResolvedValue(undefined),
        // Mirror webdriverio's overwriteCommand: wire the override onto the named command so
        // a later browser.url(...) runs through it (with `this` bound to the browser). Commands
        // the mock doesn't define (click/doubleClick/…) are recorded but not wired.
        overwriteCommand: vi.fn((name: string, fn: (...a: unknown[]) => unknown) => {
          const b = browserModeBrowser as unknown as Record<string, unknown>;
          const original = b[name];
          if (typeof original === 'function') {
            b[name] = (...args: unknown[]) =>
              (fn as (...a: unknown[]) => unknown).call(
                browserModeBrowser,
                (original as (...a: unknown[]) => unknown).bind(browserModeBrowser),
                ...args,
              );
          }
        }),
        electron: {},
      } as unknown as WebdriverIO.Browser;
    });

    describe('patchBrowserUrl()', () => {
      it('should re-throw when the IPC injection script fails after navigation', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        await instance.before({}, [], browserModeBrowser);

        (browserModeBrowser.execute as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
          new Error('Script injection blocked'),
        );

        await expect(browserModeBrowser.url('http://localhost:5173/settings')).rejects.toThrow(
          'Script injection blocked',
        );
      });

      it('should resolve normally when the injection script succeeds after navigation', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        await instance.before({}, [], browserModeBrowser);

        await expect(browserModeBrowser.url('http://localhost:5173/settings')).resolves.toBeUndefined();
      });

      it('should install element command overrides in browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        await instance.before({}, [], browserModeBrowser);

        const oc = vi.mocked((browserModeBrowser as any).overwriteCommand);
        const overridden = oc.mock.calls.map((c: unknown[]) => ({ name: c[0], options: c[2] }));
        expect(overridden).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ name: 'click', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'doubleClick', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'setValue', options: { attachToElement: true } }),
            expect.objectContaining({ name: 'clearValue', options: { attachToElement: true } }),
          ]),
        );
      });

      it('should route emitEvent through browser.execute in browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        await instance.before({}, [], browserModeBrowser);

        const executeMock = vi.mocked(browserModeBrowser.execute as ReturnType<typeof vi.fn>);
        executeMock.mockClear();

        const serviceApi = browserModeBrowser.electron as BrowserExtension['electron'];
        await serviceApi.emitEvent('did-update-info', { count: 7 });

        expect(executeMock).toHaveBeenCalled();
        const call = executeMock.mock.calls[0];
        expect(typeof call[0]).toBe('function');
        expect(call[1]).toBe('did-update-info');
        expect(call[2]).toEqual([{ count: 7 }]);
      });

      it('should not run the injection script when url() is called without a href', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        await instance.before({}, [], browserModeBrowser);

        const executeCallsBefore = (browserModeBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length;
        await browserModeBrowser.url();
        const executeCallsAfter = (browserModeBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length;

        expect(executeCallsAfter).toBe(executeCallsBefore);
      });
    });

    describe('multiremote missing devServerUrl', () => {
      it('should throw SevereServiceError when an Electron instance has no devServerUrl', async () => {
        instance = new ElectronWorkerService({ mode: 'browser' }, {});

        browserModeBrowser.requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browserModeBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        const { SevereServiceError } = await import('webdriverio');
        await expect(instance.before({}, [], rootBrowser)).rejects.toBeInstanceOf(SevereServiceError);
      });
    });

    describe('mixed multiremote (non-Electron instances skipped)', () => {
      it('should not inject the IPC script into non-Electron multiremote instances', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        const electronBrowser = {
          url: vi.fn().mockResolvedValue(undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          requestedCapabilities: {
            alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
          },
          electron: {},
        } as unknown as WebdriverIO.Browser;

        const firefoxBrowser = {
          url: vi.fn().mockResolvedValue(undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          requestedCapabilities: {
            alwaysMatch: { browserName: 'firefox' },
          },
          electron: {},
        } as unknown as WebdriverIO.Browser;

        const rootBrowser = {
          instances: ['app1', 'ff1'],
          getInstance: (name: string) => (name === 'app1' ? electronBrowser : firefoxBrowser),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // Electron instance gets the injection script
        expect((electronBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
        // Firefox instance gets no execute calls at all
        expect((firefoxBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
        expect((firefoxBrowser.url as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
      });

      it('should re-inject only into the Electron session a navigation fires on (flag-guarded)', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        const electronBrowser = {
          url: vi.fn().mockResolvedValue(undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          requestedCapabilities: {
            alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
          },
          electron: {},
        } as unknown as WebdriverIO.Browser;

        const firefoxBrowser = {
          url: vi.fn().mockResolvedValue(undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          requestedCapabilities: { alwaysMatch: { browserName: 'firefox' } },
          electron: {},
        } as unknown as WebdriverIO.Browser;

        const rootOverwriteCommand = vi.fn();
        const rootBrowser = {
          instances: ['app1', 'ff1'],
          getInstance: (name: string) => (name === 'app1' ? electronBrowser : firefoxBrowser),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: rootOverwriteCommand,
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // The url override is registered once on the root; webdriverio propagates it to every
        // instance, where it fires with `this` bound to that instance. Re-injection is gated on
        // __wdioElectronBrowserMode__, set during before() on Electron instances only.
        const urlOverride = rootOverwriteCommand.mock.calls.find((c) => c[0] === 'url')?.[1] as (
          this: WebdriverIO.Browser,
          originalUrl: (href?: string) => Promise<unknown>,
          href?: string,
        ) => Promise<unknown>;
        expect(urlOverride).toBeTypeOf('function');

        // Fires on the Electron instance (flag set) → re-injects.
        const electronExecuteBefore = (electronBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length;
        await urlOverride.call(
          electronBrowser,
          electronBrowser.url as unknown as (href?: string) => Promise<unknown>,
          'http://localhost:5173/new-page',
        );
        expect((electronBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length).toBe(electronExecuteBefore + 1);

        // Fires on the non-Electron instance (no flag) → no re-injection.
        const firefoxExecuteBefore = (firefoxBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length;
        await urlOverride.call(
          firefoxBrowser,
          firefoxBrowser.url as unknown as (href?: string) => Promise<unknown>,
          'http://localhost:5173/new-page',
        );
        expect((firefoxBrowser.execute as ReturnType<typeof vi.fn>).mock.calls.length).toBe(firefoxExecuteBefore);
      });

      it('should install command overrides only on the root browser, not on individual Electron instances', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        const electronBrowser = {
          url: vi.fn().mockResolvedValue(undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          requestedCapabilities: {
            alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
          },
          electron: {},
        } as unknown as WebdriverIO.Browser;

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? electronBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        // Root browser gets overwriteCommand calls (for click, doubleClick, setValue, clearValue)
        expect((rootBrowser.overwriteCommand as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(0);
        // Per-instance browser gets no direct overwriteCommand call: WDIO's multiremote
        // overwriteCommand wrapper propagates to all instances' __elementOverrides__ internally,
        // so a separate call on each instance would double-wrap element commands.
        expect((electronBrowser.overwriteCommand as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
      });

      it("should sync only the element's owning instance via element.parent in browser mode multiremote", async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        const makeBrowserInstance = () =>
          ({
            url: vi.fn().mockResolvedValue(undefined),
            execute: vi.fn().mockResolvedValue(undefined),
            overwriteCommand: vi.fn(),
            requestedCapabilities: {
              alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
            },
            electron: {},
          }) as unknown as WebdriverIO.Browser;

        const browserA = makeBrowserInstance();
        const browserB = makeBrowserInstance();
        const rootBrowser = {
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        const mockA = { update: vi.fn().mockResolvedValue(undefined) } as unknown as ElectronFunctionMock;
        const mockB = { update: vi.fn().mockResolvedValue(undefined) } as unknown as ElectronFunctionMock;
        vi.mocked(mockStore.getMocks).mockImplementation((owner) => {
          if (owner === browserA) {
            return [['electron.get-info', mockA]];
          }
          if (owner === browserB) {
            return [['electron.get-info', mockB]];
          }
          return [];
        });

        const clickOverride = vi
          .mocked(rootBrowser.overwriteCommand)
          .mock.calls.find((c: unknown[]) => c[0] === 'click')?.[1] as (
          this: WebdriverIO.Element,
          original: (...args: unknown[]) => Promise<unknown>,
          ...args: unknown[]
        ) => Promise<unknown>;
        const origClick = vi.fn().mockResolvedValue(undefined);

        await clickOverride.call({ parent: browserA } as unknown as WebdriverIO.Element, origClick);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).not.toHaveBeenCalled();

        await clickOverride.call({ parent: { parent: browserB } } as unknown as WebdriverIO.Element, origClick);
        expect(mockA.update).toHaveBeenCalledTimes(1);
        expect(mockB.update).toHaveBeenCalledTimes(1);
      });
    });

    describe('root multiremote browser.electron.mock()', () => {
      it('should throw when mock() is called on the root multiremote browser in browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        browserModeBrowser.requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browserModeBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        await expect((rootBrowser as unknown as WebdriverIO.Browser).electron.mock('my_channel')).rejects.toMatchObject(
          {
            message: expect.stringContaining("browser.electron.mock() can't be called on the multiremote root"),
          },
        );
      });

      it('should throw when emitEvent() is called on the root multiremote browser in browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        browserModeBrowser.requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browserModeBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        await expect(
          (rootBrowser as unknown as WebdriverIO.Browser).electron.emitEvent('did-update-info', { count: 3 }),
        ).rejects.toThrow(
          'browser.electron.emitEvent() on the root multiremote browser is not supported in browser mode',
        );
      });

      it('should include the channel name and per-instance guidance in the error message', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        browserModeBrowser.requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browserModeBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        await expect((rootBrowser as unknown as WebdriverIO.Browser).electron.mock('read_file')).rejects.toMatchObject({
          message: expect.stringContaining("browser.getInstance('<name>').electron.mock('read_file')"),
        });
      });

      it('should allow mock() on a per-instance browser in multiremote browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});

        browserModeBrowser.requestedCapabilities = {
          alwaysMatch: { browserName: 'electron', 'wdio:electronServiceOptions': {} },
        };
        (browserModeBrowser.execute as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

        const rootBrowser = {
          instances: ['app1'],
          getInstance: (name: string) => (name === 'app1' ? browserModeBrowser : undefined),
          execute: vi.fn().mockResolvedValue(undefined),
          url: vi.fn().mockResolvedValue(undefined),
          overwriteCommand: vi.fn(),
          isMultiremote: true,
          electron: {},
        } as unknown as WebdriverIO.MultiRemoteBrowser;

        await instance.before({}, [], rootBrowser);

        const perInstanceBrowser = rootBrowser.getInstance('app1') as WebdriverIO.Browser;
        await expect(perInstanceBrowser.electron.mock('read_file')).resolves.toBeDefined();
      });
    });
  });

  describe('multiremote instance options', () => {
    type FakeLogCaptureManager = Record<'captureMainProcessLogs' | 'captureRendererLogs' | 'stopCapture', Mock>;

    const createInstance = (options: ElectronServiceOptions, args: string[] = [], binary?: string) =>
      ({
        sessionId: 'dummyId',
        url: vi.fn().mockResolvedValue(undefined),
        execute: vi.fn().mockResolvedValue(undefined),
        overwriteCommand: vi.fn(),
        requestedCapabilities: {
          browserName: 'chrome',
          'goog:chromeOptions': { args, binary },
          'wdio:electronServiceOptions': options,
        },
      }) as unknown as WebdriverIO.Browser;

    const createRoot = (instances: Record<string, WebdriverIO.Browser>) =>
      ({
        instances: Object.keys(instances),
        getInstance: (name: string) => instances[name],
        execute: vi.fn().mockResolvedValue(undefined),
        url: vi.fn().mockResolvedValue(undefined),
        overwriteCommand: vi.fn(),
        isMultiremote: true,
      }) as unknown as WebdriverIO.MultiRemoteBrowser;

    const trackLogCaptureManagers = async () => {
      const managers: FakeLogCaptureManager[] = [];
      const { LogCaptureManager } = await import('../src/logCapture.js');
      vi.mocked(LogCaptureManager).mockImplementation(function () {
        const manager = {
          captureMainProcessLogs: vi.fn().mockResolvedValue(undefined),
          captureRendererLogs: vi.fn().mockResolvedValue(undefined),
          stopCapture: vi.fn(),
        };
        managers.push(manager);
        return manager as unknown as InstanceType<typeof LogCaptureManager>;
      });
      return managers;
    };

    const spawnedUserData = () =>
      mockSpawn.mock.calls.map(([, args]) => new URL((args as string[])[1]).searchParams.get('userData'));

    beforeEach(async () => {
      const { getPuppeteer } = await import('../src/window.js');
      vi.mocked(getPuppeteer).mockResolvedValue({} as Awaited<ReturnType<typeof getPuppeteer>>);
    });

    describe('mode', () => {
      it('should run browser mode when the instances set it', async () => {
        instance = new ElectronWorkerService({}, {});
        const browserA = createInstance({ mode: 'browser', devServerUrl: 'http://localhost:5173' });
        const browserB = createInstance({ mode: 'browser', devServerUrl: 'http://localhost:5174' });

        await instance.before({}, [], createRoot({ browserA, browserB }));

        const { ElectronCdpBridge } = await import('../src/bridge.js');
        const injectionScript = createIpcInterceptor('electron').buildBrowserIpcInjectionScript();
        expect(ElectronCdpBridge).not.toHaveBeenCalled();
        expect(browserA.url).toHaveBeenCalledWith('http://localhost:5173');
        expect(browserB.url).toHaveBeenCalledWith('http://localhost:5174');
        expect(browserA.execute).toHaveBeenCalledWith(injectionScript);
        expect(browserB.execute).toHaveBeenCalledWith(injectionScript);
        await expect(browserA.electron.execute(() => undefined)).rejects.toMatchObject({
          message:
            'browser.electron.execute() is not supported in browser mode. ' +
            'Use browser.execute() for renderer code or browser.electron.mock() to intercept IPC.',
        });
      });

      it('should run native mode when the instances set it over a service-level browser mode', async () => {
        instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
        const browserA = createInstance({ mode: 'native' });

        await instance.before({}, [], createRoot({ browserA }));

        const { ElectronCdpBridge } = await import('../src/bridge.js');
        expect(ElectronCdpBridge).toHaveBeenCalled();
        expect(browserA.url).not.toHaveBeenCalled();
        expect(browserA.electron.execute).toEqual(expect.any(Function));
      });

      it('should skip window focus management when the instances set browser mode', async () => {
        instance = new ElectronWorkerService({}, {});
        const browserA = createInstance({ mode: 'browser', devServerUrl: 'http://localhost:5173' });
        await instance.before({}, [], createRoot({ browserA }));

        await instance.beforeCommand('click', []);

        expect(ensureActiveWindowFocus).not.toHaveBeenCalled();
      });
    });

    describe('log capture', () => {
      it("should merge each instance's log options over the service-level ones", async () => {
        const managers = await trackLogCaptureManagers();
        instance = new ElectronWorkerService({ captureMainProcessLogs: true, rendererLogLevel: 'warn' }, {});
        const browserA = createInstance({ captureRendererLogs: true });
        const browserB = createInstance({ mainProcessLogLevel: 'debug' });

        await instance.before({}, [], createRoot({ browserA, browserB }));

        expect(managers).toHaveLength(2);
        const [managerA, managerB] = managers;
        const optionsA = {
          captureMainProcessLogs: true,
          captureRendererLogs: true,
          mainProcessLogLevel: 'info',
          rendererLogLevel: 'warn',
        };
        expect(managerA.captureMainProcessLogs).toHaveBeenCalledWith(expect.anything(), optionsA, 'browserA');
        expect(managerA.captureRendererLogs).toHaveBeenCalledWith(expect.anything(), optionsA, 'browserA');
        expect(managerB.captureMainProcessLogs).toHaveBeenCalledWith(
          expect.anything(),
          {
            captureMainProcessLogs: true,
            captureRendererLogs: false,
            mainProcessLogLevel: 'debug',
            rendererLogLevel: 'warn',
          },
          'browserB',
        );
        expect(managerB.captureRendererLogs).not.toHaveBeenCalled();
      });

      it('should not start log capture on the multiremote root', async () => {
        const managers = await trackLogCaptureManagers();
        instance = new ElectronWorkerService({ captureMainProcessLogs: true, captureRendererLogs: true }, {});
        const root = createRoot({ browserA: createInstance({}) });

        await instance.before({}, [], root);

        const { getPuppeteer } = await import('../src/window.js');
        expect(getPuppeteer).not.toHaveBeenCalledWith(root);
        expect(managers).toHaveLength(1);
        expect(managers[0].captureMainProcessLogs).toHaveBeenCalledWith(
          expect.anything(),
          expect.anything(),
          'browserA',
        );
      });

      it("should stop every instance's log capture", async () => {
        const managers = await trackLogCaptureManagers();
        instance = new ElectronWorkerService({ captureMainProcessLogs: true }, {});
        await instance.before({}, [], createRoot({ browserA: createInstance({}), browserB: createInstance({}) }));

        instance.after();

        expect(managers).toHaveLength(2);
        expect(managers[0].stopCapture).toHaveBeenCalledTimes(1);
        expect(managers[1].stopCapture).toHaveBeenCalledTimes(1);
      });
    });

    describe('triggerDeeplink', () => {
      beforeEach(() => {
        mockProcessProperty('platform', 'win32');
        mockSpawn.mockReset();
        mockSpawn.mockReturnValue({ on: vi.fn(), unref: vi.fn() });
      });

      afterEach(() => {
        vi.mocked(execute).mockReset();
      });

      it("should use each instance's own app binary and user data directory", async () => {
        instance = new ElectronWorkerService({}, {});
        const browserA = createInstance({ appBinaryPath: '/apps/a.exe' }, ['--user-data-dir=/data/a']);
        const browserB = createInstance({ appBinaryPath: '/apps/b.exe' }, ['--user-data-dir=/data/b']);
        await instance.before({}, [], createRoot({ browserA, browserB }));

        await browserA.electron.triggerDeeplink('myapp://open');
        await browserB.electron.triggerDeeplink('myapp://open');

        expect(spawnedUserData()).toEqual(['/data/a', '/data/b']);
      });

      it("should detect each instance's user data directory from its own app", async () => {
        instance = new ElectronWorkerService({ appBinaryPath: '/apps/app.exe' }, {});
        const browserA = createInstance({});
        const browserB = createInstance({});
        vi.mocked(execute).mockImplementation(async (browser) => (browser === browserA ? '/auto/a' : '/auto/b'));
        await instance.before({}, [], createRoot({ browserA, browserB }));

        await browserA.electron.triggerDeeplink('myapp://open');
        await browserB.electron.triggerDeeplink('myapp://open');
        await browserA.electron.triggerDeeplink('myapp://open');

        expect(spawnedUserData()).toEqual(['/auto/a', '/auto/b', '/auto/a']);
      });

      it('should trigger the deeplink on every instance from the root', async () => {
        instance = new ElectronWorkerService({ appBinaryPath: '/apps/app.exe' }, {});
        const root = createRoot({
          browserA: createInstance({}, ['--user-data-dir=/data/a']),
          browserB: createInstance({}, ['--user-data-dir=/data/b']),
        });
        await instance.before({}, [], root);

        await root.electron.triggerDeeplink('myapp://open');

        expect(spawnedUserData()).toEqual(['/data/a', '/data/b']);
      });

      it('should name the instance whose deeplink fails from the root', async () => {
        instance = new ElectronWorkerService({}, {});
        const root = createRoot({
          browserA: createInstance({ appBinaryPath: '/apps/a.exe' }, ['--user-data-dir=/data/a']),
          browserB: createInstance({}, ['--user-data-dir=/data/b']),
        });
        await instance.before({}, [], root);

        await expect(root.electron.triggerDeeplink('myapp://open')).rejects.toMatchObject({
          message:
            'triggerDeeplink failed on browserB: triggerDeeplink requires appBinaryPath to be configured on Windows. ' +
            'Please set appBinaryPath in your wdio:electronServiceOptions.',
        });
      });

      describe('on macOS', () => {
        const refusal =
          "triggerDeeplink() can't reach a multiremote instance on macOS when two instances run the same app";

        beforeEach(() => {
          mockProcessProperty('platform', 'darwin');
        });

        it('should refuse on each instance and the root when two instances run the same app', async () => {
          instance = new ElectronWorkerService({}, {});
          const browserA = createInstance({}, [], '/apps/App.app/Contents/MacOS/App');
          const browserB = createInstance({}, [], '/apps/App.app/Contents/MacOS/App');
          const root = createRoot({ browserA, browserB });
          await instance.before({}, [], root);

          await expect(browserA.electron.triggerDeeplink('myapp://open')).rejects.toMatchObject({
            message: expect.stringContaining(refusal),
          });
          await expect(browserB.electron.triggerDeeplink('myapp://open')).rejects.toMatchObject({
            message: expect.stringContaining(refusal),
          });
          await expect(root.electron.triggerDeeplink('myapp://open')).rejects.toMatchObject({
            message: expect.stringContaining(`triggerDeeplink failed on browserA: ${refusal}`),
          });
          expect(mockSpawn).not.toHaveBeenCalled();
        });

        it('should open the URL when each instance runs its own app', async () => {
          instance = new ElectronWorkerService({}, {});
          const browserA = createInstance({}, ['--user-data-dir=/data/a'], '/apps/A.app/Contents/MacOS/A');
          const browserB = createInstance({}, ['--user-data-dir=/data/b'], '/apps/B.app/Contents/MacOS/B');
          await instance.before({}, [], createRoot({ browserA, browserB }));

          await browserA.electron.triggerDeeplink('myapp://open');
          await browserB.electron.triggerDeeplink('myapp://open');

          expect(mockSpawn).toHaveBeenCalledTimes(2);
        });
      });
    });
  });
});

describe('Electron Worker Service - afterSession()', () => {
  it('should clear the mock store without restoring mocks in the app', async () => {
    const instance = new ElectronWorkerService({}, {});

    await instance.afterSession();

    expect(restoreAllMocks).not.toHaveBeenCalled();
    expect(mockStore.clear).toHaveBeenCalledTimes(1);
  });
});

describe('Electron Worker Service - electron.isMockFunction()', () => {
  let browser: WebdriverIO.Browser;

  beforeEach(async () => {
    browser = {
      sessionId: 'dummyId',
      waitUntil: vi.fn().mockImplementation(async (condition) => {
        await condition();
      }),
      execute: vi.fn().mockImplementation((fn) => (typeof fn === 'function' ? fn() : undefined)),
      url: vi.fn().mockResolvedValue(undefined),
      getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
      switchToWindow: vi.fn(),
      getPuppeteer: vi.fn(),
      overwriteCommand: vi.fn(),
      electron: {},
    } as unknown as WebdriverIO.Browser;
  });

  it('should check API function and class mock paths in native mode', async () => {
    instance = new ElectronWorkerService({}, {});
    await instance.before({}, [], browser);

    const apiMock = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const ctorMock = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const methodMock = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    vi.mocked(mockStore.getMocks).mockImplementation((owner) =>
      owner === browser
        ? [
            ['electron.app.getName', apiMock],
            ['electron.Tray.__constructor', ctorMock],
            ['electron.Tray.setTitle', methodMock],
          ]
        : [],
    );

    expect(browser.electron.isMockFunction('app.getName')).toBe(true);
    expect(browser.electron.isMockFunction('Tray')).toBe(true);
    expect(browser.electron.isMockFunction('Tray.setTitle')).toBe(true);
    expect(browser.electron.isMockFunction('app')).toBe(false);
    expect(browser.electron.isMockFunction('app.getVersion')).toBe(false);
    expect(browser.electron.isMockFunction('BrowserWindow')).toBe(false);
    expect(commands.isMockFunction).not.toHaveBeenCalled();
  });

  it('should delegate non-string values to base isMockFunction in native mode', async () => {
    instance = new ElectronWorkerService({}, {});
    await instance.before({}, [], browser);

    const candidate = () => {};
    vi.mocked(commands.isMockFunction).mockReturnValueOnce(true);

    expect(browser.electron.isMockFunction(candidate)).toBe(true);
    expect(commands.isMockFunction).toHaveBeenCalledWith(candidate);
  });

  it('should check IPC channel paths and delegate values in browser mode', async () => {
    instance = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
    await instance.before({}, [], browser);

    const channelMock = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const suffixChannelMock = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    vi.mocked(mockStore.getMocks).mockImplementation((owner) =>
      owner === browser
        ? [
            ['electron.get-user', channelMock],
            ['electron.foo.__constructor', suffixChannelMock],
          ]
        : [],
    );

    expect(browser.electron.isMockFunction('get-user')).toBe(true);
    expect(browser.electron.isMockFunction('foo.__constructor')).toBe(true);
    expect(browser.electron.isMockFunction('foo')).toBe(false);
    expect(browser.electron.isMockFunction('other-channel')).toBe(false);

    vi.mocked(commands.isMockFunction).mockReturnValueOnce(true);
    expect(browser.electron.isMockFunction(channelMock)).toBe(true);
    expect(commands.isMockFunction).toHaveBeenCalledWith(channelMock);
  });

  it('should scope string checks to each instance and aggregate on the root in multiremote', async () => {
    const createInstance = (sessionId: string) =>
      ({
        sessionId,
        isMultiremote: false,
        waitUntil: vi.fn().mockImplementation(async (condition) => {
          await condition();
        }),
        execute: vi.fn().mockImplementation((fn) => (typeof fn === 'function' ? fn() : undefined)),
        getWindowHandles: vi.fn().mockResolvedValue(['dummy']),
        switchToWindow: vi.fn(),
        getPuppeteer: vi.fn(),
        overwriteCommand: vi.fn(),
        electron: {},
      }) as unknown as WebdriverIO.Browser;

    const browserA = createInstance('session-a');
    const browserB = createInstance('session-b');
    const unrelatedBrowser = createInstance('session-unrelated');
    const root = {
      isMultiremote: true,
      instances: ['browserA', 'browserB'],
      getInstance: (name: string) => (name === 'browserA' ? browserA : browserB),
      execute: vi.fn(),
      overwriteCommand: vi.fn(),
      electron: {},
    } as unknown as WebdriverIO.MultiRemoteBrowser;

    instance = new ElectronWorkerService({}, {});
    await instance.before(
      {
        browserA: { capabilities: { 'wdio:electronServiceOptions': {} } },
        browserB: { capabilities: { 'wdio:electronServiceOptions': {} } },
      } as unknown as WebdriverIO.Capabilities,
      [],
      root,
    );

    const mockA = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const mockB = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const mockRoot = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    const mockUnrelated = { __isElectronMock: true } as unknown as ElectronFunctionMock;
    vi.mocked(mockStore.getMocks).mockImplementation((owner) => {
      if (owner === browserA) {
        return [['electron.app.getName', mockA]];
      }
      if (owner === browserB) {
        return [['electron.Tray.__constructor', mockB]];
      }
      if (owner === root) {
        return [['electron.clipboard.readText', mockRoot]];
      }
      if (owner === unrelatedBrowser) {
        return [['electron.dialog.showOpenDialog', mockUnrelated]];
      }
      return [];
    });

    expect(browserA.electron.isMockFunction('app.getName')).toBe(true);
    expect(browserA.electron.isMockFunction('Tray')).toBe(false);
    expect(browserB.electron.isMockFunction('app.getName')).toBe(false);
    expect(browserB.electron.isMockFunction('Tray')).toBe(true);
    expect(root.electron.isMockFunction('app.getName')).toBe(true);
    expect(root.electron.isMockFunction('Tray')).toBe(true);
    expect(root.electron.isMockFunction('clipboard.readText')).toBe(true);
    expect(root.electron.isMockFunction('dialog.showOpenDialog')).toBe(false);
  });
});
