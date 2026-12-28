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

import { VM_SERVICE_PREWARM_RETRIES } from '../src/constants.js';
import FlutterWorkerService from '../src/service.js';
import type { FlutterCapabilities } from '../src/types.js';

const cap = { platformName: 'Android' } as FlutterCapabilities;

describe('FlutterWorkerService', () => {
  describe('before', () => {
    it('should make browser.flutter throw in a multiremote run', async () => {
      const instance = {} as WebdriverIO.Browser;
      const root = { isMultiremote: true, instances: ['phoneA'], getInstance: () => instance };
      const browser = root as unknown as WebdriverIO.Browser;

      await new FlutterWorkerService({}, cap).before(cap, [], browser);

      expect(() => browser.flutter).toThrow("doesn't support multiremote yet");
      expect(() => instance.flutter).toThrow("doesn't support multiremote yet");
    });

    it('should install browser.flutter', async () => {
      const browser = {} as WebdriverIO.Browser & { flutter?: Record<string, unknown> };
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      expect(typeof browser.flutter?.execute).toBe('function');
      expect(typeof browser.flutter?.mock).toBe('function');
      expect(typeof browser.flutter?.triggerDeeplink).toBe('function');
      expect(typeof browser.flutter?.switchContext).toBe('function');
    });

    it('should use the appium:dartVmServicePort capability as the VM service port', async () => {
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

    it('should prefer the vmServicePort option to the appium:dartVmServicePort capability', async () => {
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
      expect(discoverVmServiceUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ pinnedPort: 9999 }),
      );
    });

    it('should look up the VM service URL before any command', async () => {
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

    it('should look up the VM service URL with the short retry budget', async () => {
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
  });

  describe('browser.flutter', () => {
    it('should run a handler through the VM service and return its value', async () => {
      const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      expect(await browser.flutter?.execute('isFlutter')).toBe(true);
    });

    it('should create, recognise and clear a mock', async () => {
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

    it('should emit an event through the VM service', async () => {
      const browser = {} as WebdriverIO.Browser & {
        flutter?: { emitEvent: (n: string, p?: unknown) => Promise<void> };
      };
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      await expect(browser.flutter?.emitEvent('ev', { a: 1 })).resolves.toBeUndefined();
    });

    it('should return element handles from byValueKey and byText', async () => {
      const browser = {} as WebdriverIO.Browser & {
        flutter?: { byValueKey: (k: string) => { tap: unknown }; byText: (t: string) => { getText: unknown } };
      };
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      expect(typeof browser.flutter?.byValueKey('k').tap).toBe('function');
      expect(typeof browser.flutter?.byText('t').getText).toBe('function');
    });
  });

  describe('VM service connection', () => {
    it('should reuse the existing connection across calls', async () => {
      const browser = {} as WebdriverIO.Browser & { flutter?: { execute: (s: string) => Promise<unknown> } };
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      await browser.flutter?.execute('a');
      await expect(browser.flutter?.execute('b')).resolves.toBe(true);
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

    it('should rediscover the URL and retry within one call when the cached one is stale', async () => {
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

    it("should name each caller's command when a shared connection fails", async () => {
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

    it('should mention --disable-service-auth-codes when a pinned port fails to connect', async () => {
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

  describe('beforeTest', () => {
    it('should do nothing when not connected', async () => {
      const browser = {} as WebdriverIO.Browser;
      const service = new FlutterWorkerService({ clearMocks: true }, cap);
      await service.before(cap, [], browser);
      await expect(service.beforeTest()).resolves.toBeUndefined();
    });

    it('should run the mock lifecycle when connected', async () => {
      const browser = {} as WebdriverIO.Browser & { flutter?: { mock: (t: string) => Promise<unknown> } };
      const service = new FlutterWorkerService({ clearMocks: true, resetMocks: true, restoreMocks: true }, cap);
      await service.before(cap, [], browser);
      await browser.flutter?.mock('Svc.m');
      await expect(service.beforeTest()).resolves.toBeUndefined();
    });

    it.each([
      [{ clearMocks: true }, 'mockClear'],
      [{ clearMocks: true, resetMocks: true }, 'mockReset'],
      [{ clearMocks: true, restoreMocks: true }, 'mockRestore'],
      [{ resetMocks: true, restoreMocks: true }, 'mockRestore'],
      [{ clearMocks: true, resetMocks: true, restoreMocks: true }, 'mockRestore'],
    ] as const)('should run only the widest pass for %o', async (options, expected) => {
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

      await service.beforeTest();

      for (const [op, spy] of Object.entries(spies)) {
        expect(spy).toHaveBeenCalledTimes(op === expected ? 1 : 0);
      }
    });
  });

  describe('afterTest', () => {
    it('should forward device logs when captureBackendLogs is set', async () => {
      const getLogs = vi.fn().mockResolvedValue([{ message: 'x', level: 'INFO', timestamp: 1 }]);
      const browser = { getLogs, getContext: async () => 'NATIVE_APP' } as unknown as WebdriverIO.Browser;
      const service = new FlutterWorkerService({ captureBackendLogs: true }, cap);
      await service.before(cap, [], browser);
      await service.afterTest();
      expect(getLogs).toHaveBeenCalledWith('logcat');
    });

    it('should read device logs outside the FLUTTER context, then return to it', async () => {
      let context = 'FLUTTER';
      const contextsRead: string[] = [];
      const browser = {
        getContext: async () => context,
        switchContext: async (next: string) => {
          context = next;
        },
        getLogs: async () => {
          contextsRead.push(context);
          return [];
        },
      } as unknown as WebdriverIO.Browser;
      const service = new FlutterWorkerService({ captureBackendLogs: true }, cap);
      await service.before(cap, [], browser);

      await service.afterTest();

      expect(contextsRead).toEqual(['NATIVE_APP']);
      expect(context).toBe('FLUTTER');
    });
  });

  describe('after', () => {
    it('should tear down without throwing', async () => {
      const browser = {} as WebdriverIO.Browser;
      const service = new FlutterWorkerService({}, cap);
      await service.before(cap, [], browser);
      await expect(service.after()).resolves.toBeUndefined();
    });
  });
});
