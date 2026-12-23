import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/vmServiceDiscovery.js', () => ({
  discoverVmServiceUrl: vi.fn().mockResolvedValue('ws://host/ws'),
}));

const fakeClient = () => ({
  connected: true,
  connect: vi.fn().mockResolvedValue(undefined),
  close: vi.fn().mockResolvedValue(undefined),
  resolveRootLibrary: vi.fn().mockResolvedValue({ isolateId: 'i', rootLibraryId: 'r' }),
  evaluate: vi.fn().mockResolvedValue({ kind: 'Bool', valueAsString: 'true' }),
  getMainIsolateId: vi.fn().mockResolvedValue('i'),
  // execute → ext.wdio.invoke expects a {found, value} envelope; the mock/emit extensions ignore it.
  callServiceExtension: vi
    .fn()
    .mockImplementation((method: string) =>
      Promise.resolve(method === 'ext.wdio.invoke' ? { found: true, value: true } : { ok: true }),
    ),
});
vi.mock('../src/vmService.js', () => ({
  VmServiceClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, fakeClient());
  }),
}));
vi.mock('@wdio/native-mobile-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wdio/native-mobile-core')>();
  return {
    ...actual,
    collectDeviceLogs: vi.fn((...args: Parameters<typeof actual.collectDeviceLogs>) =>
      actual.collectDeviceLogs(...args),
    ),
  };
});

import { VM_SERVICE_PREWARM_RETRIES } from '../src/constants.js';
import FlutterWorkerService from '../src/service.js';
import type { FlutterCapabilities } from '../src/types.js';

const cap = { platformName: 'Android' } as FlutterCapabilities;

describe('FlutterWorkerService', () => {
  it('should install browser.flutter in before()', async () => {
    const browser = {} as WebdriverIO.Browser & { flutter?: Record<string, unknown> };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    expect(typeof browser.flutter?.execute).toBe('function');
    expect(typeof browser.flutter?.mock).toBe('function');
    expect(typeof browser.flutter?.triggerDeeplink).toBe('function');
    expect(typeof browser.flutter?.switchContext).toBe('function');
  });

  it('execute should invoke a handler via the VM Service and return its value', async () => {
    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    expect(await browser.flutter?.execute('isFlutter')).toBe(true);
  });

  it('after() should tear down without throwing', async () => {
    const browser = {} as WebdriverIO.Browser;
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await expect(service.after()).resolves.toBeUndefined();
  });

  it('should reuse the existing connection across calls', async () => {
    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await browser.flutter?.execute('a');
    await expect(browser.flutter?.execute('b')).resolves.toBe(true);
  });

  it('mock + isMockFunction + clearAllMocks should work end-to-end', async () => {
    const browser = {} as WebdriverIO.Browser & {
      flutter?: {
        mock: (t: string) => Promise<unknown>;
        isMockFunction: (t: unknown) => boolean;
        clearAllMocks: () => Promise<void>;
      };
    };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await browser.flutter?.mock('Svc.m');
    expect(browser.flutter?.isMockFunction('Svc.m')).toBe(true);
    await expect(browser.flutter?.clearAllMocks()).resolves.toBeUndefined();
  });

  it('afterTest should be a no-op when not connected', async () => {
    const browser = {} as WebdriverIO.Browser;
    const service = new FlutterWorkerService({ clearMocks: true }, cap);
    await service.before(cap, [], browser);
    await expect(service.afterTest()).resolves.toBeUndefined();
  });

  it('afterTest should run the mock lifecycle when connected', async () => {
    const browser = {} as WebdriverIO.Browser & { flutter?: { mock: (t: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({ clearMocks: true, resetMocks: true, restoreMocks: true }, cap);
    await service.before(cap, [], browser);
    await browser.flutter?.mock('Svc.m');
    await expect(service.afterTest()).resolves.toBeUndefined();
  });

  it('afterTest should still clear mocks when device-log forwarding throws', async () => {
    const { collectDeviceLogs } = await import('@wdio/native-mobile-core');
    vi.mocked(collectDeviceLogs).mockRejectedValueOnce(new Error('logcat failed'));
    type Ops = Record<'mockClear' | 'mockReset' | 'mockRestore', () => Promise<unknown>>;
    const browser = {} as WebdriverIO.Browser & { flutter: { mock: (t: string) => Promise<Ops> } };
    const service = new FlutterWorkerService({ clearMocks: true, captureBackendLogs: true }, cap);
    await service.before(cap, [], browser);
    const mock = await browser.flutter.mock('Svc.m');
    const clearSpy = vi.spyOn(mock, 'mockClear');

    await expect(service.afterTest()).rejects.toThrow('logcat failed');

    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ clearMocks: true }, 'mockClear'],
    [{ clearMocks: true, resetMocks: true }, 'mockReset'],
    [{ clearMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ resetMocks: true, restoreMocks: true }, 'mockRestore'],
    [{ clearMocks: true, resetMocks: true, restoreMocks: true }, 'mockRestore'],
  ] as const)('afterTest should run only the widest pass for %o', async (options, expected) => {
    type Ops = Record<'mockClear' | 'mockReset' | 'mockRestore', () => Promise<unknown>>;
    const browser = {} as WebdriverIO.Browser & { flutter: { mock: (t: string) => Promise<Ops> } };
    const service = new FlutterWorkerService(options, cap);
    await service.before(cap, [], browser);
    const mock = await browser.flutter.mock('Svc.m');
    const spies = {
      mockClear: vi.spyOn(mock, 'mockClear'),
      mockReset: vi.spyOn(mock, 'mockReset'),
      mockRestore: vi.spyOn(mock, 'mockRestore'),
    };

    await service.afterTest();

    for (const [op, spy] of Object.entries(spies)) {
      expect(spy).toHaveBeenCalledTimes(op === expected ? 1 : 0);
    }
  });

  it('should open only one connection for concurrent ops (single-flight guard)', async () => {
    const { VmServiceClient } = (await import('../src/vmService.js')) as unknown as {
      VmServiceClient: { mock: { calls: unknown[] }; mockClear: () => void };
    };
    VmServiceClient.mockClear();
    const browser = {} as WebdriverIO.Browser & {
      flutter?: { execute: (s: string) => Promise<unknown>; mock: (t: string) => Promise<unknown> };
    };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await Promise.all([browser.flutter?.execute('a'), browser.flutter?.mock('Svc.m')]);
    expect(VmServiceClient.mock.calls.length).toBe(1);
  });

  it('rediscovers and retries within one call when the cached URL is stale (app relaunch)', async () => {
    const { VmServiceClient } = (await import('../src/vmService.js')) as unknown as {
      VmServiceClient: ReturnType<typeof vi.fn>;
    };
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockClear();
    let firstClient: Record<string, unknown> | undefined;
    // mockImplementationOnce queues these in order then falls back to the default impl — no leak.
    VmServiceClient.mockImplementationOnce(function (this: Record<string, unknown>) {
      Object.assign(this, fakeClient());
      firstClient = this; // capture so we can simulate a passive drop below
    })
      .mockImplementationOnce(function (this: Record<string, unknown>) {
        // The reconnect attempt against the STALE cached URL: connect rejects.
        Object.assign(this, fakeClient());
        this.connected = false;
        this.connect = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      })
      .mockImplementationOnce(function (this: Record<string, unknown>) {
        Object.assign(this, fakeClient()); // post-rediscovery: connects fine
      });

    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await browser.flutter?.execute('a'); // discover + connect; URL cached
    (firstClient as Record<string, unknown>).connected = false; // app killed + relaunched
    // The next command tries the cached URL (fails), rediscovers, retries — and SUCCEEDS in-call.
    await expect(browser.flutter?.execute('b')).resolves.toBe(true);
    expect(discoverVmServiceUrl).toHaveBeenCalledTimes(2); // initial + rediscovery
  });

  it('afterTest should forward device logs when captureBackendLogs is set', async () => {
    const getLogs = vi.fn().mockResolvedValue([{ message: 'x', level: 'INFO', timestamp: 1 }]);
    const browser = { getLogs } as unknown as WebdriverIO.Browser;
    const service = new FlutterWorkerService({ captureBackendLogs: true }, cap);
    await service.before(cap, [], browser);
    await service.afterTest();
    expect(getLogs).toHaveBeenCalledWith('logcat');
  });

  it('emitEvent should drive the VM Service', async () => {
    const browser = {} as WebdriverIO.Browser & { flutter?: { emitEvent: (n: string, p?: unknown) => Promise<void> } };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    await expect(browser.flutter?.emitEvent('ev', { a: 1 })).resolves.toBeUndefined();
  });

  it('byValueKey / byText should return element handles', async () => {
    const browser = {} as WebdriverIO.Browser & {
      flutter?: { byValueKey: (k: string) => { tap: unknown }; byText: (t: string) => { getText: unknown } };
    };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    expect(typeof browser.flutter?.byValueKey('k').tap).toBe('function');
    expect(typeof browser.flutter?.byText('t').getText).toBe('function');
  });

  it('attributes a shared connect failure to each caller command, not just the single-flight winner', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    // Make discovery fail throughout — before()'s best-effort pre-warm scrape also calls it, so a
    // single mockRejectedValueOnce would be consumed there; persist it, then restore for later tests.
    discoverVmServiceUrl.mockRejectedValue(new Error('no vm service'));
    const browser = {} as WebdriverIO.Browser & {
      flutter?: { execute: (s: string) => Promise<unknown>; mock: (t: string) => Promise<unknown> };
    };
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser); // pre-warm scrape rejects → swallowed (best-effort)
    const [exec, mck] = await Promise.allSettled([browser.flutter?.execute('a'), browser.flutter?.mock('M')]);
    expect((exec as PromiseRejectedResult).reason.message).toContain('browser.flutter.execute');
    expect((mck as PromiseRejectedResult).reason.message).toContain('browser.flutter.mock');
    discoverVmServiceUrl.mockResolvedValue('ws://host/ws'); // restore for subsequent tests
  });

  it('uses the appium:dartVmServicePort capability as the discovery fast-path port', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockClear();
    const capWithPort = {
      platformName: 'Android',
      'appium:dartVmServicePort': 12345,
    } as unknown as FlutterCapabilities;
    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({}, capWithPort);
    await service.before(capWithPort, [], browser);
    await browser.flutter?.execute('a');
    expect(discoverVmServiceUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ pinnedPort: 12345 }),
    );
  });

  it('prefers the service-option vmServicePort over the appium:dartVmServicePort capability', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockClear();
    const capWithPort = {
      platformName: 'Android',
      'appium:dartVmServicePort': 12345,
    } as unknown as FlutterCapabilities;
    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({ vmServicePort: 9999 }, capWithPort);
    await service.before(capWithPort, [], browser);
    await browser.flutter?.execute('a');
    expect(discoverVmServiceUrl).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ pinnedPort: 9999 }));
  });

  it('pre-warms the VM service URL in before() (eager discovery, before any command)', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockClear();
    const browser = {} as WebdriverIO.Browser;
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    // The scrape runs at session start — while the "listening on …" line is still in the log
    // buffer — not lazily on the first execute/mock (by when it has scrolled out).
    expect(discoverVmServiceUrl).toHaveBeenCalledTimes(1);
  });

  it('pre-warm uses the short discovery budget, not the full scrape (cannot block worker setup)', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockClear();
    const browser = {} as WebdriverIO.Browser;
    const service = new FlutterWorkerService({}, cap);
    await service.before(cap, [], browser);
    // A release build / unpinned pre-getVMServiceUrl run would otherwise burn the full ~60s scrape here.
    expect(discoverVmServiceUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ retries: VM_SERVICE_PREWARM_RETRIES }),
    );
  });

  it('hints at --disable-service-auth-codes in the connect failure when a VM-service port is pinned', async () => {
    const { discoverVmServiceUrl } = (await import('../src/vmServiceDiscovery.js')) as unknown as {
      discoverVmServiceUrl: ReturnType<typeof vi.fn>;
    };
    discoverVmServiceUrl.mockRejectedValue(new Error('no vm service'));
    const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
    const service = new FlutterWorkerService({ vmServicePort: 12345 }, cap);
    await service.before(cap, [], browser); // pre-warm rejects → swallowed (best-effort)
    await expect(browser.flutter?.execute('a')).rejects.toThrow(/--disable-service-auth-codes/);
    discoverVmServiceUrl.mockResolvedValue('ws://host/ws'); // restore for any later tests
  });
});
