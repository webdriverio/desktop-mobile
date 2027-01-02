import { DEFAULT_TEARDOWN_TIMEOUT_MS } from '@wdio/native-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const logSpies = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));
vi.mock('@wdio/native-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wdio/native-utils')>();
  return { ...actual, createLogger: () => logSpies };
});

const connectMock = vi.fn().mockResolvedValue(undefined);
const sendMock = vi.fn();
const switchTargetMock = vi.fn().mockResolvedValue(undefined);
const targetsMock = vi.fn().mockReturnValue([
  { id: 't-main', label: 'main', url: 'views://mainview/index.html', webSocketDebuggerUrl: 'ws://x/main' },
  { id: 't-2', label: 'window-1', url: 'views://secondview/index.html', webSocketDebuggerUrl: 'ws://x/2' },
]);
const refreshMock = vi.fn(async () => targetsMock());
const closeMock = vi.fn().mockResolvedValue(undefined);
const cdpBridgeCtor = vi.fn();

vi.mock('@wdio/native-cdp-bridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-cdp-bridge')>()),
  MultiTargetCdpBridge: class {
    constructor(opts: unknown) {
      cdpBridgeCtor(opts);
    }
    connect = connectMock;
    send = sendMock;
    switchTarget = switchTargetMock;
    sendTo = (_label: string, ...args: unknown[]) => sendMock(...args);
    listTargets = targetsMock;
    refresh = refreshMock;
    activeLabel = 'main';
    close = closeMock;
  },
}));

const execFileSyncMock = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFileSync: execFileSyncMock }));

// Keep the real WebDriverEvalBridge & installConsoleShim; stub the factory so tests inject a
// poster instead of doing raw /execute/async HTTP.
vi.mock('../src/webdriverEval.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/webdriverEval.js')>();
  return { ...actual, createWebDriverEvalBridge: vi.fn() };
});

import { mockPlatform, restorePlatform } from '@repo/test-utils';
import type { ElectrobunServiceAPI } from '@wdio/native-types';
import { buildRestoreScript } from '../src/innerRecorder.js';
import ElectrobunWorkerService from '../src/service.js';
import type { ElectrobunServiceOptions } from '../src/types.js';
import { createWebDriverEvalBridge, WebDriverEvalBridge } from '../src/webdriverEval.js';

type Installed = { electrobun: ElectrobunServiceAPI };

function nativeCap(port = 9333): Record<string, unknown> {
  return { 'goog:chromeOptions': { debuggerAddress: `localhost:${port}` } };
}

function makeBrowser(
  windows: { handle: string; url: string }[] = [
    { handle: 'win-blank', url: 'about:blank' },
    { handle: 'win-main', url: 'views://mainview/index.html' },
  ],
): WebdriverIO.Browser {
  let current = windows[0]?.handle;
  return {
    isMultiremote: false,
    sessionId: 'abc',
    getWindowHandles: vi.fn().mockResolvedValue(windows.map((w) => w.handle)),
    getWindowHandle: vi.fn(async () => current),
    switchToWindow: vi.fn(async (handle: string) => {
      current = handle;
    }),
    getUrl: vi.fn(async () => windows.find((w) => w.handle === current)?.url ?? ''),
    url: vi.fn().mockResolvedValue(undefined),
  } as unknown as WebdriverIO.Browser;
}

describe('ElectrobunWorkerService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    connectMock.mockResolvedValue(undefined);
    sendMock.mockResolvedValue({ result: { value: undefined } });
    targetsMock.mockReturnValue([
      { id: 't-main', label: 'main', url: 'views://mainview/index.html', webSocketDebuggerUrl: 'ws://x/main' },
      { id: 't-2', label: 'window-1', url: 'views://secondview/index.html', webSocketDebuggerUrl: 'ws://x/2' },
    ]);
    closeMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('before() — native mode', () => {
    it('should attach the CDP bridge using the capability debuggerAddress', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});

      await service.before(nativeCap(9350), [], browser);

      expect(cdpBridgeCtor).toHaveBeenCalledTimes(1);
      expect(cdpBridgeCtor.mock.calls[0][0]).toMatchObject({ host: 'localhost', port: 9350 });
      expect(connectMock).toHaveBeenCalledTimes(1);
    });

    it('should warn once that captureFrontendLogs has no effect over CDP', async () => {
      logSpies.warn.mockClear();
      const service = new ElectrobunWorkerService({ captureFrontendLogs: true }, {});

      await service.before(nativeCap(9350), [], makeBrowser());
      await service.before(nativeCap(9351), [], makeBrowser());

      const warnings = logSpies.warn.mock.calls.filter(([msg]) => String(msg).includes('captureFrontendLogs'));
      expect(warnings).toHaveLength(1);
    });

    it('should not warn about captureFrontendLogs when it is unset', async () => {
      logSpies.warn.mockClear();
      const service = new ElectrobunWorkerService({}, {});

      await service.before(nativeCap(9350), [], makeBrowser());

      expect(logSpies.warn.mock.calls.some(([msg]) => String(msg).includes('captureFrontendLogs'))).toBe(false);
    });

    it('should attach the CDP bridge from ms:edgeOptions.debuggerAddress (WebView2/Edge)', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});

      // WebView2 path: the launcher sets debuggerAddress under ms:edgeOptions (Edge), not goog:chromeOptions.
      await service.before({ 'ms:edgeOptions': { debuggerAddress: 'localhost:9360' } }, [], browser);

      expect(cdpBridgeCtor).toHaveBeenCalledTimes(1);
      expect(cdpBridgeCtor.mock.calls[0][0]).toMatchObject({ host: 'localhost', port: 9360 });
      expect(connectMock).toHaveBeenCalledTimes(1);
    });

    it('should focus the WebDriver session on the content window, not a blank shell', async () => {
      const browser = makeBrowser([
        { handle: 'win-blank', url: 'about:blank' },
        { handle: 'win-main', url: 'views://mainview/index.html' },
      ]);
      const service = new ElectrobunWorkerService({}, {});

      await service.before(nativeCap(), [], browser);

      // Ends on the content window so $/click target the app, not about:blank.
      expect(vi.mocked(browser.switchToWindow).mock.calls.at(-1)?.[0]).toBe('win-main');
    });

    it("should pick the window whose handle is the active target's ID, even when another shares its URL", async () => {
      const browser = makeBrowser([
        { handle: 't-2', url: 'views://mainview/index.html' },
        { handle: 't-main', url: 'views://mainview/index.html' },
      ]);
      const service = new ElectrobunWorkerService({}, {});

      await service.before(nativeCap(), [], browser);

      expect(vi.mocked(browser.switchToWindow).mock.calls).toEqual([['t-main']]);
      expect(browser.getUrl).not.toHaveBeenCalled();
    });

    it('should install browser.electrobun with the full API surface', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});

      await service.before(nativeCap(), [], browser);

      const { electrobun } = browser as unknown as Installed;
      expect(electrobun).toBeDefined();
      for (const name of [
        'execute',
        'switchWindow',
        'listWindows',
        'mock',
        'isMockFunction',
        'clearAllMocks',
        'resetAllMocks',
        'restoreAllMocks',
        'triggerDeeplink',
      ]) {
        expect(typeof (electrobun as unknown as Record<string, unknown>)[name]).toBe('function');
      }
    });

    it('should not attach a bridge when no debuggerAddress is present', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});

      await service.before({}, [], browser);

      expect(cdpBridgeCtor).not.toHaveBeenCalled();
      expect((browser as unknown as Partial<Installed>).electrobun).toBeUndefined();
    });
  });

  describe('before() — browser mode', () => {
    it('should skip CDP attach and install a guided browser-mode API', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:3000' }, {});

      await service.before(nativeCap(), [], browser);

      expect(cdpBridgeCtor).not.toHaveBeenCalled();
      const api = (browser as unknown as Installed).electrobun;
      expect(api).toBeDefined();
      await expect(api.execute(() => 1)).rejects.toThrow(
        'browser.electrobun.execute() is not supported in browser mode. Use browser.execute() for frontend code.',
      );
      await expect(api.switchWindow('main')).rejects.toThrow(/switchWindow\(\) is not supported in browser mode/);
      await expect(api.listWindows()).rejects.toThrow(/listWindows\(\) is not supported in browser mode/);
      await expect(api.mock('fn')).rejects.toThrow(/mock\(\) is not supported in browser mode/);
      expect(() => api.isMockFunction('fn')).toThrow(/isMockFunction\(\) is not supported in browser mode/);
      await expect(api.clearAllMocks()).rejects.toThrow(/clearAllMocks\(\) is not supported in browser mode/);
      await expect(api.resetAllMocks()).rejects.toThrow(/resetAllMocks\(\) is not supported in browser mode/);
      await expect(api.restoreAllMocks()).rejects.toThrow(/restoreAllMocks\(\) is not supported in browser mode/);
      await expect(api.triggerDeeplink('myapp://open')).rejects.toThrow(
        /triggerDeeplink\(\) is not supported in browser mode/,
      );
    });

    it('should read browser mode from capability-level options', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService(
        {},
        { 'wdio:electrobunServiceOptions': { mode: 'browser', devServerUrl: 'http://localhost:4000' } },
      );

      await service.before(nativeCap(), [], browser);

      expect(cdpBridgeCtor).not.toHaveBeenCalled();
    });

    it('should navigate to the devServerUrl from the capability options', async () => {
      const browser = makeBrowser();
      const capabilities = {
        'wdio:electrobunServiceOptions': { mode: 'browser' as const, devServerUrl: 'http://localhost:4000' },
      };
      const service = new ElectrobunWorkerService({ devServerUrl: 'http://localhost:3000' }, capabilities);

      await service.before(capabilities, [], browser);

      expect(browser.url).toHaveBeenCalledExactlyOnceWith('http://localhost:4000');
    });

    it('should navigate each multiremote instance to its own devServerUrl', async () => {
      const instanceA = makeBrowser();
      const instanceB = makeBrowser();
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
        url: vi.fn(),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = {
        browserA: { capabilities: { 'wdio:electrobunServiceOptions': { devServerUrl: 'http://localhost:4000' } } },
        browserB: { capabilities: {} },
      };
      const service = new ElectrobunWorkerService({ mode: 'browser', devServerUrl: 'http://localhost:3000' }, caps);

      await service.before(caps, [], mrBrowser);

      expect(instanceA.url).toHaveBeenCalledExactlyOnceWith('http://localhost:4000');
      expect(instanceB.url).toHaveBeenCalledExactlyOnceWith('http://localhost:3000');
      expect(mrBrowser.url).not.toHaveBeenCalled();
    });

    it('should name the multiremote instance that has no devServerUrl', async () => {
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA'],
        getInstance: () => makeBrowser(),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = { browserA: { capabilities: {} } };
      const service = new ElectrobunWorkerService({ mode: 'browser' }, caps);

      await expect(service.before(caps, [], mrBrowser)).rejects.toMatchObject({
        message: 'devServerUrl is required for browser mode but was not set for multiremote instance "browserA"',
      });
    });

    it('should NOT skip the attach for a stray devServerUrl without mode: browser', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({ devServerUrl: 'http://localhost:3000' }, {});

      await service.before(nativeCap(), [], browser);

      // The launcher would have spawned natively (its criterion is mode only), so
      // the worker must attach rather than silently leave the surface uninstalled.
      expect(cdpBridgeCtor).toHaveBeenCalled();
    });
  });

  describe('execute', () => {
    it('should evaluate a function in the active target via Runtime.evaluate and return its value', async () => {
      sendMock.mockResolvedValueOnce({ result: { value: 42 } });
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      const result = await (browser as unknown as Installed).electrobun.execute(() => 42);

      expect(result).toBe(42);
      const [method, params] = sendMock.mock.calls[0];
      expect(method).toBe('Runtime.evaluate');
      expect(params).toMatchObject({ returnByValue: true, awaitPromise: true });
      expect(params.expression).toContain('__WDIO_ELECTROBUN__');
    });

    it('should wrap a raw string expression so its value is returned', async () => {
      sendMock.mockResolvedValueOnce({ result: { value: 'ok' } });
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      const result = await (browser as unknown as Installed).electrobun.execute('1 + 1');

      expect(result).toBe('ok');
      expect(sendMock.mock.calls[0][1].expression).toContain('await (async function () { return (1 + 1\n);})()');
    });

    it("should turn DOM nodes in the result into the session's element references", async () => {
      sendMock.mockImplementationOnce(async (_method: string, { expression }: { expression: string }) => {
        const mark = /__wdio_node_[0-9a-f]{32}__/.exec(expression)?.[0] as string;
        return { result: { value: { [mark]: 1, value: { el: { [mark]: 0 } } } } };
      });
      const browser = makeBrowser();
      const ref = { 'element-6066-11e4-a52e-4f735466cecf': 'node-1' };
      const sessionExecute = vi.fn().mockResolvedValue([ref]);
      Object.assign(browser, { execute: sessionExecute });
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      const result = await (browser as unknown as Installed).electrobun.execute('return { el: document.body }');

      expect(result).toEqual({ el: ref });
      expect(sessionExecute).toHaveBeenCalledWith(
        expect.stringContaining('delete window[arguments[0]]'),
        expect.stringMatching(/^__wdio_electrobun_nodes_[0-9a-f]{32}$/),
      );
    });

    it('should throw when Runtime.evaluate reports exceptionDetails', async () => {
      sendMock.mockResolvedValueOnce({ exceptionDetails: { exception: { description: 'boom' } } });
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      await expect((browser as unknown as Installed).electrobun.execute(() => 1)).rejects.toThrow(/boom/);
    });
  });

  describe('switchWindow / listWindows', () => {
    it('should delegate switchWindow to bridge.switchTarget', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      await (browser as unknown as Installed).electrobun.switchWindow('second');

      expect(switchTargetMock).toHaveBeenCalledWith('second');
    });

    it('should also sync the WebDriver session window on switchWindow', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);
      vi.mocked(browser.getWindowHandles).mockClear();
      vi.mocked(browser.switchToWindow).mockClear();

      await (browser as unknown as Installed).electrobun.switchWindow('window-1');

      // Not just the bridge target; $/click must follow, so the session re-syncs.
      expect(switchTargetMock).toHaveBeenCalledWith('window-1');
      expect(browser.getWindowHandles).toHaveBeenCalled();
      expect(browser.switchToWindow).toHaveBeenCalled();
    });

    it('should look for new windows before it switches', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      await (browser as unknown as Installed).electrobun.switchWindow('window-1');

      expect(refreshMock).toHaveBeenCalledBefore(switchTargetMock);
    });

    it('should list a window that opened after the session started', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      targetsMock.mockReturnValue([
        ...targetsMock(),
        { id: 't-3', label: 'window-2', url: 'views://third/index.html', webSocketDebuggerUrl: 'ws://x/3' },
      ]);

      const windows = await (browser as unknown as Installed).electrobun.listWindows();

      expect(windows).toEqual(['main', 'window-1', 'window-2']);
    });
  });

  describe('mock surface (wired over the bridge)', () => {
    // Detailed inner-recorder semantics live in test/mock.spec.ts / allMocks.spec.ts;
    // here we assert installApi wires the family onto the bridge-backed store.
    it('should install a recorder via Runtime.evaluate and return an electrobun mock', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);
      const { electrobun } = browser as unknown as Installed;

      const mock = await electrobun.mock('api.fetchData');

      expect((mock as unknown as { __isElectrobunMock: boolean }).__isElectrobunMock).toBe(true);
      expect(mock.getMockName()).toBe('electrobun.api.fetchData');
      const [method, params] = sendMock.mock.calls[0];
      expect(method).toBe('Runtime.evaluate');
      expect(params.expression).toContain('__WDIO_ELECTROBUN_MOCKS__');
      expect(params.expression).toContain('api.fetchData');
    });

    it('should report mocks via isMockFunction and resolve clear/reset/restore-all', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);
      const { electrobun } = browser as unknown as Installed;

      const mock = await electrobun.mock('api.fetchData');
      expect(electrobun.isMockFunction(mock)).toBe(true);
      expect(electrobun.isMockFunction('api.fetchData')).toBe(true);
      expect(electrobun.isMockFunction(() => undefined)).toBe(false);

      await expect(electrobun.clearAllMocks()).resolves.toBeUndefined();
      await expect(electrobun.resetAllMocks()).resolves.toBeUndefined();
      await expect(electrobun.restoreAllMocks()).resolves.toBeUndefined();
    });

    it('should keep a separate mock store per multiremote instance', async () => {
      const instanceA = {} as WebdriverIO.Browser;
      const instanceB = {} as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = { browserA: { capabilities: nativeCap(9361) }, browserB: { capabilities: nativeCap(9362) } };

      const service = new ElectrobunWorkerService({}, {});
      await service.before(caps, [], mrBrowser);

      const electrobunA = (instanceA as unknown as Installed).electrobun;
      const electrobunB = (instanceB as unknown as Installed).electrobun;
      await electrobunA.mock('api.only');
      expect(electrobunA.isMockFunction('api.only')).toBe(true);
      expect(electrobunB.isMockFunction('api.only')).toBe(false);
    });
    // triggerDeeplink is real (macOS); covered in test/triggerDeeplink.spec.ts.
  });

  describe('teardown', () => {
    it('should close the bridge on after() and afterSession()', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      await service.after();
      expect(closeMock).toHaveBeenCalledTimes(1);

      // after() emptied the bridge list, so afterSession() has nothing more to close.
      await service.afterSession();
      expect(closeMock).toHaveBeenCalledTimes(1);
    });

    it('should tolerate a bridge.close() rejection', async () => {
      closeMock.mockRejectedValueOnce(new Error('socket gone'));
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);

      await expect(service.after()).resolves.toBeUndefined();
    });
  });

  describe('multiremote', () => {
    it('should attach a bridge per instance', async () => {
      const instanceA = {} as WebdriverIO.Browser;
      const instanceB = {} as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;

      const caps = {
        browserA: { capabilities: nativeCap(9341) },
        browserB: { capabilities: nativeCap(9342) },
      };

      const service = new ElectrobunWorkerService({}, {});
      await service.before(caps, [], mrBrowser);

      expect(cdpBridgeCtor).toHaveBeenCalledTimes(2);
      expect((instanceA as unknown as Partial<Installed>).electrobun).toBeDefined();
      expect((instanceB as unknown as Partial<Installed>).electrobun).toBeDefined();
    });

    it('should read per-instance caps from requestedCapabilities, not the before argument', async () => {
      // instanceB uses a W3C alwaysMatch envelope to exercise the unwrap.
      const instanceA = { requestedCapabilities: nativeCap(9391) } as unknown as WebdriverIO.Browser;
      const instanceB = {
        requestedCapabilities: { alwaysMatch: nativeCap(9392), firstMatch: [] },
      } as unknown as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      // Decoy ports on the before argument: if these were read instead of requestedCapabilities,
      // the bridge would attach to the wrong port.
      const caps = { browserA: { capabilities: nativeCap(1111) }, browserB: { capabilities: nativeCap(2222) } };

      const service = new ElectrobunWorkerService({}, {});
      await service.before(caps, [], mrBrowser);

      expect(cdpBridgeCtor).toHaveBeenCalledWith(expect.objectContaining({ port: 9391 }));
      expect(cdpBridgeCtor).toHaveBeenCalledWith(expect.objectContaining({ port: 9392 }));
      expect(cdpBridgeCtor).not.toHaveBeenCalledWith(expect.objectContaining({ port: 1111 }));
    });

    it('should install a guided-error root stub on the multiremote root browser', async () => {
      // Instances carry no requestedCapabilities, so caps resolve via the before-argument fallback.
      const instanceA = {} as WebdriverIO.Browser;
      const instanceB = {} as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = { browserA: { capabilities: nativeCap(9371) }, browserB: { capabilities: nativeCap(9372) } };

      const service = new ElectrobunWorkerService({}, {});
      await service.before(caps, [], mrBrowser);

      const root = (mrBrowser as unknown as { electrobun?: Record<string, (...args: unknown[]) => unknown> })
        .electrobun;
      expect(root).toBeDefined();
      expect(() => root?.mock('api.thing')).toThrow(/multiremote root browser/);
      expect(() => root?.execute('return 1')).toThrow(/issues\/877/);
      expect(() => root?.listWindows()).toThrow(/getInstance/);
      // The instances themselves still get a real, working API.
      expect((instanceA as unknown as Partial<Installed>).electrobun).toBeDefined();
    });

    it("should connect each instance's bridge with its own CDP options over the service-level ones", async () => {
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: () => ({}),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = {
        browserA: {
          capabilities: {
            ...nativeCap(9401),
            'wdio:electrobunServiceOptions': { cdpConnectionTimeout: 30_000, cdpConnectionRetryCount: 7 },
          },
        },
        browserB: { capabilities: nativeCap(9402) },
      };
      const service = new ElectrobunWorkerService(
        { cdpConnectionTimeout: 5_000, cdpConnectionRetryCount: 2, cdpConnectionRetryInterval: 250 },
        caps,
      );

      await service.before(caps, [], mrBrowser);

      expect(cdpBridgeCtor).toHaveBeenCalledWith(
        expect.objectContaining({ port: 9401, timeout: 30_000, connectionRetryCount: 7, waitInterval: 250 }),
      );
      expect(cdpBridgeCtor).toHaveBeenCalledWith(
        expect.objectContaining({ port: 9402, timeout: 5_000, connectionRetryCount: 2, waitInterval: 250 }),
      );
    });

    it("should open each instance's dev server and install the browser-mode API on instances and root", async () => {
      const instanceA = { url: vi.fn() } as unknown as WebdriverIO.Browser;
      const instanceB = { url: vi.fn() } as unknown as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      // The debuggerAddress would make a native-mode instance attach
      const browserModeCap = (port: number, devServerUrl: string) => ({
        ...nativeCap(port),
        'wdio:electrobunServiceOptions': { mode: 'browser', devServerUrl },
      });
      const caps = {
        browserA: { capabilities: browserModeCap(9411, 'http://localhost:3000') },
        browserB: { capabilities: browserModeCap(9412, 'http://localhost:3001') },
      };
      const service = new ElectrobunWorkerService({}, caps);

      await service.before(caps, [], mrBrowser);

      expect(cdpBridgeCtor).not.toHaveBeenCalled();
      expect(instanceA.url).toHaveBeenCalledWith('http://localhost:3000');
      expect(instanceB.url).toHaveBeenCalledWith('http://localhost:3001');
      for (const target of [instanceA, instanceB, mrBrowser]) {
        const api = (target as unknown as Installed).electrobun;
        expect(api).toBeDefined();
        await expect(api.execute(() => 1)).rejects.toThrow(
          'browser.electrobun.execute() is not supported in browser mode. Use browser.execute() for frontend code.',
        );
      }
    });
  });

  describe('onReload()', () => {
    const restores = () => sendMock.mock.calls.filter(([, { expression }]) => expression === restoreScript);
    const restoreScript = buildRestoreScript('api.fetchData');

    it('should move the new session back to the active window and restore the mocks, which the app keeps', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);
      const { electrobun } = browser as unknown as Installed;
      await electrobun.mock('api.fetchData');
      await browser.switchToWindow('win-blank');
      Object.assign(browser, { sessionId: 'new' });

      await service.onReload('abc', 'new');

      expect(await browser.getWindowHandle()).toBe('win-main');
      expect(restores()).toHaveLength(1);
      expect(electrobun.isMockFunction('api.fetchData')).toBe(false);
    });

    it("should restore only the reloaded instance's mocks", async () => {
      const instanceA = makeBrowser();
      const instanceB = makeBrowser();
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = { browserA: { capabilities: nativeCap(9411) }, browserB: { capabilities: nativeCap(9412) } };
      const service = new ElectrobunWorkerService({}, {});
      await service.before(caps, [], mrBrowser);
      const [apiA, apiB] = [instanceA, instanceB].map((instance) => (instance as unknown as Installed).electrobun);
      await apiA.mock('api.fetchData');
      await apiB.mock('api.fetchData');
      Object.assign(instanceA, { sessionId: 'new' });

      await service.onReload('abc', 'new');

      expect(apiA.isMockFunction('api.fetchData')).toBe(false);
      expect(apiB.isMockFunction('api.fetchData')).toBe(true);
    });
  });

  describe('beforeTest mock options', () => {
    async function spyOnLifecycle(electrobun: ElectrobunServiceAPI, target: string) {
      const mock = await electrobun.mock(target);
      return {
        mockClear: vi.spyOn(mock, 'mockClear').mockResolvedValue(mock),
        mockReset: vi.spyOn(mock, 'mockReset').mockResolvedValue(mock),
        mockRestore: vi.spyOn(mock, 'mockRestore').mockResolvedValue(mock),
      };
    }

    function optionsCap(port: number, options: ElectrobunServiceOptions): Record<string, unknown> {
      return { ...nativeCap(port), 'wdio:electrobunServiceOptions': options };
    }

    async function setUpMultiremote(
      serviceOptions: ElectrobunServiceOptions,
      instanceOptions: { browserA?: ElectrobunServiceOptions; browserB?: ElectrobunServiceOptions },
    ) {
      const instanceA = {} as WebdriverIO.Browser;
      const instanceB = {} as WebdriverIO.Browser;
      const mrBrowser = {
        isMultiremote: true,
        instances: ['browserA', 'browserB'],
        getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
      } as unknown as WebdriverIO.MultiRemoteBrowser;
      const caps = {
        browserA: { capabilities: optionsCap(9381, instanceOptions.browserA ?? {}) },
        browserB: { capabilities: optionsCap(9382, instanceOptions.browserB ?? {}) },
      };
      const service = new ElectrobunWorkerService(serviceOptions, caps);
      await service.before(caps, [], mrBrowser);
      return {
        service,
        mockA: await spyOnLifecycle((instanceA as unknown as Installed).electrobun, 'api.a'),
        mockB: await spyOnLifecycle((instanceB as unknown as Installed).electrobun, 'api.b'),
      };
    }

    it('should run each enabled service-level option on the mocks before each test', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({ clearMocks: true, restoreMocks: true }, {});
      await service.before(nativeCap(), [], browser);
      const mock = await spyOnLifecycle((browser as unknown as Installed).electrobun, 'api.fetchData');

      await service.beforeTest();

      expect(mock.mockClear).toHaveBeenCalledOnce();
      expect(mock.mockReset).not.toHaveBeenCalled();
      expect(mock.mockRestore).toHaveBeenCalledOnce();
    });

    it('should leave the mocks alone when no option is set', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(nativeCap(), [], browser);
      const mock = await spyOnLifecycle((browser as unknown as Installed).electrobun, 'api.fetchData');

      await service.beforeTest();

      expect(mock.mockClear).not.toHaveBeenCalled();
      expect(mock.mockReset).not.toHaveBeenCalled();
      expect(mock.mockRestore).not.toHaveBeenCalled();
    });

    it('should read the options from the capability', async () => {
      const browser = makeBrowser();
      const cap = optionsCap(9333, { resetMocks: true });
      const service = new ElectrobunWorkerService({}, cap);
      await service.before(cap, [], browser);
      const mock = await spyOnLifecycle((browser as unknown as Installed).electrobun, 'api.fetchData');

      await service.beforeTest();

      expect(mock.mockReset).toHaveBeenCalledOnce();
    });

    it('should do nothing in browser mode', async () => {
      const service = new ElectrobunWorkerService(
        { mode: 'browser', devServerUrl: 'http://localhost:3000', restoreMocks: true },
        {},
      );
      await service.before({}, [], makeBrowser());

      await expect(service.beforeTest()).resolves.toBeUndefined();
    });

    it('should run every enabled option when an earlier one fails', async () => {
      const browser = makeBrowser();
      const service = new ElectrobunWorkerService({ clearMocks: true, restoreMocks: true }, {});
      await service.before(nativeCap(), [], browser);
      const mock = await spyOnLifecycle((browser as unknown as Installed).electrobun, 'api.fetchData');
      mock.mockClear.mockRejectedValueOnce(new Error('app gone'));

      await expect(service.beforeTest()).rejects.toMatchObject({
        message: 'mockClear failed: api.fetchData: app gone',
      });
      expect(mock.mockRestore).toHaveBeenCalledOnce();
    });

    describe('in multiremote', () => {
      it("should apply an instance's own option to that instance's mocks only", async () => {
        const { service, mockA, mockB } = await setUpMultiremote({}, { browserA: { restoreMocks: true } });

        await service.beforeTest();

        expect(mockA.mockRestore).toHaveBeenCalledOnce();
        expect(mockB.mockRestore).not.toHaveBeenCalled();
      });

      it("should let an instance's false override the service-level true", async () => {
        const { service, mockA, mockB } = await setUpMultiremote(
          { clearMocks: true },
          { browserB: { clearMocks: false } },
        );

        await service.beforeTest();

        expect(mockA.mockClear).toHaveBeenCalledOnce();
        expect(mockB.mockClear).not.toHaveBeenCalled();
      });

      it('should finish the other instances before naming the one that failed', async () => {
        const { service, mockA, mockB } = await setUpMultiremote({ resetMocks: true }, {});
        mockA.mockReset.mockRejectedValueOnce(new Error('app gone'));

        await expect(service.beforeTest()).rejects.toMatchObject({
          message: 'resetAllMocks failed on browserA: mockReset failed: api.a: app gone',
        });
        expect(mockB.mockReset).toHaveBeenCalledOnce();
      });

      it('should report every instance that failed', async () => {
        const { service, mockA, mockB } = await setUpMultiremote({ resetMocks: true }, {});
        mockA.mockReset.mockRejectedValueOnce(new Error('a gone'));
        mockB.mockReset.mockRejectedValueOnce(new Error('b gone'));

        await expect(service.beforeTest()).rejects.toMatchObject({
          message:
            'resetAllMocks failed on browserA: mockReset failed: api.a: a gone; ' +
            'browserB: mockReset failed: api.b: b gone',
          errors: [{ message: 'mockReset failed: api.a: a gone' }, { message: 'mockReset failed: api.b: b gone' }],
        });
      });
    });
  });

  describe('W3C (WebKitGTK) mode', () => {
    const w3cCap = { 'webkitgtk:browserOptions': { binary: '/app/bin/launcher', args: ['--automation'] } };

    let poster: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      poster = vi.fn().mockResolvedValue({ value: { ok: true, value: undefined } });
      vi.mocked(createWebDriverEvalBridge).mockImplementation(() => new WebDriverEvalBridge(poster));
    });

    function makeW3CBrowser(): WebdriverIO.Browser & { execute: ReturnType<typeof vi.fn> } {
      return {
        isMultiremote: false,
        sessionId: 'w3c',
        options: { protocol: 'http', hostname: '127.0.0.1', port: 9333 },
        execute: vi.fn().mockResolvedValue([]),
        overwriteCommand: vi.fn(),
        getWindowHandle: vi.fn().mockResolvedValue('h0'),
        getWindowHandles: vi.fn().mockResolvedValue(['h0', 'h1']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser & { execute: ReturnType<typeof vi.fn> };
    }

    it('should install browser.electrobun over W3C without a CDP bridge', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({}, {});

      await service.before(w3cCap, [], browser);

      expect(cdpBridgeCtor).not.toHaveBeenCalled();
      const { electrobun } = browser as unknown as Installed;
      expect(electrobun).toBeDefined();
      for (const name of ['execute', 'mock', 'switchWindow', 'listWindows', 'clearAllMocks']) {
        expect(typeof (electrobun as unknown as Record<string, unknown>)[name]).toBe('function');
      }
    });

    it('should run execute over the raw /execute/async poster (W3C eval channel)', async () => {
      const browser = makeW3CBrowser();
      poster.mockResolvedValue({ value: { ok: true, value: 7 } });
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      const result = await (browser as unknown as Installed).electrobun.execute(() => 7);

      expect(result).toBe(7);
      expect(poster).toHaveBeenCalled();
    });

    it("should turn DOM nodes in the result into the session's element references", async () => {
      const browser = makeW3CBrowser();
      poster.mockImplementation(async (script: string) => {
        const mark = /__wdio_node_[0-9a-f]{32}__/.exec(script)?.[0] as string;
        return { value: { ok: true, value: { [mark]: 1, value: [{ [mark]: 0 }] } } };
      });
      const ref = { 'element-6066-11e4-a52e-4f735466cecf': 'node-1' };
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);
      browser.execute.mockResolvedValueOnce([ref]);

      const result = await (browser as unknown as Installed).electrobun.execute('return [document.body]');

      expect(result).toEqual([ref]);
      expect(browser.execute).toHaveBeenLastCalledWith(
        expect.stringContaining('delete window[arguments[0]]'),
        expect.stringMatching(/^__wdio_electrobun_nodes_[0-9a-f]{32}$/),
      );
    });

    it('should surface a page-level error message from execute', async () => {
      const browser = makeW3CBrowser();
      poster.mockResolvedValue({ value: { ok: false, error: 'Test error from execute' } });
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      await expect((browser as unknown as Installed).electrobun.execute(() => 1)).rejects.toThrow(
        /Test error from execute/,
      );
    });

    it('should list and switch windows via W3C handles', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      const windows = await (browser as unknown as Installed).electrobun.listWindows();
      expect(windows).toEqual(['main', 'window-1']);

      await (browser as unknown as Installed).electrobun.switchWindow('window-1');
      expect(browser.switchToWindow).toHaveBeenCalledWith('h1');
    });

    it('should reject switchWindow for an unrecognised label (not silently target main)', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      await expect((browser as unknown as Installed).electrobun.switchWindow('typo')).rejects.toThrow(
        /unrecognised window label/,
      );
      expect(browser.switchToWindow).not.toHaveBeenCalled();
    });

    it('should preserve undefined from execute (WebDriver would surface it as null)', async () => {
      const browser = makeW3CBrowser();
      poster.mockResolvedValue({ value: { ok: true, undef: true } });
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      const result = await (browser as unknown as Installed).electrobun.execute(() => undefined);
      expect(result).toBeUndefined();
    });

    it('should warn once that captureBackendLogs has no effect on Linux', async () => {
      logSpies.warn.mockClear();
      const service = new ElectrobunWorkerService({ captureBackendLogs: true }, {});

      await service.before(w3cCap, [], makeW3CBrowser());
      await service.before(w3cCap, [], makeW3CBrowser());

      const warnings = logSpies.warn.mock.calls.filter(([msg]) => String(msg).includes('captureBackendLogs'));
      expect(warnings).toHaveLength(1);
    });

    it('should not install the console shim without captureFrontendLogs', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      const installed = browser.execute.mock.calls.some((c) => String(c[0]).includes('__WDIO_ELECTROBUN_LOGS__'));
      expect(installed).toBe(false);
    });

    it('should install the console shim with captureFrontendLogs and drain it on teardown', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({ captureFrontendLogs: true }, {});
      await service.before(w3cCap, [], browser);

      const installed = browser.execute.mock.calls.some((c) => String(c[0]).includes('__WDIO_ELECTROBUN_LOGS__'));
      expect(installed).toBe(true);

      // Teardown must drain a populated buffer (not the empty default), so the buffer→logger path
      // actually runs; the emission itself is asserted in webdriverEval.spec.
      browser.execute.mockResolvedValueOnce([{ level: 'warn', args: ['from teardown'] }]);
      const callsBefore = browser.execute.mock.calls.length;
      await service.after();

      const drainCall = browser.execute.mock.calls.slice(callsBefore).find((c) => String(c[0]).includes('return l'));
      expect(drainCall).toBeDefined();
    });

    it('should reap the WebKitGTK app tree on Linux teardown (unblocks deleteSession)', async () => {
      mockPlatform('linux');
      try {
        const browser = makeW3CBrowser();
        const cap = {
          'webkitgtk:browserOptions': {
            binary: '/home/runner/build/WDIOElectrobunE2E-dev/bin/launcher',
            args: ['--automation'],
          },
        };
        const service = new ElectrobunWorkerService({}, {});
        await service.before(cap, [], browser);
        execFileSyncMock.mockClear();

        await service.after();

        expect(execFileSyncMock).toHaveBeenCalledWith(
          'pkill',
          ['-9', '-f', '^/home/runner/build/WDIOElectrobunE2E-dev/'],
          expect.anything(),
        );
      } finally {
        restorePlatform();
      }
    });

    it('should still reap the WebKitGTK app tree when the console drain hangs', async () => {
      mockPlatform('linux');
      try {
        const browser = makeW3CBrowser();
        const cap = {
          'webkitgtk:browserOptions': {
            binary: '/home/runner/build/WDIOElectrobunE2E-dev/bin/launcher',
            args: ['--automation'],
          },
        };
        const service = new ElectrobunWorkerService({ captureFrontendLogs: true }, {});
        await service.before(cap, [], browser);
        execFileSyncMock.mockClear();
        browser.execute.mockReturnValueOnce(new Promise(() => {}));

        vi.useFakeTimers();
        try {
          const pending = service.after();
          await vi.advanceTimersByTimeAsync(DEFAULT_TEARDOWN_TIMEOUT_MS);
          await pending;
        } finally {
          vi.useRealTimers();
        }

        expect(execFileSyncMock).toHaveBeenCalledWith(
          'pkill',
          ['-9', '-f', '^/home/runner/build/WDIOElectrobunE2E-dev/'],
          expect.anything(),
        );
      } finally {
        restorePlatform();
      }
    });

    it('should reap each instance clone independently on a Linux/W3C multiremote teardown', async () => {
      const originalPlatform = process.platform;
      Object.defineProperty(process, 'platform', { value: 'linux', configurable: true });
      try {
        const instanceA = makeW3CBrowser();
        const instanceB = makeW3CBrowser();
        const mrBrowser = {
          isMultiremote: true,
          instances: ['browserA', 'browserB'],
          getInstance: (name: string) => (name === 'browserA' ? instanceA : instanceB),
        } as unknown as WebdriverIO.MultiRemoteBrowser;
        const caps = {
          browserA: { capabilities: { 'webkitgtk:browserOptions': { binary: '/tmp/clone-a/Demo/bin/launcher' } } },
          browserB: { capabilities: { 'webkitgtk:browserOptions': { binary: '/tmp/clone-b/Demo/bin/launcher' } } },
        };
        const service = new ElectrobunWorkerService({}, {});
        await service.before(caps, [], mrBrowser);
        execFileSyncMock.mockClear();

        await service.after();

        expect(execFileSyncMock).toHaveBeenCalledWith('pkill', ['-9', '-f', '^/tmp/clone-a/Demo/'], expect.anything());
        expect(execFileSyncMock).toHaveBeenCalledWith('pkill', ['-9', '-f', '^/tmp/clone-b/Demo/'], expect.anything());
      } finally {
        Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
      }
    });

    it('should read the console and stop the app before reloadSession() deletes the session', async () => {
      mockPlatform('linux');
      try {
        const browser = makeW3CBrowser();
        const cap = { 'webkitgtk:browserOptions': { binary: '/tmp/clone-a/Demo/bin/launcher' } };
        const service = new ElectrobunWorkerService({ captureFrontendLogs: true }, {});
        await service.before(cap, [], browser);
        execFileSyncMock.mockClear();
        browser.execute.mockClear();
        const [name, reload] = vi.mocked(browser.overwriteCommand).mock.calls[0] as unknown as [
          string,
          (original: () => Promise<string>) => Promise<string>,
        ];
        const original = vi.fn().mockResolvedValue('new');

        expect(name).toBe('reloadSession');
        await expect(reload(original)).resolves.toBe('new');

        expect(browser.execute).toHaveBeenCalledWith(expect.stringContaining('return l'));
        expect(execFileSyncMock).toHaveBeenCalledWith('pkill', ['-9', '-f', '^/tmp/clone-a/Demo/'], expect.anything());
        const [drained, stopped, reloaded] = [browser.execute, execFileSyncMock, original].map(
          ({ mock }) => mock.invocationCallOrder[0],
        );
        expect(drained).toBeLessThan(stopped);
        expect(stopped).toBeLessThan(reloaded);
      } finally {
        restorePlatform();
      }
    });

    it('should drop the old mocks and capture the console again after a reload, which restarts the app', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({ captureFrontendLogs: true }, {});
      await service.before(w3cCap, [], browser);
      const { electrobun } = browser as unknown as Installed;
      await electrobun.mock('api.fetchData');
      browser.execute.mockClear();
      poster.mockClear();
      Object.assign(browser, { sessionId: 'new' });

      await service.onReload('w3c', 'new');

      expect(electrobun.isMockFunction('api.fetchData')).toBe(false);
      expect(poster).not.toHaveBeenCalled();
      expect(browser.execute).toHaveBeenCalledWith(expect.stringContaining('__WDIO_ELECTROBUN_LOGS_INSTALLED__'));
    });

    it('should escape regex metacharacters in the reap pattern (no pkill injection)', async () => {
      mockPlatform('linux');
      try {
        const browser = makeW3CBrowser();
        const cap = {
          'webkitgtk:browserOptions': { binary: '/home/runner/b/My.App+v2/bin/launcher', args: ['--automation'] },
        };
        const service = new ElectrobunWorkerService({}, {});
        await service.before(cap, [], browser);
        execFileSyncMock.mockClear();

        await service.after();

        expect(execFileSyncMock).toHaveBeenCalledWith(
          'pkill',
          ['-9', '-f', '^/home/runner/b/My\\.App\\+v2/'],
          expect.anything(),
        );
      } finally {
        restorePlatform();
      }
    });

    it('should NOT reap for a too-generic bundle path (safety guard)', async () => {
      mockPlatform('linux');
      try {
        const browser = makeW3CBrowser();
        const service = new ElectrobunWorkerService({}, {});
        await service.before(w3cCap, [], browser);
        execFileSyncMock.mockClear();

        await service.after();

        expect(execFileSyncMock).not.toHaveBeenCalled();
      } finally {
        restorePlatform();
      }
    });

    it('should create a mock over the W3C eval channel', async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({}, {});
      await service.before(w3cCap, [], browser);

      const mock = await (browser as unknown as Installed).electrobun.mock('api.fetchData');

      expect(mock).toBeDefined();
      expect(poster).toHaveBeenCalled();
      expect(cdpBridgeCtor).not.toHaveBeenCalled();
    });

    it("should apply the mock options to a W3C instance's mocks before each test", async () => {
      const browser = makeW3CBrowser();
      const service = new ElectrobunWorkerService({ clearMocks: true }, {});
      await service.before(w3cCap, [], browser);
      const mock = await (browser as unknown as Installed).electrobun.mock('api.fetchData');
      const mockClear = vi.spyOn(mock, 'mockClear').mockResolvedValue(mock);

      await service.beforeTest();

      expect(mockClear).toHaveBeenCalledOnce();
    });
  });
});
