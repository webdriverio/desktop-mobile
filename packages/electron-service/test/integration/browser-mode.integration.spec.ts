import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { ElectronFunctionMock, ElectronServiceAPI, ElectronServiceGlobalOptions } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mockStore from '../../src/mockStore.js';
import ElectronWorkerService from '../../src/service.js';
import {
  createFakeBrowser,
  createFakeMock,
  createFakeMultiremoteBrowser,
  defer,
  type FakeBrowser,
  type FakeMock,
  type FakeMultiremoteBrowser,
  flushMicrotasks,
} from './helpers.js';

vi.mock('@wdio/native-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-utils')>()),
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
  })),
  waitUntilWindowAvailable: vi.fn().mockResolvedValue(undefined),
}));

describe('browser mode — MockUpdateScheduler', () => {
  let service: ElectronWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
    browser = createFakeBrowser();
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  function seedMock(channel: string): FakeMock {
    const fake = createFakeMock(`electron.${channel}`);
    mockStore.setMock(browser as unknown as WebdriverIO.Browser, fake.mock);
    return fake;
  }

  it('should trigger two update batches when two concurrent clicks fire', async () => {
    const fake = seedMock('appInfo:get');

    const c1 = browser.triggerCommand('click');
    const c2 = browser.triggerCommand('click');
    await Promise.all([c1, c2]);

    expect(fake.update).toHaveBeenCalledTimes(2);
  });

  it('should coalesce three rapid clicks into exactly two batches', async () => {
    const fake = seedMock('appInfo:get');

    const c1 = browser.triggerCommand('click');
    const c2 = browser.triggerCommand('click');
    const c3 = browser.triggerCommand('click');
    await Promise.all([c1, c2, c3]);

    expect(fake.update).toHaveBeenCalledTimes(2);
  });

  it('should not poison the next batch when a previous batch rejects', async () => {
    const fake = seedMock('appInfo:get');
    // Fail both the initial attempt and its one retry so the lane genuinely rejects
    // (a single rejection would be recovered by tryUpdate's retry and never surface).
    fake.update.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce(new Error('boom-retry'));

    await expect(browser.triggerCommand('click')).rejects.toThrow();
    expect(fake.update).toHaveBeenCalledTimes(2);

    // A failed batch must not poison the scheduler — the next click recovers.
    await browser.triggerCommand('click');
    expect(fake.update).toHaveBeenCalledTimes(3);
  });

  it('should run two browser instances independently without cross-blocking', async () => {
    const browserB = createFakeBrowser();
    const serviceB = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5174' }, {});
    await serviceB.before({}, [], browserB as unknown as WebdriverIO.Browser);

    const fakeA = createFakeMock('electron.a');
    const fakeB = createFakeMock('electron.b');
    mockStore.setMock(browser as unknown as WebdriverIO.Browser, fakeA.mock);
    mockStore.setMock(browserB as unknown as WebdriverIO.Browser, fakeB.mock);

    const aHeld = defer<void>();
    fakeA.update.mockImplementationOnce(() => aHeld.promise);

    const clickA = browser.triggerCommand('click');
    const clickB = browserB.triggerCommand('click');

    await clickB;
    expect(fakeB.update).toHaveBeenCalledTimes(1);

    let aSettled = false;
    clickA.finally(() => {
      aSettled = true;
    });
    await flushMicrotasks();
    expect(aSettled).toBe(false);

    aHeld.resolve();
    await clickA;
    expect(fakeA.update).toHaveBeenCalledTimes(1);
  });

  it('should be a no-op when the mock store is empty', async () => {
    await expect(browser.triggerCommand('click')).resolves.not.toThrow();
  });

  it('should not run a parallel batch when a click arrives between running and queued', async () => {
    const fake = seedMock('appInfo:get');

    // Block the first batch's update so the queued batch is set up.
    const firstHeld = defer<void>();
    fake.update.mockImplementationOnce(() => firstHeld.promise);
    // Block the second (queued) batch as well, so a third click can race in
    // between the first batch settling and the queued's #runOnce starting.
    const secondHeld = defer<void>();
    fake.update.mockImplementationOnce(() => secondHeld.promise);

    const c1 = browser.triggerCommand('click');
    const c2 = browser.triggerCommand('click');

    // Settle the first batch — between this and the queued batch's #runOnce,
    // a third schedule() must NOT spawn a parallel #runOnce.
    firstHeld.resolve();
    await flushMicrotasks();
    const c3 = browser.triggerCommand('click');
    await flushMicrotasks();

    // Only the queued batch should have started (update call count = 2),
    // not a third concurrent batch.
    expect(fake.update).toHaveBeenCalledTimes(2);

    secondHeld.resolve();
    await Promise.all([c1, c2, c3]);
    // After all settle, click 3's batch ran exactly once.
    expect(fake.update).toHaveBeenCalledTimes(3);
  });

  it('should route updates to the per-instance scheduler when the override fires with this.browser set', async () => {
    // Simulate the multiremote case: the override is registered on `browser`
    // (the "root"), but a click fires with `this.browser` = a per-instance
    // session that owns its own mocks.
    const instanceBrowser = createFakeBrowser();
    const fake = createFakeMock('electron.instance-channel');
    mockStore.setMock(instanceBrowser as unknown as WebdriverIO.Browser, fake.mock);

    // Trigger the override registered on `browser` but pass instanceBrowser as
    // the per-instance owner — the override should route through the
    // instance's scheduler so the per-instance mock key matches.
    await browser.triggerCommand('click', instanceBrowser as unknown as WebdriverIO.Browser);

    expect(fake.update).toHaveBeenCalledTimes(1);
  });
});

describe('browser mode — registration gate', () => {
  let service: ElectronWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
    browser = createFakeBrowser();
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  function seedExistingMock(channel: string) {
    const mockReset = vi.fn().mockResolvedValue(undefined);
    const existing = {
      __isElectronMock: true,
      mockReset,
      getMockName: () => `electron.${channel}`,
      update: vi.fn().mockResolvedValue(undefined),
    };
    mockStore.setMock(browser as unknown as WebdriverIO.Browser, existing as unknown as ElectronFunctionMock);
    return { existing, mockReset };
  }

  function isLivenessScript(arg: unknown): boolean {
    return typeof arg === 'string' && arg.startsWith('return !!(window.__wdio_mocks__');
  }

  function isRegistrationScript(arg: unknown, channel: string): boolean {
    return (
      typeof arg === 'string' && arg.includes(`__wdio_mocks__[${JSON.stringify(channel)}]`) && !isLivenessScript(arg)
    );
  }

  it('should register and reset exactly once when two concurrent mock() calls race after navigation', async () => {
    const { mockReset } = seedExistingMock('appInfo:get');
    browser.execute.mockResolvedValue(false);

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    await Promise.all([api('appInfo:get'), api('appInfo:get')]);

    const livenessCalls = browser.execute.mock.calls.filter((c) => isLivenessScript(c[0]));
    const registrationCalls = browser.execute.mock.calls.filter((c) => isRegistrationScript(c[0], 'appInfo:get'));
    expect(livenessCalls).toHaveLength(1);
    expect(registrationCalls).toHaveLength(1);
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('should not serialize concurrent mock() calls on different channels', async () => {
    seedExistingMock('chan1');
    seedExistingMock('chan2');

    const chan1Registration = defer<unknown>();
    browser.execute.mockImplementation(async (arg: unknown) => {
      if (isLivenessScript(arg)) {
        return false;
      }
      if (isRegistrationScript(arg, 'chan1')) {
        return chan1Registration.promise;
      }
      return undefined;
    });

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    const p1 = api('chan1');
    const p2 = api('chan2');

    await p2;
    let p1Settled = false;
    p1.finally(() => {
      p1Settled = true;
    });
    await flushMicrotasks();
    expect(p1Settled).toBe(false);

    chan1Registration.resolve(undefined);
    await p1;
  });

  it('should reset the existing mock without re-registering it when the browser side is live', async () => {
    const { existing, mockReset } = seedExistingMock('appInfo:get');
    browser.execute.mockResolvedValue(true);

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    await expect(api('appInfo:get')).resolves.toBe(existing);

    const registrationCalls = browser.execute.mock.calls.filter((c) => isRegistrationScript(c[0], 'appInfo:get'));
    expect(registrationCalls).toHaveLength(0);
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('should allow a later mock() call to retry after a registration failure', async () => {
    const { mockReset } = seedExistingMock('appInfo:get');
    let livenessCalls = 0;
    let registrationCalls = 0;
    browser.execute.mockImplementation(async (arg: unknown) => {
      if (isLivenessScript(arg)) {
        livenessCalls++;
        return false;
      }
      if (isRegistrationScript(arg, 'appInfo:get')) {
        registrationCalls++;
        if (registrationCalls === 1) {
          throw new Error('registration failed');
        }
        return undefined;
      }
      return undefined;
    });

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    await expect(api('appInfo:get')).rejects.toThrow('registration failed');

    await api('appInfo:get');
    expect(livenessCalls).toBe(2);
    expect(registrationCalls).toBe(2);
    expect(mockReset).toHaveBeenCalledTimes(1);
  });
});

describe('browser mode — navigation lifecycle', () => {
  let service: ElectronWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
    browser = createFakeBrowser();
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  function isLivenessScript(arg: unknown): boolean {
    return typeof arg === 'string' && arg.startsWith('return !!(window.__wdio_mocks__');
  }

  function isRegistrationScript(arg: unknown, channel: string): boolean {
    return (
      typeof arg === 'string' && arg.includes(`__wdio_mocks__[${JSON.stringify(channel)}]`) && !isLivenessScript(arg)
    );
  }

  function isInjectionScript(arg: unknown): boolean {
    // The full IPC injection script references __wdio_mocks__ but is neither
    // a liveness probe nor a single-channel registration call.
    return (
      typeof arg === 'string' && arg.includes('__wdio_mocks__') && !isLivenessScript(arg) && !arg.startsWith('return (')
    );
  }

  it('should re-inject IPC and re-register the mock through a full navigation cycle', async () => {
    const mockReset = vi.fn().mockResolvedValue(undefined);
    const update = vi.fn().mockResolvedValue(undefined);
    const existing = {
      __isElectronMock: true,
      mockReset,
      getMockName: () => 'electron.appInfo:get',
      update,
    };
    mockStore.setMock(browser as unknown as WebdriverIO.Browser, existing as unknown as ElectronFunctionMock);

    await browser.triggerCommand('click');
    expect(update).toHaveBeenCalledTimes(1);

    browser.execute.mockClear();
    await browser.url('http://localhost:5173/page2');
    const injectionAfterNav = browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]));
    expect(injectionAfterNav.length).toBeGreaterThan(0);

    browser.execute.mockImplementation(async (arg: unknown) => {
      if (isLivenessScript(arg)) {
        return false;
      }
      return undefined;
    });

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    const returned = await api('appInfo:get');
    expect(returned).toBe(existing);
    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(browser.execute.mock.calls.filter((c) => isRegistrationScript(c[0], 'appInfo:get'))).toHaveLength(1);

    browser.execute.mockResolvedValue(undefined);
    await browser.triggerCommand('click');
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('should reset exactly once when several consumers race to recover after navigation', async () => {
    const mockReset = vi.fn().mockResolvedValue(undefined);
    const existing = {
      __isElectronMock: true,
      mockReset,
      getMockName: () => 'electron.appInfo:get',
      update: vi.fn().mockResolvedValue(undefined),
    };
    mockStore.setMock(browser as unknown as WebdriverIO.Browser, existing as unknown as ElectronFunctionMock);
    browser.execute.mockResolvedValue(false);

    const api = (browser.electron as { mock: (c: string) => Promise<unknown> }).mock;
    await Promise.all([api('appInfo:get'), api('appInfo:get'), api('appInfo:get'), api('appInfo:get')]);

    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('should not emit unhandled rejections when in-flight work completes after browser drop', async () => {
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);

    try {
      const fake = createFakeMock('electron.appInfo:get');
      const held = defer<void>();
      fake.update.mockImplementationOnce(() => held.promise);
      mockStore.setMock(browser as unknown as WebdriverIO.Browser, fake.mock);

      const click = browser.triggerCommand('click');

      mockStore.clear();
      await flushMicrotasks();

      held.resolve();
      await click;
      await flushMicrotasks();

      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
    }
  });
});

describe('browser mode — page-side mockRestore()', () => {
  afterEach(() => {
    mockStore.clear();
  });

  it("should make the renderer's next call to a restored channel throw", async () => {
    const pageWindow: Record<string, unknown> = {};
    const liveBrowser = createFakeBrowser();
    liveBrowser.execute.mockImplementation(async (script: unknown) =>
      typeof script === 'string' ? await new Function('window', script)(pageWindow) : undefined,
    );
    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:5173' }, {});
    await service.before({}, [], liveBrowser as unknown as WebdriverIO.Browser);
    const electronApi = (liveBrowser as unknown as { electron: ElectronServiceAPI }).electron;
    const { invoke } = (pageWindow.electron as { ipcRenderer: { invoke: (channel: string) => Promise<unknown> } })
      .ipcRenderer;

    const mock = await electronApi.mock('get-user');
    await mock.mockResolvedValue('user');
    await expect(invoke('get-user')).resolves.toBe('user');

    await mock.mockRestore();

    await expect(invoke('get-user')).rejects.toMatchObject({
      message: 'unmocked Electron IPC channel in browser mode: get-user',
    });
  });
});

describe('browser mode — multiremote mocks', () => {
  const DEV_SERVER = 'http://localhost:5173';
  const interceptor = createIpcInterceptor('electron');
  const inApp = (script: string) => `return (${script})()`;
  let root: FakeMultiremoteBrowser;
  let instances: Map<string, FakeBrowser>;

  async function setUp(
    serviceOptions: ElectronServiceGlobalOptions = {},
    instanceOptions: Record<'browserA' | 'browserB', ElectronServiceGlobalOptions> = { browserA: {}, browserB: {} },
  ): Promise<ElectronWorkerService> {
    ({ root, instances } = createFakeMultiremoteBrowser({
      browserA: { 'wdio:electronServiceOptions': instanceOptions.browserA },
      browserB: { 'wdio:electronServiceOptions': instanceOptions.browserB },
    }));
    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER, ...serviceOptions }, {
      browserA: { capabilities: {} },
      browserB: { capabilities: {} },
    } as never);
    await service.before({}, [], root as unknown as WebdriverIO.Browser);
    globalThis.browser = root as unknown as WebdriverIO.Browser;
    return service;
  }

  const instance = (name: string) => instances.get(name) as FakeBrowser;
  const electronOf = (name: string) => instance(name).electron as unknown as ElectronServiceAPI;
  const clearExecuteCalls = () => {
    for (const fake of [root, ...instances.values()]) {
      fake.execute.mockClear();
    }
  };
  const unregistrationScript = (channel: string) => inApp(interceptor.buildUnregistrationScript(channel));

  beforeEach(() => mockStore.clear());
  afterEach(() => {
    mockStore.clear();
    delete (globalThis as { browser?: unknown }).browser;
  });

  it('should give each instance its own mock of a channel, registered in its own app', async () => {
    await setUp();

    const mockA = await electronOf('browserA').mock('get-user');
    const mockB = await electronOf('browserB').mock('get-user');

    expect(mockB).not.toBe(mockA);
    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(inApp(interceptor.buildRegistrationScript('get-user')));
    }
    expect(root.execute).not.toHaveBeenCalledWith(inApp(interceptor.buildRegistrationScript('get-user')));
    expect(await electronOf('browserA').mock('get-user')).toBe(mockA);
  });

  it("should leave the other instance's mocks alone when one instance restores", async () => {
    await setUp();
    await electronOf('browserA').mock('get-user');
    const mockB = await electronOf('browserB').mock('get-user');
    clearExecuteCalls();

    await electronOf('browserA').restoreAllMocks();

    expect(instance('browserA').execute).toHaveBeenCalledWith(unregistrationScript('get-user'));
    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(mockStore.getMocks(instance('browserA') as unknown as WebdriverIO.Browser)).toEqual([]);
    expect(mockStore.getMocks(instance('browserB') as unknown as WebdriverIO.Browser)).toEqual([
      ['electron.get-user', mockB],
    ]);
  });

  it("should restore every instance's mocks from the root", async () => {
    await setUp();
    await electronOf('browserA').mock('get-user');
    await electronOf('browserB').mock('get-user');
    clearExecuteCalls();

    await (root.electron as unknown as ElectronServiceAPI).restoreAllMocks();

    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(unregistrationScript('get-user'));
    }
  });

  it('should restore before each test only the instances whose capabilities set restoreMocks', async () => {
    const service = await setUp({}, { browserA: { restoreMocks: true }, browserB: {} });
    await electronOf('browserA').mock('get-user');
    await electronOf('browserB').mock('get-user');
    clearExecuteCalls();

    await expect(service.beforeTest()).resolves.toBeUndefined();

    expect(instance('browserA').execute).toHaveBeenCalledWith(unregistrationScript('get-user'));
    expect(instance('browserB').execute).not.toHaveBeenCalled();
  });

  it('should restore every instance before each test when the service sets restoreMocks', async () => {
    const service = await setUp({ restoreMocks: true });
    await electronOf('browserA').mock('get-user');
    await electronOf('browserB').mock('get-user');
    clearExecuteCalls();

    await expect(service.beforeTest()).resolves.toBeUndefined();

    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(unregistrationScript('get-user'));
    }
  });

  it("should sync only the instance's own mocks after it emits an event", async () => {
    await setUp();
    const fakeA = createFakeMock('electron.get-user');
    const fakeB = createFakeMock('electron.get-user');
    mockStore.setMock(instance('browserA') as unknown as WebdriverIO.Browser, fakeA.mock);
    mockStore.setMock(instance('browserB') as unknown as WebdriverIO.Browser, fakeB.mock);

    await electronOf('browserA').emitEvent('ping');

    expect(fakeA.update).toHaveBeenCalledOnce();
    expect(fakeB.update).not.toHaveBeenCalled();
  });

  it('should scope isMockFunction(channel) to each instance and aggregate on the root', async () => {
    await setUp();
    const mockA = await electronOf('browserA').mock('get-user');
    await electronOf('browserB').mock('only-b');

    expect(electronOf('browserA').isMockFunction('get-user')).toBe(true);
    expect(electronOf('browserA').isMockFunction('only-b')).toBe(false);
    expect(electronOf('browserB').isMockFunction('only-b')).toBe(true);
    expect((root.electron as unknown as ElectronServiceAPI).isMockFunction('get-user')).toBe(true);
    expect((root.electron as unknown as ElectronServiceAPI).isMockFunction('only-b')).toBe(true);
    expect((root.electron as unknown as ElectronServiceAPI).isMockFunction('unmocked')).toBe(false);
    expect(electronOf('browserA').isMockFunction(mockA)).toBe(true);

    await mockA.mockRestore();
    expect(electronOf('browserA').isMockFunction('get-user')).toBe(false);
    expect((root.electron as unknown as ElectronServiceAPI).isMockFunction('get-user')).toBe(false);
    expect(electronOf('browserB').isMockFunction('only-b')).toBe(true);
  });
});

describe('browser mode — set per multiremote instance', () => {
  afterEach(() => {
    mockStore.clear();
  });

  it('should navigate each instance to its dev server and intercept its IPC', async () => {
    const caps: Record<string, WebdriverIO.Capabilities> = {
      browserA: { 'wdio:electronServiceOptions': { mode: 'browser', devServerUrl: 'http://localhost:5173' } },
      browserB: { 'wdio:electronServiceOptions': { mode: 'browser', devServerUrl: 'http://localhost:5174' } },
    };
    const { root, instances } = createFakeMultiremoteBrowser(caps);
    const browserA = instances.get('browserA') as FakeBrowser;
    const browserB = instances.get('browserB') as FakeBrowser;
    const capabilities = {
      browserA: { capabilities: caps.browserA },
      browserB: { capabilities: caps.browserB },
    } as unknown as WebdriverIO.Capabilities;
    const service = new ElectronWorkerService({}, capabilities);

    await service.before(capabilities, [], root as unknown as WebdriverIO.MultiRemoteBrowser);

    const injectionScript = createIpcInterceptor('electron').buildBrowserIpcInjectionScript();
    expect(browserA.url).toHaveBeenCalledWith('http://localhost:5173');
    expect(browserB.url).toHaveBeenCalledWith('http://localhost:5174');
    expect(browserA.execute).toHaveBeenCalledWith(injectionScript);
    expect(browserB.execute).toHaveBeenCalledWith(injectionScript);

    browserA.execute.mockClear();
    browserB.execute.mockClear();
    const mock = await (browserA.electron as unknown as ElectronServiceAPI).mock('appInfo:get');

    expect(mock.getMockName()).toBe('electron.appInfo:get');
    expect(browserA.execute).toHaveBeenCalled();
    expect(browserB.execute).not.toHaveBeenCalled();
  });
});

describe('browser mode — BiDi preload interceptor and mock syncing (#1172)', () => {
  const DEV_SERVER = 'http://localhost:5173';

  function isInjectionScript(arg: unknown): boolean {
    return typeof arg === 'string' && arg.includes('window.electron.ipcRenderer') && arg.includes('__wdio_mocks__');
  }

  function attachPreloadRegistry(browser: FakeBrowser): Map<string, string> {
    const active = new Map<string, string>();
    let nextId = 1;
    browser.scriptAddPreloadScript.mockImplementation(
      async ({ functionDeclaration }: { functionDeclaration: string }) => {
        const id = `preload-${nextId++}`;
        active.set(id, functionDeclaration);
        return { script: id };
      },
    );
    browser.scriptRemovePreloadScript.mockImplementation(async ({ script }: { script: string }) => {
      active.delete(script);
    });
    return active;
  }

  function runPreloadsInFreshWindow(active: Map<string, string>): Record<string, unknown> {
    const win: Record<string, unknown> = {};
    for (const declaration of active.values()) {
      new Function('window', `(${declaration})()`)(win);
    }
    return win;
  }

  beforeEach(() => mockStore.clear());
  afterEach(() => mockStore.clear());

  it('registers the IPC injection script as a BiDi preload before the first navigation', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const seq: string[] = [];
    browser.scriptAddPreloadScript.mockImplementation(async () => {
      seq.push('preload');
      return { script: 'preload-id' };
    });
    browser.url.mockImplementation(async () => {
      seq.push('url');
    });

    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);
    const { functionDeclaration } = browser.scriptAddPreloadScript.mock.calls[0][0] as { functionDeclaration: string };
    expect(functionDeclaration.startsWith('() => {')).toBe(true);
    expect(isInjectionScript(functionDeclaration)).toBe(true);
    expect(seq).toEqual(['preload', 'url']);
  });

  it('skips post-load re-injection on navigation when a BiDi preload is active', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });

  it('falls back cleanly when BiDi preload registration fails, and ignores post-load errors when preload succeeds', async () => {
    const fallbackBrowser = createFakeBrowser({ isBidi: true });
    fallbackBrowser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('bidi unavailable'));
    const fallbackService = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await expect(
      fallbackService.before({}, [], fallbackBrowser as unknown as WebdriverIO.Browser),
    ).resolves.toBeUndefined();
    expect(fallbackBrowser.execute.mock.calls.some((c) => isInjectionScript(c[0]))).toBe(true);

    const preloadOkBrowser = createFakeBrowser({ isBidi: true });
    preloadOkBrowser.execute.mockRejectedValueOnce(new Error('transient execute error'));
    const preloadOkService = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await expect(
      preloadOkService.before({}, [], preloadOkBrowser as unknown as WebdriverIO.Browser),
    ).resolves.toBeUndefined();
  });

  it('registers preloads on every multiremote instance before navigating', async () => {
    const caps: Record<string, WebdriverIO.Capabilities> = {
      browserA: { 'wdio:electronServiceOptions': { mode: 'browser', devServerUrl: 'http://localhost:5173' } },
      browserB: { 'wdio:electronServiceOptions': { mode: 'browser', devServerUrl: 'http://localhost:5174' } },
    };
    const { root, instances } = createFakeMultiremoteBrowser(caps, { isBidi: true });
    const seq: string[] = [];
    for (const [name, instance] of instances) {
      instance.scriptAddPreloadScript.mockImplementation(async () => {
        seq.push(`preload:${name}`);
        return { script: `preload-${name}` };
      });
      instance.url.mockImplementation(async () => {
        seq.push(`url:${name}`);
      });
    }

    const capabilities = {
      browserA: { capabilities: caps.browserA },
      browserB: { capabilities: caps.browserB },
    } as unknown as WebdriverIO.Capabilities;
    const service = new ElectronWorkerService({}, capabilities);
    await service.before(capabilities, [], root as unknown as WebdriverIO.MultiRemoteBrowser);

    expect(root.scriptAddPreloadScript).not.toHaveBeenCalled();
    expect(seq).toEqual(['preload:browserA', 'preload:browserB', 'url:browserA', 'url:browserB']);
  });

  it('carries registered mocks and their implementations into a freshly navigated page before app scripts run', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    const electronApi = browser.electron as unknown as ElectronServiceAPI;
    const mockGetConfig = await electronApi.mock('get-config');
    await mockGetConfig.mockResolvedValue({ theme: 'dark' });

    const mockSync = await electronApi.mock('read-flag');
    await mockSync.mockReturnValue(true);

    const freshWindow = runPreloadsInFreshWindow(active);
    const ipc = (
      freshWindow.electron as {
        ipcRenderer: {
          invoke: (ch: string, ...args: unknown[]) => Promise<unknown>;
          sendSync: (ch: string) => unknown;
        };
      }
    ).ipcRenderer;

    await expect(ipc.invoke('get-config')).resolves.toEqual({ theme: 'dark' });
    expect(ipc.sendSync('read-flag')).toBe(true);

    // Electron browser-mode mockReset resets the implementation while keeping the channel registered.
    await mockGetConfig.mockReset();
    const afterReset = runPreloadsInFreshWindow(active);
    const ipcAfterReset = (afterReset.electron as { ipcRenderer: { invoke: (ch: string) => Promise<unknown> } })
      .ipcRenderer;
    await expect(ipcAfterReset.invoke('get-config')).resolves.toBeUndefined();

    // Electron browser-mode mockRestore unregisters the channel from both the page and the BiDi preload.
    await mockGetConfig.mockRestore();
    const afterRestore = runPreloadsInFreshWindow(active);
    const ipcAfterRestore = (afterRestore.electron as { ipcRenderer: { invoke: (ch: string) => Promise<unknown> } })
      .ipcRenderer;
    await expect(ipcAfterRestore.invoke('get-config')).rejects.toThrow(
      'unmocked Electron IPC channel in browser mode: get-config',
    );
  });

  it('retries preload cleanup on a second mockRestore() call when the initial preload removal fails', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    const service = new ElectronWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {});
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    const electronApi = browser.electron as unknown as ElectronServiceAPI;
    const mockGetConfig = await electronApi.mock('get-config');
    await mockGetConfig.mockResolvedValue({ theme: 'dark' });

    // Fail both removal attempts during the first mockRestore() after page unregistration succeeds.
    const originalRemove = browser.scriptRemovePreloadScript.getMockImplementation();
    browser.scriptRemovePreloadScript
      .mockRejectedValueOnce(new Error('transient bidi remove failure 1'))
      .mockRejectedValueOnce(new Error('transient bidi remove failure 2'));

    await expect(mockGetConfig.mockRestore()).rejects.toThrow('transient bidi remove failure 2');

    // Retry must finish removing the stale preload without re-running page unregistration.
    browser.execute.mockClear();
    if (originalRemove) {
      browser.scriptRemovePreloadScript.mockImplementation(originalRemove);
    }
    await expect(mockGetConfig.mockRestore()).resolves.toBe(mockGetConfig);
    expect(browser.execute).not.toHaveBeenCalled();

    const afterRetry = runPreloadsInFreshWindow(active);
    const ipcAfterRetry = (afterRetry.electron as { ipcRenderer: { invoke: (ch: string) => Promise<unknown> } })
      .ipcRenderer;
    await expect(ipcAfterRetry.invoke('get-config')).rejects.toThrow(
      'unmocked Electron IPC channel in browser mode: get-config',
    );
  });
});
