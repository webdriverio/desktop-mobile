import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusServiceAPI } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mockStore from '../../src/mockStore.js';
import DioxusWorkerService from '../../src/service.js';
import type { DioxusServiceOptions } from '../../src/types.js';
import { runInWebview } from '../fakeWebview.js';
import { createFakeBrowser, createFakeMultiremoteBrowser, type FakeBrowser } from './helpers.js';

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

const DEV_SERVER = 'http://localhost:8080';

// Only the IPC injection script saves the app's invoke before patching it.
function isInjectionScript(arg: unknown): boolean {
  return typeof arg === 'string' && arg.includes('__wdio_original_invoke__');
}

function isRegistrationScript(arg: unknown, command: string): boolean {
  return (
    typeof arg === 'string' &&
    arg.includes(`window.__wdio_mocks__[${JSON.stringify(command)}]`) &&
    !isInjectionScript(arg)
  );
}

describe('browser mode — initialisation', () => {
  let service: DioxusWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    browser = createFakeBrowser();
    // initBrowserMode calls browser.url(devServerUrl) before patchBrowserUrl
    // replaces browser.url — capture the spy before the patch.
    const urlSpy = browser.url;
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
    (browser as unknown as { __initialUrlSpy: typeof urlSpy }).__initialUrlSpy = urlSpy;
  });

  afterEach(() => {
    mockStore.clear();
  });

  it('should navigate to the dev server URL on startup', () => {
    const urlSpy = (browser as unknown as { __initialUrlSpy: ReturnType<typeof vi.fn> }).__initialUrlSpy;
    expect(urlSpy).toHaveBeenCalledWith(DEV_SERVER);
  });

  it('should inject the IPC interception script after the initial navigation', () => {
    expect(browser.execute.mock.calls.some((c) => isInjectionScript(c[0]))).toBe(true);
  });

  it('should install the browser.dioxus API surface', () => {
    const dioxus = (browser as unknown as { dioxus?: Record<string, unknown> }).dioxus;
    expect(dioxus).toBeDefined();
    expect(typeof dioxus?.mock).toBe('function');
    expect(typeof dioxus?.execute).toBe('function');
    expect(typeof dioxus?.restoreAllMocks).toBe('function');
  });

  it('should register a url override so navigation re-injects the IPC script', () => {
    expect(browser.overrides.has('url')).toBe(true);
  });
});

describe('browser mode — navigation lifecycle', () => {
  let service: DioxusWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    browser = createFakeBrowser();
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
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

  it('should not re-inject when url() is called without an href', async () => {
    browser.execute.mockClear();
    await browser.url();

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });

  it('should call through to the original url before re-injecting', async () => {
    const order: string[] = [];
    browser.execute.mockImplementation(async (arg: unknown) => {
      if (isInjectionScript(arg)) {
        order.push('inject');
      }
      return undefined;
    });
    // The override calls the original url() (recorded as 'navigate') first, then re-injects.
    const override = browser.overrides.get('url');
    expect(override).toBeDefined();
    const originalUrl = vi.fn(async () => {
      order.push('navigate');
    });
    await override?.call(browser, originalUrl, `${DEV_SERVER}/page3`);

    expect(order).toEqual(['navigate', 'inject']);
  });

  it('should not throw when re-injection fails after a navigation', async () => {
    browser.execute.mockClear();
    browser.execute.mockRejectedValueOnce(new Error('inject failed'));

    // Re-injection failures are swallowed (logged) so a transient page state
    // doesn't crash the worker mid-session — the navigation itself still resolves.
    await expect(browser.url(`${DEV_SERVER}/page2`)).resolves.not.toThrow();
  });
});

describe('browser mode — mock lifecycle', () => {
  let service: DioxusWorkerService;
  let browser: FakeBrowser;

  beforeEach(async () => {
    mockStore.clear();
    service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    browser = createFakeBrowser();
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);
    browser.execute.mockClear();
  });

  afterEach(() => {
    mockStore.clear();
  });

  function dioxusApi(): Pick<DioxusServiceAPI, 'mock' | 'isMockFunction'> {
    return (browser as unknown as { dioxus: DioxusServiceAPI }).dioxus;
  }

  it('should register the inner mock in the single shared context', async () => {
    await dioxusApi().mock('read_file');

    const registrationCalls = browser.execute.mock.calls.filter((c) => isRegistrationScript(c[0], 'read_file'));
    expect(registrationCalls).toHaveLength(1);
  });

  it('should track the created mock in the store under its browser', async () => {
    const mock = await dioxusApi().mock('read_file');

    expect(mockStore.getMock(browser as unknown as WebdriverIO.Browser, 'dioxus.read_file')).toBe(mock);
  });

  it('should sync call data from the inner mock on update()', async () => {
    const mock = await dioxusApi().mock('read_file');

    // The embedded driver wraps results in a { __wdio_value__ } envelope; the
    // worker unwraps it before parsing the inner mock's call data.
    browser.execute.mockResolvedValueOnce({
      __wdio_value__: {
        calls: [[{ path: '/some/file' }]],
        results: [{ type: 'return', value: 'content' }],
        invocationCallOrder: [1],
      },
    });
    await mock.update();

    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls[0]).toEqual([{ path: '/some/file' }]);
  });

  it('should drop the inner mock entry and the store entry on mockRestore()', async () => {
    const mock = await dioxusApi().mock('read_file');
    expect(dioxusApi().isMockFunction('read_file')).toBe(true);

    await mock.mockRestore();

    const unregistration = browser.execute.mock.calls.find(
      (c) => typeof c[0] === 'string' && c[0].includes('delete window.__wdio_mocks__["read_file"]'),
    );
    expect(unregistration).toBeDefined();
    expect(dioxusApi().isMockFunction('read_file')).toBe(false);
  });

  it("should make the app's next call to a restored command throw", async () => {
    const pageWindow: Record<string, unknown> = {};
    const liveBrowser = createFakeBrowser();
    const runInPage = runInWebview(pageWindow);
    liveBrowser.execute.mockImplementation(async (script: unknown) =>
      typeof script === 'string' ? runInPage(script) : undefined,
    );
    const liveService = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    await liveService.before({}, [], liveBrowser as unknown as WebdriverIO.Browser);
    const liveDioxus = (liveBrowser as unknown as { dioxus: DioxusServiceAPI }).dioxus;
    const invoke = (pageWindow.__WDIO_DIOXUS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> }).invoke;

    const mock = await liveDioxus.mock('read_file');
    await mock.mockResolvedValue('content');
    await expect(invoke('read_file', { path: '/before' })).resolves.toBe('content');

    await mock.mockRestore();

    await expect(invoke('read_file', { path: '/after' })).rejects.toMatchObject({
      message: expect.stringContaining('unmocked Dioxus command'),
    });
    expect(liveDioxus.isMockFunction('read_file')).toBe(false);
  });

  it('should recover a mock after navigation by calling mock() again', async () => {
    const original = await dioxusApi().mock('read_file');
    (original as unknown as (...a: unknown[]) => unknown)({ path: '/before' });

    // A navigation empties the page's mocks
    await browser.url(`${DEV_SERVER}/page2`);

    browser.execute
      .mockClear()
      .mockResolvedValueOnce({ __wdio_value__: false })
      .mockResolvedValueOnce({ __wdio_value__: true });
    const recovered = await dioxusApi().mock('read_file');

    expect(recovered).toBe(original);
    expect(recovered.mock.calls).toHaveLength(0);
    expect(browser.execute.mock.calls.filter((c) => isRegistrationScript(c[0], 'read_file'))).toHaveLength(1);
    expect(mockStore.getAllMocks()).toEqual([['dioxus.read_file', original]]);
  });
});

describe('browser mode — multiremote mocks', () => {
  const interceptor = createIpcInterceptor('dioxus');
  let root: FakeBrowser;
  let instances: Map<string, FakeBrowser>;

  async function setUp(
    options: DioxusServiceOptions = {},
    instanceOptions: Partial<Record<'browserA' | 'browserB', DioxusServiceOptions>> = {},
  ): Promise<DioxusWorkerService> {
    ({ root, instances } = createFakeMultiremoteBrowser(['browserA', 'browserB']));
    const capabilitiesOf = (name: 'browserA' | 'browserB') => ({
      'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER, ...instanceOptions[name] },
    });
    const service = new DioxusWorkerService(options, {
      browserA: { capabilities: capabilitiesOf('browserA') },
      browserB: { capabilities: capabilitiesOf('browserB') },
    });
    await service.before({}, [], root as unknown as WebdriverIO.Browser);
    return service;
  }

  const instance = (name: string) => instances.get(name) as FakeBrowser;
  const dioxusOf = (name: string) => instance(name).dioxus as unknown as DioxusServiceAPI;
  const ranInApp = (name: string, script: string) =>
    instance(name).execute.mock.calls.some((c) => typeof c[0] === 'string' && c[0].includes(script));
  const clearExecuteCalls = () => {
    for (const fake of instances.values()) {
      fake.execute.mockClear();
    }
  };

  beforeEach(() => mockStore.clear());
  afterEach(() => mockStore.clear());

  it('should name the multiremote instance that has no devServerUrl', async () => {
    await expect(setUp({}, { browserB: { devServerUrl: undefined } })).rejects.toMatchObject({
      message: 'devServerUrl is required for browser mode but was not set for multiremote instance "browserB"',
    });
  });

  it('should give each instance its own mock of a command, registered in its own app', async () => {
    await setUp();

    const mockA = await dioxusOf('browserA').mock('greet');
    const mockB = await dioxusOf('browserB').mock('greet');

    expect(mockB).not.toBe(mockA);
    for (const name of ['browserA', 'browserB']) {
      expect(ranInApp(name, interceptor.buildRegistrationScript('greet'))).toBe(true);
    }
    expect(mockStore.getAllMocks()).toEqual([
      ['dioxus.greet', mockA],
      ['dioxus.greet', mockB],
    ]);
  });

  it("should keep the other instance's mock when one mock restores", async () => {
    await setUp();
    const mockA = await dioxusOf('browserA').mock('greet');
    const mockB = await dioxusOf('browserB').mock('greet');
    clearExecuteCalls();

    await mockA.mockRestore();

    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(dioxusOf('browserB').isMockFunction('greet')).toBe(true);
    expect(mockStore.getAllMocks()).toEqual([['dioxus.greet', mockB]]);
  });

  it("should leave the other instance's mocks alone when one instance restores", async () => {
    await setUp();
    await dioxusOf('browserA').mock('greet');
    const mockB = await dioxusOf('browserB').mock('greet');
    clearExecuteCalls();

    await dioxusOf('browserA').restoreAllMocks();

    expect(ranInApp('browserA', interceptor.buildUnregistrationScript('greet'))).toBe(true);
    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(mockStore.getAllMocks()).toEqual([['dioxus.greet', mockB]]);
    expect(dioxusOf('browserA').isMockFunction('greet')).toBe(false);
    expect(dioxusOf('browserB').isMockFunction('greet')).toBe(true);
  });

  it.each([
    { option: 'clearMocks', script: interceptor.buildInnerInvocationScript('greet', 'mockClear'), kept: true },
    { option: 'resetMocks', script: interceptor.buildInnerInvocationScript('greet', 'mockReset'), kept: true },
    { option: 'restoreMocks', script: interceptor.buildUnregistrationScript('greet'), kept: false },
  ] as const)("should apply $option to every instance's mocks before each test", async ({ option, script, kept }) => {
    const service = await setUp({ [option]: true });
    const mockA = await dioxusOf('browserA').mock('greet');
    const mockB = await dioxusOf('browserB').mock('greet');
    clearExecuteCalls();

    await expect(service.beforeTest({}, {})).resolves.toBeUndefined();

    for (const name of ['browserA', 'browserB']) {
      expect(ranInApp(name, script)).toBe(true);
    }
    expect(mockStore.getAllMocks()).toEqual(
      kept
        ? [
            ['dioxus.greet', mockA],
            ['dioxus.greet', mockB],
          ]
        : [],
    );
  });

  it("should apply an instance's own restoreMocks to that instance's mocks only", async () => {
    const service = await setUp({}, { browserA: { restoreMocks: true } });
    await dioxusOf('browserA').mock('greet');
    const mockB = await dioxusOf('browserB').mock('greet');
    clearExecuteCalls();

    await expect(service.beforeTest({}, {})).resolves.toBeUndefined();

    expect(ranInApp('browserA', interceptor.buildUnregistrationScript('greet'))).toBe(true);
    expect(instance('browserB').execute).not.toHaveBeenCalled();
    expect(mockStore.getAllMocks()).toEqual([['dioxus.greet', mockB]]);
  });
});

describe('browser mode — BiDi preload interceptor and mock syncing (#1172)', () => {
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

    const service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    expect(browser.scriptAddPreloadScript).toHaveBeenCalledTimes(1);
    const { functionDeclaration } = browser.scriptAddPreloadScript.mock.calls[0][0] as { functionDeclaration: string };
    expect(functionDeclaration.startsWith('() => {')).toBe(true);
    expect(isInjectionScript(functionDeclaration)).toBe(true);
    expect(seq).toEqual(['preload', 'url']);
  });

  it('skips post-load re-injection on navigation when a BiDi preload is active', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    browser.execute.mockClear();
    await browser.url(`${DEV_SERVER}/page2`);

    expect(browser.execute.mock.calls.filter((c) => isInjectionScript(c[0]))).toHaveLength(0);
  });

  it('registers preloads on every multiremote instance before navigating', async () => {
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

    const service = new DioxusWorkerService(
      {},
      {
        browserA: { capabilities: { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } } },
        browserB: { capabilities: { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } } },
      },
    );
    await service.before({}, [], root as unknown as WebdriverIO.Browser);

    expect(root.scriptAddPreloadScript).not.toHaveBeenCalled();
    expect(seq).toEqual(['preload:browserA', 'preload:browserB', 'url:browserA', 'url:browserB']);
  });

  it('carries registered mocks and their implementations into a freshly navigated page before app scripts run', async () => {
    const browser = createFakeBrowser({ isBidi: true });
    const active = attachPreloadRegistry(browser);
    const service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    const dioxusApi = (browser as unknown as { dioxus: DioxusServiceAPI }).dioxus;
    const mockReadConfig = await dioxusApi.mock('read_config');
    await mockReadConfig.mockResolvedValue({ theme: 'dark' });

    const freshWindow = runPreloadsInFreshWindow(active);
    const dx = freshWindow.__WDIO_DIOXUS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> };

    await expect(dx.invoke('read_config')).resolves.toEqual({ theme: 'dark' });

    await mockReadConfig.mockReset();
    const afterReset = runPreloadsInFreshWindow(active);
    const dxAfterReset = afterReset.__WDIO_DIOXUS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
    await expect(dxAfterReset.invoke('read_config')).resolves.toBeUndefined();

    await mockReadConfig.mockRestore();
    expect(active.size).toBe(1);
    const afterRestore = runPreloadsInFreshWindow(active);
    const dxAfterRestore = afterRestore.__WDIO_DIOXUS__ as {
      invoke: (cmd: string, args?: unknown) => Promise<unknown>;
    };
    await expect(dxAfterRestore.invoke('read_config')).rejects.toThrow(
      'unmocked Dioxus command and no bridge invoke installed: read_config',
    );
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

    const service = new DioxusWorkerService(
      {},
      { 'wdio:dioxusServiceOptions': { mode: 'browser', devServerUrl: DEV_SERVER } },
    );
    await service.before({}, [], browser as unknown as WebdriverIO.Browser);

    const dioxusApi = (browser as unknown as { dioxus: DioxusServiceAPI }).dioxus;
    const mockRead = await dioxusApi.mock('read_config');
    await mockRead.mockResolvedValue('default-val');
    await mockRead.mockResolvedValueOnce('once-val');

    const page1Dx = currentWindow.__WDIO_DIOXUS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
    await expect(page1Dx.invoke('read_config', { page: 1 })).resolves.toBe('once-val');
    await mockRead.update();
    expect(mockRead.mock.calls).toEqual([[{ page: 1 }]]);

    await browser.url(`${DEV_SERVER}/page2`);
    const page2Dx = currentWindow.__WDIO_DIOXUS__ as { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
    await expect(page2Dx.invoke('read_config', { page: 2 })).resolves.toBe('default-val');
    await mockRead.update();
    expect(mockRead.mock.calls).toEqual([[{ page: 2 }]]);
  });
});
