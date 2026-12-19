import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { TauriServiceAPI } from '@wdio/native-types';
import { targetPattern } from '@wdio/native-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mockStore from '../../src/mockStore.js';
import TauriWorkerService from '../../src/service.js';
import type { TauriServiceOptions } from '../../src/types.js';
import {
  createFakeBrowser,
  createFakeMock,
  createFakeMultiremoteBrowser,
  defer,
  type FakeBrowser,
  type FakeMock,
  flushMicrotasks,
} from './helpers.js';

// Keep `installMockSyncOverride` / `hasSemicolonOutsideQuotes` real (they drive the
// click override + scheduler under test); only silence the logger.
vi.mock('@wdio/native-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-utils')>()),
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    trace: vi.fn(),
  })),
}));

const DEV_SERVER = 'http://localhost:1420';

// The Tauri browser-mode IPC injection script is the only one that installs the
// __TAURI_INTERNALS__ shim plus the event bus — registration scripts touch
// __wdio_mocks__/__wdio_spy__ but never these markers.
function isInjectionScript(arg: unknown): boolean {
  return typeof arg === 'string' && arg.includes('__TAURI_INTERNALS__') && arg.includes('__wdio_emit_tauri_event__');
}

function seedMock(owner: FakeBrowser, channel: string): FakeMock {
  const fake = createFakeMock(`tauri.${channel}`);
  mockStore.setMock(owner as unknown as WebdriverIO.Browser, fake.mock);
  return fake;
}

describe('browser mode — MockUpdateScheduler', () => {
  let service: TauriWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    browser = createFakeBrowser();
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  it('should trigger two update batches when two concurrent clicks fire', async () => {
    const fake = seedMock(browser, 'greet');

    const c1 = browser.triggerCommand('click');
    const c2 = browser.triggerCommand('click');
    await Promise.all([c1, c2]);

    expect(fake.update).toHaveBeenCalledTimes(2);
  });

  it('should coalesce three rapid clicks into exactly two batches', async () => {
    const fake = seedMock(browser, 'greet');

    const c1 = browser.triggerCommand('click');
    const c2 = browser.triggerCommand('click');
    const c3 = browser.triggerCommand('click');
    await Promise.all([c1, c2, c3]);

    expect(fake.update).toHaveBeenCalledTimes(2);
  });

  it('should be a no-op when the mock store is empty', async () => {
    await expect(browser.triggerCommand('click')).resolves.not.toThrow();
  });

  it('should not run a parallel batch when a click arrives between running and queued', async () => {
    const fake = seedMock(browser, 'greet');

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

  it('should batch multiple browser-mode mocks into one eval per click and skip unchanged', async () => {
    const appMocks: Record<string, unknown> = {};
    const appWindow: Record<string, unknown> = { __wdio_mocks__: appMocks };
    const ctx = { window: appWindow, Promise };
    const runEval = (scriptStr: string) =>
      new Function('window', 'Promise', `return (${scriptStr.replace(/^return /, '')})`)(ctx.window, ctx.Promise);

    new Function('window', 'Promise', createIpcInterceptor('tauri').buildBrowserIpcInjectionScript())(
      ctx.window,
      ctx.Promise,
    );
    browser.execute.mockImplementation(async (script: unknown) => {
      if (typeof script === 'string') {
        return runEval(script);
      }
      return undefined;
    });
    (browser as unknown as Record<string, boolean>).__wdioBrowserMode__ = true;

    const mockA = await (browser.tauri as unknown as TauriServiceAPI).mock('cmd_a');
    const mockB = await (browser.tauri as unknown as TauriServiceAPI).mock('cmd_b');

    (appMocks.cmd_a as (...a: unknown[]) => unknown)('hello');
    (appMocks.cmd_b as (...a: unknown[]) => unknown)('world');

    browser.execute.mockClear();
    await browser.triggerCommand('click');

    expect(browser.execute).toHaveBeenCalledTimes(1);
    expect(mockA.mock.calls).toEqual([['hello']]);
    expect(mockB.mock.calls).toEqual([['world']]);

    browser.execute.mockClear();
    await browser.triggerCommand('click');
    expect(browser.execute).toHaveBeenCalledTimes(1);
    expect(mockA.mock.calls).toEqual([['hello']]);
    expect(mockB.mock.calls).toEqual([['world']]);
  });
});

describe('browser mode — scheduler error handling', () => {
  let service: TauriWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    browser = createFakeBrowser();
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  it('should retry a transient mock-update failure once and still settle the batch', async () => {
    const fake = seedMock(browser, 'greet');
    // One rejection is recoverable: the scheduler retries update() once after 50ms.
    fake.update.mockRejectedValueOnce(new Error('transient'));

    await expect(browser.triggerCommand('click')).resolves.not.toThrow();

    // Initial attempt + one retry.
    expect(fake.update).toHaveBeenCalledTimes(2);
  });

  it('should surface a persistently failing batch and recover on the next click', async () => {
    const fake = seedMock(browser, 'greet');
    // Both the initial attempt and its retry fail, so the batch rejects.
    fake.update.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce(new Error('boom-retry'));

    await expect(browser.triggerCommand('click')).rejects.toThrow();
    expect(fake.update).toHaveBeenCalledTimes(2);

    // A failed batch must not poison the scheduler — the next click recovers.
    await browser.triggerCommand('click');
    expect(fake.update).toHaveBeenCalledTimes(3);
  });
});

describe('browser mode — navigation lifecycle', () => {
  let service: TauriWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    browser = createFakeBrowser();
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);
  });

  afterEach(() => {
    mockStore.clear();
  });

  it('should re-inject the IPC script after a navigation', async () => {
    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    const injectionCalls = browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]));
    expect(injectionCalls.length).toBeGreaterThan(0);
  });

  it('should not re-inject when the session is not flagged for browser mode', async () => {
    (browser as unknown as Record<string, boolean>).__wdioBrowserMode__ = false;
    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });

  it('should not re-inject when url() is called without an href', async () => {
    browser.execute.mockClear();
    await browser.url();

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });

  it('should rethrow when re-injection fails after a navigation', async () => {
    browser.execute.mockClear();
    browser.execute.mockRejectedValueOnce(new Error('inject failed'));

    await expect(browser.url(`${DEV_SERVER}/page2`)).rejects.toThrow('inject failed');
  });

  it('should keep mock updates working after a navigation cycle', async () => {
    const fake = seedMock(browser, 'greet');

    await browser.triggerCommand('click');
    expect(fake.update).toHaveBeenCalledTimes(1);

    await browser.url(`${DEV_SERVER}/page2`);

    await browser.triggerCommand('click');
    expect(fake.update).toHaveBeenCalledTimes(2);
  });
});

describe('browser mode — page-side mockRestore()', () => {
  afterEach(() => {
    mockStore.clear();
  });

  it("should make the app's next call to a restored command throw", async () => {
    const pageWindow: Record<string, unknown> = {};
    const liveBrowser = createFakeBrowser();
    liveBrowser.execute.mockImplementation(async (script: unknown, ...args: unknown[]) => {
      if (typeof script === 'string') {
        return await new Function('window', script)(pageWindow);
      }
      if (typeof script === 'function') {
        const prevWindow = (globalThis as { window?: unknown }).window;
        (globalThis as { window?: unknown }).window = pageWindow;
        try {
          return await script(...args);
        } finally {
          if (prevWindow === undefined) {
            delete (globalThis as { window?: unknown }).window;
          } else {
            (globalThis as { window?: unknown }).window = prevWindow;
          }
        }
      }
      return undefined;
    });

    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    await service.before({} as never, [], liveBrowser as unknown as WebdriverIO.Browser);
    const tauriApi = (liveBrowser as unknown as { tauri: TauriServiceAPI }).tauri;
    const invoke = (pageWindow.__TAURI_INTERNALS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> })
      .invoke;

    const mock = await tauriApi.mock('greet');
    await mock.mockResolvedValue('greeting');
    await expect(invoke('greet', { name: 'before' })).resolves.toBe('greeting');

    await mock.mockRestore();

    await expect(invoke('greet', { name: 'after' })).rejects.toMatchObject({
      message: 'unmocked Tauri command in browser mode: greet',
    });
    expect(tauriApi.isMockFunction('greet')).toBe(false);
  });
});

describe('browser mode — BiDi preload interceptor (#259)', () => {
  function newService(): TauriWorkerService {
    return new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
  }

  beforeEach(() => mockStore.clear());
  afterEach(() => mockStore.clear());

  it('should register the IPC injection script as a BiDi preload before the first navigation', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const seq: string[] = [];
    browser.scriptAddPreloadScript.mockImplementation(async () => {
      seq.push('preload');
      return { script: 'preload-id' };
    });
    browser.url.mockImplementation(async () => {
      seq.push('url');
    });

    await newService().before({} as never, [], browser as unknown as WebdriverIO.Browser);

    expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);
    const { functionDeclaration } = browser.scriptAddPreloadScript.mock.calls[0][0] as { functionDeclaration: string };
    // Wrapped as an arrow the BiDi agent invokes per realm, carrying the same IPC shim markers.
    expect(functionDeclaration.startsWith('() => {')).toBe(true);
    expect(isInjectionScript(functionDeclaration)).toBe(true);
    // Preload must be registered before any navigation, or the first page load runs unpatched.
    expect(seq[0]).toBe('preload');
    expect(seq.indexOf('preload')).toBeLessThan(seq.indexOf('url'));
  });

  it('should skip the preload on a classic (non-BiDi) session and still inject post-load', async () => {
    const browser = createFakeBrowser({ isBidi: false });

    await newService().before({} as never, [], browser as unknown as WebdriverIO.Browser);

    expect(browser.scriptAddPreloadScript).not.toHaveBeenCalled();
    // Fallback path is unchanged: the post-load execute() inject still runs.
    expect(browser.execute.mock.calls.some((c) => isInjectionScript(c[0]))).toBe(true);
  });

  it('should fall back to post-load injection when the preload call fails', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('bidi unavailable'));

    await expect(
      newService().before({} as never, [], browser as unknown as WebdriverIO.Browser),
    ).resolves.not.toThrow();

    expect(browser.execute.mock.calls.some((c) => isInjectionScript(c[0]))).toBe(true);
  });

  it('should not fail init when the post-load inject throws but the preload already succeeded', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    // Preload succeeds (default mock), so the post-load execute() is belt-and-suspenders —
    // a transient failure there must not break initialisation.
    browser.execute.mockRejectedValueOnce(new Error('transient execute failure'));

    await expect(
      newService().before({} as never, [], browser as unknown as WebdriverIO.Browser),
    ).resolves.not.toThrow();

    expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);
  });

  it('should fail init when the post-load inject throws on a classic (non-BiDi) session', async () => {
    const browser = createFakeBrowser({ isBidi: false });
    // No preload is active, so the post-load execute() is the only injection path and must
    // stay load-bearing.
    browser.execute.mockRejectedValueOnce(new Error('inject failed'));

    await expect(newService().before({} as never, [], browser as unknown as WebdriverIO.Browser)).rejects.toThrow(
      'inject failed',
    );

    expect(browser.scriptAddPreloadScript).not.toHaveBeenCalled();
  });

  it('should register a preload on every multiremote instance before navigating', async () => {
    const { root, instances } = createFakeMultiremoteBrowser(['browserA', 'browserB'], { isBidi: true });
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

    await newService().before({} as never, [], root as unknown as WebdriverIO.Browser);

    for (const instance of instances.values()) {
      expect(instance.scriptAddPreloadScript).toHaveBeenCalledTimes(1);
      const { functionDeclaration } = instance.scriptAddPreloadScript.mock.calls[0][0] as {
        functionDeclaration: string;
      };
      expect(isInjectionScript(functionDeclaration)).toBe(true);
    }
    // Only the per-instance sessions own a preload and navigate.
    expect(root.scriptAddPreloadScript).not.toHaveBeenCalled();
    expect(seq).toEqual(['preload:browserA', 'preload:browserB', 'url:browserA', 'url:browserB']);
  });

  it("should not fail init when a multiremote instance's post-load inject throws but its preload succeeded", async () => {
    const { root, instances } = createFakeMultiremoteBrowser(['browserA', 'browserB'], { isBidi: true });
    instances.get('browserA')?.execute.mockRejectedValueOnce(new Error('transient execute failure'));

    await expect(newService().before({} as never, [], root as unknown as WebdriverIO.Browser)).resolves.toBeUndefined();
  });

  it('should fail init when the post-load inject throws on a multiremote instance without a preload', async () => {
    const { root, instances } = createFakeMultiremoteBrowser(['browserA', 'browserB'], { isBidi: true });
    instances.get('browserB')?.scriptAddPreloadScript.mockRejectedValueOnce(new Error('bidi unavailable'));
    instances.get('browserB')?.execute.mockRejectedValueOnce(new Error('inject failed'));

    await expect(newService().before({} as never, [], root as unknown as WebdriverIO.Browser)).rejects.toMatchObject({
      message: 'inject failed',
    });
  });

  it('should rely on the BiDi preload and not re-inject via execute() after a navigation', async () => {
    // On a BiDi session the preload re-runs on every navigation in the main world, so
    // patchBrowserUrl must NOT also re-inject — rethrowing that redundant execute() would
    // make it load-bearing. The classic re-inject path stays covered by the navigation
    // lifecycle suite above (which runs on the default non-BiDi fake browser).
    const browser = createFakeBrowser({ isBidi: true });
    await newService().before({} as never, [], browser as unknown as WebdriverIO.Browser);

    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });
});

describe('browser mode — multiremote mocks', () => {
  const interceptor = createIpcInterceptor('tauri');
  const inApp = (script: string) => `return (${script})()`;
  let root: FakeBrowser;
  let instances: Map<string, FakeBrowser>;

  async function setUp(
    options: Partial<TauriServiceOptions> = {},
    instanceOptions: Partial<Record<'browserA' | 'browserB', TauriServiceOptions>> = {},
  ): Promise<TauriWorkerService> {
    ({ root, instances } = createFakeMultiremoteBrowser(['browserA', 'browserB']));
    const capabilitiesOf = (name: 'browserA' | 'browserB') => ({
      capabilities: instanceOptions[name] ? { 'wdio:tauriServiceOptions': instanceOptions[name] } : {},
    });
    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER, ...options }, {
      browserA: capabilitiesOf('browserA'),
      browserB: capabilitiesOf('browserB'),
    } as never);
    await service.before({} as never, [], root as unknown as WebdriverIO.Browser);
    globalThis.browser = root as unknown as WebdriverIO.Browser;
    return service;
  }

  const instance = (name: string) => instances.get(name) as FakeBrowser;
  const tauriOf = (name: string) => instance(name).tauri as unknown as TauriServiceAPI;
  const clearExecuteCalls = () => {
    for (const fake of instances.values()) {
      fake.execute.mockClear();
    }
  };

  beforeEach(() => mockStore.clear());
  afterEach(() => {
    mockStore.clear();
    delete (globalThis as { browser?: unknown }).browser;
  });

  it('should give each instance its own mock of a command, registered in its own app', async () => {
    await setUp();

    const mockA = await tauriOf('browserA').mock('greet');
    const mockB = await tauriOf('browserB').mock('greet');

    expect(mockB).not.toBe(mockA);
    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(inApp(interceptor.buildRegistrationScript('greet')));
    }
    instance('browserA').execute.mockResolvedValueOnce(true);
    expect(await tauriOf('browserA').mock('greet')).toBe(mockA);
  });

  it("should leave the other instance's mocks alone when one instance restores", async () => {
    await setUp();
    await tauriOf('browserA').mock('greet');
    const mockB = await tauriOf('browserB').mock('greet');
    clearExecuteCalls();

    await tauriOf('browserA').restoreAllMocks();

    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(mockStore.getAllMocks()).toEqual([['tauri.greet', mockB]]);
    expect(tauriOf('browserA').isMockFunction('greet')).toBe(false);
    expect(tauriOf('browserB').isMockFunction('greet')).toBe(true);
  });

  it("should restore every instance's mocks before each test with restoreMocks", async () => {
    const service = await setUp({ restoreMocks: true });
    const mockA = await tauriOf('browserA').mock('greet');
    const mockB = await tauriOf('browserB').mock('greet');
    clearExecuteCalls();

    await expect(service.beforeTest({}, {})).resolves.toBeUndefined();

    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(expect.any(Function), '');
      expect(instance(name).execute).toHaveBeenCalledWith(inApp(interceptor.buildUnregistrationScript('greet')));
    }
    expect(mockStore.getAllMocks()).toEqual([]);
    expect(await tauriOf('browserA').mock('greet')).not.toBe(mockA);
    expect(await tauriOf('browserB').mock('greet')).not.toBe(mockB);
  });

  it("should reset every instance's mocks before each test with resetMocks", async () => {
    const service = await setUp({ resetMocks: true });
    const mockA = await tauriOf('browserA').mock('greet');
    const mockB = await tauriOf('browserB').mock('greet');
    clearExecuteCalls();

    await expect(service.beforeTest({}, {})).resolves.toBeUndefined();

    for (const name of ['browserA', 'browserB']) {
      expect(instance(name).execute).toHaveBeenCalledWith(expect.any(Function), '');
      expect(instance(name).execute).toHaveBeenCalledWith(
        inApp(interceptor.buildInnerInvocationScript('greet', 'mockReset')),
      );
    }
    expect(mockStore.getAllMocks()).toEqual([
      ['tauri.greet', mockA],
      ['tauri.greet', mockB],
    ]);
  });

  it("should restore only an instance's mocks before each test when it sets restoreMocks", async () => {
    const service = await setUp({}, { browserA: { restoreMocks: true } });
    await tauriOf('browserA').mock('greet');
    const mockB = await tauriOf('browserB').mock('greet');
    clearExecuteCalls();

    await expect(service.beforeTest({}, {})).resolves.toBeUndefined();

    expect(instance('browserA').execute).toHaveBeenCalledWith(expect.any(Function), '');
    expect(instance('browserA').execute).toHaveBeenCalledWith(inApp(interceptor.buildUnregistrationScript('greet')));
    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(mockStore.getAllMocks()).toEqual([['tauri.greet', mockB]]);
  });

  it("should send the target's pattern to the instance's in-app bulk call", async () => {
    await setUp();
    clearExecuteCalls();

    await tauriOf('browserB').restoreAllMocks('gr*');

    expect(instance('browserA').execute).not.toHaveBeenCalled();
    expect(instance('browserB').execute).toHaveBeenCalledWith(expect.any(Function), targetPattern('gr*').source);
  });

  it("should sync only an instance's mocks after it emits, and every instance's after a click", async () => {
    await setUp();
    const fakeA = seedMock(instance('browserA'), 'greet');
    const fakeB = seedMock(instance('browserB'), 'greet');

    await tauriOf('browserA').emitEvent('ping');

    expect(fakeA.update).toHaveBeenCalledOnce();
    expect(fakeB.update).not.toHaveBeenCalled();

    await root.triggerCommand('click');

    expect(fakeA.update).toHaveBeenCalledTimes(2);
    expect(fakeB.update).toHaveBeenCalledOnce();
  });
});

describe('browser mode — BiDi preload mock syncing (#1172)', () => {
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

  it('carries registered mocks and their implementations into a freshly navigated page before app scripts run', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);

    const tauriApi = (browser as unknown as { tauri: TauriServiceAPI }).tauri;
    const mockGetConfig = await tauriApi.mock('get_config');
    await mockGetConfig.mockResolvedValue({ theme: 'dark' });

    const mockGetVersion = await tauriApi.mock('get_version');
    await mockGetVersion.mockImplementation((args: unknown) => `v-${(args as { suffix: string }).suffix}`);

    // Simulate navigating to a fresh page: BiDi executes the active preloads in order
    // before any of the page's own scripts run.
    const freshWindow = runPreloadsInFreshWindow(active);
    const internals = freshWindow.__TAURI_INTERNALS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> };

    await expect(internals.invoke('get_config')).resolves.toEqual({ theme: 'dark' });
    await expect(internals.invoke('get_version', { suffix: '2' })).resolves.toBe('v-2');

    // Resetting clears the implementation in the preload; restoring removes the mock entirely.
    await mockGetConfig.mockReset();
    const afterReset = runPreloadsInFreshWindow(active);
    const internalsAfterReset = afterReset.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(internalsAfterReset.invoke('get_config')).resolves.toBeUndefined();

    await mockGetConfig.mockRestore();
    await mockGetVersion.mockRestore();
    // Only the base interceptor preload remains once all mocks are restored.
    expect(active.size).toBe(1);
    const afterRestore = runPreloadsInFreshWindow(active);
    const internalsAfterRestore = afterRestore.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(internalsAfterRestore.invoke('get_config')).rejects.toThrow(
      'unmocked Tauri command in browser mode: get_config',
    );
  });

  it('re-injects via execute() after navigation when BiDi preload registration failed on startup', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    browser.scriptAddPreloadScript.mockRejectedValueOnce(new Error('bidi unavailable'));
    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);

    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0])).length).toBeGreaterThan(0);
  });

  it('prunes consumed mockResolvedValueOnce responses before navigation and replaces equal-count history on update()', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    let currentWindow: Record<string, unknown> = {};
    const reloadWindow = () => {
      currentWindow = runPreloadsInFreshWindow(active);
    };
    browser.execute.mockImplementation(async (script: unknown) => {
      if (typeof script === 'string') {
        return new Function('window', script)(currentWindow);
      }
      return undefined;
    });
    browser.url.mockImplementation(async () => {
      reloadWindow();
    });

    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);

    const tauriApi = (browser as unknown as { tauri: TauriServiceAPI }).tauri;
    const mockGetConfig = await tauriApi.mock('get_config');
    await mockGetConfig.mockResolvedValue('default-val');
    await mockGetConfig.mockResolvedValueOnce('once-val');

    // Page 1 consumes the one-time response and syncs 1 call with args { page: 1 }.
    const page1Internals = currentWindow.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(page1Internals.invoke('get_config', { page: 1 })).resolves.toBe('once-val');
    await mockGetConfig.update();
    expect(mockGetConfig.mock.calls).toEqual([[{ page: 1 }]]);

    // Navigating to page 2 prunes the consumed once response; page 2 receives 'default-val'
    // and its single call replaces page 1's single call on update().
    await browser.url(`${DEV_SERVER}/page2`);
    const page2Internals = currentWindow.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(page2Internals.invoke('get_config', { page: 2 })).resolves.toBe('default-val');
    await mockGetConfig.update();
    expect(mockGetConfig.mock.calls).toEqual([[{ page: 2 }]]);
  });

  it('prunes consumed *Once responses during batched click sync before an in-page navigation', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    let currentWindow: Record<string, unknown> = {};
    browser.execute.mockImplementation(async (script: unknown) => {
      if (typeof script === 'string') {
        return new Function('window', script)(currentWindow);
      }
      return undefined;
    });
    browser.url.mockImplementation(async () => {
      currentWindow = runPreloadsInFreshWindow(active);
    });

    const service = new TauriWorkerService({ mode: 'browser', devServerUrl: DEV_SERVER }, {} as never);
    await service.before({} as never, [], browser as unknown as WebdriverIO.Browser);

    const tauriApi = (browser as unknown as { tauri: TauriServiceAPI }).tauri;
    const mockGetConfig = await tauriApi.mock('get_config');
    await mockGetConfig.mockResolvedValue('default-val');
    await mockGetConfig.mockResolvedValueOnce('once-val');

    const page1Internals = currentWindow.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(page1Internals.invoke('get_config')).resolves.toBe('once-val');

    // Batched click sync reads pendingOnceCount and prunes the preload without browser.url().
    await browser.triggerCommand('click');
    expect(mockGetConfig.mock.calls).toHaveLength(1);

    // A fresh window (simulating an in-page link navigation without sessionStorage) gets the default.
    const nextWindow = runPreloadsInFreshWindow(active);
    const nextInternals = nextWindow.__TAURI_INTERNALS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(nextInternals.invoke('get_config')).resolves.toBe('default-val');
  });
});
