import { DEFAULT_TEARDOWN_TIMEOUT_MS, PROCESS_TEARDOWN_TIMEOUT_MS } from '@wdio/native-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const onPrepareMock = vi.fn().mockResolvedValue(undefined);
const onWorkerStartMock = vi.fn().mockResolvedValue(undefined);
const onCompleteMock = vi.fn().mockResolvedValue(undefined);
const serviceBeforeMock = vi.fn().mockResolvedValue(undefined);
const serviceAfterMock = vi.fn().mockResolvedValue(undefined);
const serviceAfterSessionMock = vi.fn().mockResolvedValue(undefined);
const serviceOnReloadMock = vi.fn();
const remoteMock = vi.fn();
const deleteSessionMock = vi.fn().mockResolvedValue(undefined);
const serviceCtorArgs: unknown[][] = [];
const launcherCtorArgs: unknown[][] = [];

vi.mock('../src/launcher.js', () => ({
  default: class {
    onPrepare = onPrepareMock;
    onWorkerStart = onWorkerStartMock;
    onComplete = onCompleteMock;
    constructor(...args: unknown[]) {
      launcherCtorArgs.push(args);
    }
  },
}));

vi.mock('../src/service.js', () => ({
  default: class {
    before = serviceBeforeMock;
    after = serviceAfterMock;
    afterSession = serviceAfterSessionMock;
    onReload = serviceOnReloadMock;
    constructor(...args: unknown[]) {
      serviceCtorArgs.push(args);
    }
  },
}));

vi.mock('webdriverio', () => ({
  remote: (...args: unknown[]) => remoteMock(...args),
}));

import { cleanup, createElectrobunCapabilities, init } from '../src/session.js';

function makeBrowser(): WebdriverIO.Browser {
  return { sessionId: 'sess-1', deleteSession: deleteSessionMock } as unknown as WebdriverIO.Browser;
}

describe('session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serviceCtorArgs.length = 0;
    launcherCtorArgs.length = 0;
    onPrepareMock.mockResolvedValue(undefined);
    onWorkerStartMock.mockResolvedValue(undefined);
    onCompleteMock.mockResolvedValue(undefined);
    serviceBeforeMock.mockResolvedValue(undefined);
    remoteMock.mockResolvedValue(makeBrowser());
    deleteSessionMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createElectrobunCapabilities', () => {
    it('should build a capability with the electrobun browserName and service options', () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      expect(cap.browserName).toBe('electrobun');
      expect(cap['wdio:electrobunServiceOptions']).toMatchObject({ appBinaryPath: '/apps/Demo.app' });
    });

    it('should throw when appBinaryPath is missing in native mode', () => {
      expect(() => createElectrobunCapabilities({})).toThrow(/appBinaryPath is required/);
    });

    it('should not require appBinaryPath in browser mode', () => {
      expect(() =>
        createElectrobunCapabilities({ mode: 'browser', devServerUrl: 'http://localhost:3000' }),
      ).not.toThrow();
    });
  });

  describe('init', () => {
    it('should drive onPrepare + onWorkerStart, open the session, and run service.before', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      const browser = await init(cap);

      expect(onPrepareMock).toHaveBeenCalledTimes(1);
      expect(onWorkerStartMock).toHaveBeenCalledTimes(1);
      expect(remoteMock).toHaveBeenCalledTimes(1);
      expect(serviceBeforeMock).toHaveBeenCalledTimes(1);
      expect(browser).toBeDefined();
    });

    it("should connect to the driver at the launcher's address", async () => {
      onWorkerStartMock.mockImplementationOnce(async (_cid: string, [cap]: [Record<string, unknown>]) => {
        Object.assign(cap, { hostname: '127.0.0.1', port: 9333 });
      });

      await init(createElectrobunCapabilities({ appBinaryPath: '/apps/Demo/bin/launcher' }));

      const options = remoteMock.mock.calls[0][0];
      expect(options).toMatchObject({ hostname: '127.0.0.1', port: 9333 });
      expect(options.capabilities).not.toHaveProperty('hostname');
      expect(options.capabilities).not.toHaveProperty('port');
    });

    it('should let WebdriverIO start the driver when the launcher sets no address', async () => {
      await init(createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' }));

      const options = remoteMock.mock.calls[0][0];
      expect(options).not.toHaveProperty('hostname');
      expect(options).not.toHaveProperty('port');
    });

    it('should tell the worker about a reload', async () => {
      await init(createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' }));

      await remoteMock.mock.calls[0][0].onReload[0]('old', 'new');

      expect(serviceOnReloadMock).toHaveBeenCalledWith('old', 'new');
    });

    it('should call launcher.onComplete when remote() fails', async () => {
      remoteMock.mockRejectedValueOnce(new Error('chromedriver missing'));
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      await expect(init(cap)).rejects.toThrow(/chromedriver missing/);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
    });

    it('should tear down the session and call onComplete when service.before fails', async () => {
      serviceBeforeMock.mockRejectedValueOnce(new Error('attach failed'));
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      await expect(init(cap)).rejects.toThrow(/attach failed/);
      expect(deleteSessionMock).toHaveBeenCalledTimes(1);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(serviceAfterMock).toHaveBeenCalledTimes(1);
      expect(serviceAfterMock.mock.invocationCallOrder[0]).toBeLessThan(deleteSessionMock.mock.invocationCallOrder[0]);
    });

    it('should time out a hung service.after() during startup cleanup', async () => {
      vi.useFakeTimers();
      try {
        serviceBeforeMock.mockRejectedValueOnce(new Error('attach failed'));
        serviceAfterMock.mockReturnValueOnce(new Promise<void>(() => {}));
        const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

        await Promise.all([
          expect(init(cap)).rejects.toThrow(/attach failed/),
          vi.advanceTimersByTimeAsync(DEFAULT_TEARDOWN_TIMEOUT_MS),
        ]);
        expect(deleteSessionMock).toHaveBeenCalledTimes(1);
        expect(onCompleteMock).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should call launcher.onComplete when onPrepare fails', async () => {
      onPrepareMock.mockRejectedValueOnce(new Error('bundle resolve failed'));
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      await expect(init(cap)).rejects.toThrow(/bundle resolve failed/);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(onWorkerStartMock).not.toHaveBeenCalled();
      expect(remoteMock).not.toHaveBeenCalled();
    });

    it('should call launcher.onComplete when onWorkerStart fails after spawn', async () => {
      onWorkerStartMock.mockRejectedValueOnce(new Error('cdp never ready'));
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      await expect(init(cap)).rejects.toThrow(/cdp never ready/);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(remoteMock).not.toHaveBeenCalled();
    });

    it('should surface both errors via AggregateError when onComplete also fails', async () => {
      onWorkerStartMock.mockRejectedValueOnce(new Error('cdp never ready'));
      onCompleteMock.mockRejectedValueOnce(new Error('reap boom'));
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      const err = await init(cap).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AggregateError);
      expect((err as AggregateError).errors.map((e: Error) => e.message)).toEqual(['cdp never ready', 'reap boom']);
      expect((err as { cause?: Error }).cause?.message).toBe('cdp never ready');
    });
  });

  describe('init option merging', () => {
    it('should give the launcher and worker the global options with the capability options merged over them', async () => {
      const capabilities = createElectrobunCapabilities({
        appBinaryPath: '/apps/Demo.app',
        cdpConnectionTimeout: 5000,
      });

      await init(capabilities, { cdpConnectionTimeout: 1000, remoteDebuggingPort: 9333 });

      const expected = { cdpConnectionTimeout: 5000, remoteDebuggingPort: 9333, appBinaryPath: '/apps/Demo.app' };
      expect(launcherCtorArgs[0]?.[0]).toEqual(expected);
      expect(serviceCtorArgs[0]?.[0]).toEqual(expected);
      expect(remoteMock.mock.calls[0][0]).not.toHaveProperty('connectionRetryTimeout');
    });

    it('should forward connectionRetryTimeout from globalOptions to remote()', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });

      await init(cap, { connectionRetryTimeout: 180_000 });

      expect(remoteMock).toHaveBeenCalledWith(expect.objectContaining({ connectionRetryTimeout: 180_000 }));
    });
  });

  describe('cleanup', () => {
    it('should run after, afterSession, deleteSession, and onComplete in order', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);

      await cleanup(browser);

      expect(serviceAfterMock).toHaveBeenCalledTimes(1);
      expect(serviceAfterSessionMock).toHaveBeenCalledTimes(1);
      expect(deleteSessionMock).toHaveBeenCalledTimes(1);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(serviceAfterMock.mock.invocationCallOrder[0]).toBeLessThan(
        serviceAfterSessionMock.mock.invocationCallOrder[0],
      );
      expect(serviceAfterSessionMock.mock.invocationCallOrder[0]).toBeLessThan(
        deleteSessionMock.mock.invocationCallOrder[0],
      );
      expect(deleteSessionMock.mock.invocationCallOrder[0]).toBeLessThan(onCompleteMock.mock.invocationCallOrder[0]);
    });

    it('should resolve when launcher.onComplete rejects (best-effort teardown)', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);
      onCompleteMock.mockRejectedValueOnce(new Error('teardown boom'));

      await expect(cleanup(browser)).resolves.toBeUndefined();
    });

    it('should not hang cleanup when launcher.onComplete never settles', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);
      onCompleteMock.mockReturnValueOnce(new Promise<void>(() => {})); // a devServer stop() that hangs

      vi.useFakeTimers();
      try {
        const cleanupPromise = cleanup(browser);
        await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS + 1_000);
        await expect(cleanupPromise).resolves.toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
      expect(deleteSessionMock).toHaveBeenCalledTimes(1);
    });

    it('should wait past the default teardown deadline for a slow multi-process onComplete', async () => {
      const browser = await init(createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' }));
      let finishStop: () => void = () => {};
      onCompleteMock.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishStop = resolve;
        }),
      );

      vi.useFakeTimers();
      try {
        let settled = false;
        const pending = cleanup(browser).then(() => {
          settled = true;
        });
        await vi.advanceTimersByTimeAsync(DEFAULT_TEARDOWN_TIMEOUT_MS + 5_000);
        expect(settled).toBe(false);

        finishStop();
        await pending;
        expect(settled).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should not hang cleanup when browser.deleteSession never settles', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);
      deleteSessionMock.mockReturnValueOnce(new Promise<void>(() => {})); // a driver that never acks the DELETE

      vi.useFakeTimers();
      try {
        const cleanupPromise = cleanup(browser);
        await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS + 1_000);
        await expect(cleanupPromise).resolves.toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
    });

    it('should time out a hung service.after() during cleanup', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);
      // The real afterSession() runs after() again, so the hang costs both bounds.
      const hang = new Promise<void>(() => {});
      serviceAfterMock.mockReturnValueOnce(hang).mockReturnValueOnce(hang);
      serviceAfterSessionMock.mockImplementationOnce(() => serviceAfterMock());

      vi.useFakeTimers();
      try {
        const cleanupPromise = cleanup(browser);
        await vi.advanceTimersByTimeAsync(2 * DEFAULT_TEARDOWN_TIMEOUT_MS);
        await expect(cleanupPromise).resolves.toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
      expect(deleteSessionMock).toHaveBeenCalledTimes(1);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
    });

    it('should swallow a benign deleteSession error during cleanup', async () => {
      const cap = createElectrobunCapabilities({ appBinaryPath: '/apps/Demo.app' });
      const browser = await init(cap);
      deleteSessionMock.mockRejectedValueOnce(new Error('invalid session id'));

      await expect(cleanup(browser)).resolves.toBeUndefined();
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
    });

    it('should warn and no-op when the browser was not created by init()', async () => {
      const stray = makeBrowser();

      await expect(cleanup(stray)).resolves.toBeUndefined();
      expect(onCompleteMock).not.toHaveBeenCalled();
    });
  });
});
