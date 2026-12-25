import { LogWriter } from '@wdio/native-core';
import { DEFAULT_TEARDOWN_TIMEOUT_MS, PROCESS_TEARDOWN_TIMEOUT_MS } from '@wdio/native-utils';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { cleanup, createElectronCapabilities, init } from '../src/session.js';

const browserMock = { mockBrowser: true, sessionId: 'sess-1', deleteSession: vi.fn() };
const onPrepareMock = vi.fn();
const onWorkerStartMock = vi.fn();
const onCompleteMock = vi.fn();
const onReloadMock = vi.fn();
const beforeMock = vi.fn();
const afterMock = vi.fn();
const afterSessionMock = vi.fn();
const remoteMock = vi.fn();
const serviceConstructorMock = vi.fn();
const launcherConstructorMock = vi.fn();

vi.mock('../src/service.js', () => ({
  default: class MockElectronWorkerService {
    constructor(...args: unknown[]) {
      serviceConstructorMock(...args);
    }
    onReload = onReloadMock;
    async before(...args: unknown[]) {
      return beforeMock(...args);
    }
    async after(...args: unknown[]) {
      return afterMock(...args);
    }
    async afterSession(...args: unknown[]) {
      return afterSessionMock(...args);
    }
  },
}));
vi.mock('../src/launcher.js', () => ({
  default: class MockElectronLaunchService {
    constructor(...args: unknown[]) {
      launcherConstructorMock(...args);
    }
    async onPrepare(...args: unknown[]) {
      onPrepareMock(...args);
    }
    async onWorkerStart(...args: unknown[]) {
      onWorkerStartMock(...args);
    }
    async onComplete(...args: unknown[]) {
      return onCompleteMock(...args);
    }
  },
}));
vi.mock('webdriverio', () => ({
  remote: (...args: unknown[]) => remoteMock(...args),
}));

const mockInitialize = vi.spyOn(LogWriter.prototype, 'initialize').mockImplementation(() => {});
const closeSpy = vi.spyOn(LogWriter.prototype, 'close');
const logOptions = { captureMainProcessLogs: true, logDir: '/logs' };

afterAll(() => {
  mockInitialize.mockRestore();
  closeSpy.mockRestore();
});

const baseCaps = () => ({ 'wdio:electronServiceOptions': { appBinaryPath: '/path/to/binary' } });

describe('Session Management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    remoteMock.mockResolvedValue(browserMock);
    onCompleteMock.mockResolvedValue(undefined);
    beforeMock.mockResolvedValue(undefined);
    afterMock.mockResolvedValue(undefined);
    afterSessionMock.mockResolvedValue(undefined);
    browserMock.deleteSession.mockResolvedValue(undefined);
  });

  describe('init()', () => {
    it('should forward standalone reloads to the worker', async () => {
      await init({ browserName: 'electron' });
      await remoteMock.mock.calls[0][0].onReload[0]('old', 'new');
      expect(onReloadMock).toHaveBeenCalledWith('old', 'new');
    });

    it('should create a new browser session', async () => {
      const session = await init({ browserName: 'electron' });
      expect(session).toStrictEqual(browserMock);
    });

    it('should call onPrepare with the expected parameters', async () => {
      const expectedCaps = {
        browserName: 'electron' as const,
        browserVersion: '99.9.9',
        'wdio:electronServiceOptions': {
          appBinaryPath: '/path/to/binary',
        },
        'goog:chromeOptions': {
          args: ['--disable-dev-shm-usage', '--disable-gpu', '--headless'],
        },
        'wdio:chromedriverOptions': {
          binary: '/path/to/chromedriver',
        },
      };
      await init(expectedCaps);
      expect(onPrepareMock).toHaveBeenCalledWith({}, [expectedCaps]);
      expect(onWorkerStartMock).toHaveBeenCalledWith('', [expectedCaps]);
    });

    it('should give the launcher and worker the global options with the capability options merged over them', async () => {
      const caps = {
        browserName: 'electron' as const,
        'wdio:electronServiceOptions': { appBinaryPath: '/path/to/binary', mode: 'native' as const },
      };

      await init(caps, { rootDir: '/path/to/root', mode: 'browser' });

      const expected = { appBinaryPath: '/path/to/binary', rootDir: '/path/to/root', mode: 'native' };
      expect(launcherConstructorMock).toHaveBeenCalledWith(expected, [caps], {});
      expect(serviceConstructorMock).toHaveBeenCalledWith(expected, caps);
    });

    it('should call before with the expected parameters', async () => {
      const caps = baseCaps();
      await init(caps);
      expect(beforeMock).toHaveBeenCalledWith(caps, [], browserMock);
      expect(remoteMock.mock.calls[0][0]).not.toHaveProperty('connectionRetryTimeout');
    });

    it('should forward connectionRetryTimeout from globalOptions to remote()', async () => {
      const caps = baseCaps();
      await init(caps, { connectionRetryTimeout: 180_000 });
      expect(remoteMock).toHaveBeenCalledWith(expect.objectContaining({ connectionRetryTimeout: 180_000 }));
    });

    it('should initialize log writer when captureMainProcessLogs is enabled with logDir', async () => {
      await init({
        browserName: 'electron',
        'wdio:electronServiceOptions': {
          appBinaryPath: '/path/to/app',
          captureMainProcessLogs: true,
          logDir: '/logs',
        },
      });

      expect(mockInitialize).toHaveBeenCalledWith('/logs');
    });

    it('should initialize log writer when captureRendererLogs is enabled with logDir', async () => {
      await init({
        browserName: 'electron',
        'wdio:electronServiceOptions': {
          appBinaryPath: '/path/to/app',
          captureRendererLogs: true,
          logDir: '/logs',
        },
      });

      expect(mockInitialize).toHaveBeenCalledWith('/logs');
    });

    it('should initialize log writer from the global log options', async () => {
      await init(baseCaps(), { captureMainProcessLogs: true, logDir: '/logs' });

      expect(mockInitialize).toHaveBeenCalledWith('/logs');
    });

    it('should warn when logging enabled without logDir', async () => {
      await init({
        browserName: 'electron',
        'wdio:electronServiceOptions': {
          appBinaryPath: '/path/to/app',
          captureMainProcessLogs: true,
        },
      });

      expect(mockInitialize).not.toHaveBeenCalled();
    });

    it('should close the log writer and stop the launcher when remote() fails', async () => {
      remoteMock.mockRejectedValueOnce(new Error('chromedriver missing'));
      const caps = baseCaps();

      await expect(init(caps, logOptions)).rejects.toThrow(/chromedriver missing/);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should tear down the session and stop the launcher when service.before fails', async () => {
      beforeMock.mockRejectedValueOnce(new Error('bridge attach failed'));
      const caps = baseCaps();

      await expect(init(caps, logOptions)).rejects.toThrow(/bridge attach failed/);
      expect(browserMock.deleteSession).toHaveBeenCalledTimes(1);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should surface both errors via AggregateError when onComplete also fails', async () => {
      remoteMock.mockRejectedValueOnce(new Error('chromedriver missing'));
      onCompleteMock.mockRejectedValueOnce(new Error('dev server stop boom'));
      const caps = baseCaps();

      const err = await init(caps).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AggregateError);
      expect((err as AggregateError).errors.map((e: Error) => e.message)).toEqual([
        'chromedriver missing',
        'dev server stop boom',
      ]);
      expect((err as { cause?: Error }).cause?.message).toBe('chromedriver missing');
    });
  });

  describe('cleanup()', () => {
    it('should clean up a browser session that was initialized', async () => {
      const caps = baseCaps();
      const browser = await init(caps, logOptions);
      await expect(cleanup(browser)).resolves.toBeUndefined();
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should stop the launcher (browser-mode dev server) during cleanup', async () => {
      const caps = baseCaps();
      const browser = await init(caps);
      await cleanup(browser);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(closeSpy).not.toHaveBeenCalled();
    });

    it('should run after, afterSession, deleteSession, and onComplete in order during cleanup', async () => {
      const caps = baseCaps();
      const browser = await init(caps);
      await cleanup(browser);
      expect(afterMock).toHaveBeenCalledTimes(1);
      expect(afterSessionMock).toHaveBeenCalledTimes(1);
      expect(browserMock.deleteSession).toHaveBeenCalledTimes(1);
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(afterMock.mock.invocationCallOrder[0]).toBeLessThan(afterSessionMock.mock.invocationCallOrder[0]);
      expect(afterSessionMock.mock.invocationCallOrder[0]).toBeLessThan(
        browserMock.deleteSession.mock.invocationCallOrder[0],
      );
      expect(browserMock.deleteSession.mock.invocationCallOrder[0]).toBeLessThan(
        onCompleteMock.mock.invocationCallOrder[0],
      );
    });

    it('should swallow a benign deleteSession error during cleanup', async () => {
      const caps = baseCaps();
      const browser = await init(caps, logOptions);
      browserMock.deleteSession.mockRejectedValueOnce(new Error('invalid session id'));
      await expect(cleanup(browser)).resolves.toBeUndefined();
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should resolve when launcher.onComplete rejects (best-effort teardown)', async () => {
      const caps = baseCaps();
      const browser = await init(caps);
      onCompleteMock.mockRejectedValueOnce(new Error('dev server stop boom'));
      await expect(cleanup(browser)).resolves.toBeUndefined();
    });

    it('should give a hung launcher.onComplete the process-teardown deadline, then move on', async () => {
      const caps = baseCaps();
      const browser = await init(caps, logOptions);
      onCompleteMock.mockReturnValueOnce(new Promise<void>(() => {})); // a devServer stop() that hangs

      vi.useFakeTimers();
      try {
        let settled = false;
        const cleanupPromise = cleanup(browser).then(() => {
          settled = true;
        });
        await vi.advanceTimersByTimeAsync(DEFAULT_TEARDOWN_TIMEOUT_MS + 1_000);
        expect(settled).toBe(false);
        await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS);
        await cleanupPromise;
        expect(settled).toBe(true);
      } finally {
        vi.useRealTimers();
      }
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should not hang cleanup when browser.deleteSession never settles', async () => {
      const caps = baseCaps();
      const browser = await init(caps, logOptions);
      browserMock.deleteSession.mockReturnValueOnce(new Promise<void>(() => {})); // a driver that never acks the DELETE

      vi.useFakeTimers();
      try {
        const cleanupPromise = cleanup(browser);
        await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS + 1_000);
        await expect(cleanupPromise).resolves.toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
      expect(onCompleteMock).toHaveBeenCalledTimes(1);
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('should warn when cleaning up an unknown browser instance', async () => {
      await cleanup({ unknown: true } as unknown as WebdriverIO.Browser);

      expect(closeSpy).not.toHaveBeenCalled();
      expect(onCompleteMock).not.toHaveBeenCalled();
    });
  });

  describe('createElectronCapabilities()', () => {
    it('should create capabilities with appBinaryPath', () => {
      const caps = createElectronCapabilities({ appBinaryPath: '/path/to/app' });

      expect(caps).toStrictEqual({
        browserName: 'electron',
        'goog:chromeOptions': {
          binary: '/path/to/app',
          args: [],
        },
        'wdio:electronServiceOptions': {
          appBinaryPath: '/path/to/app',
        },
      });
    });

    it('should create capabilities with appEntryPoint', () => {
      const caps = createElectronCapabilities({ appEntryPoint: './main.js' });

      expect(caps).toStrictEqual({
        browserName: 'electron',
        'wdio:electronServiceOptions': {
          appEntryPoint: './main.js',
        },
      });
      expect(caps['goog:chromeOptions']).toBeUndefined();
    });

    it('should store appArgs only in serviceOptions to avoid duplication during launcher preparation', () => {
      const caps = createElectronCapabilities({
        appBinaryPath: '/path/to/app',
        appArgs: ['--input', 'a.txt', '--output', 'a.txt'],
      });

      expect(caps['goog:chromeOptions']).toStrictEqual({
        binary: '/path/to/app',
        args: [],
      });
      expect(caps['wdio:electronServiceOptions']?.appArgs).toStrictEqual(['--input', 'a.txt', '--output', 'a.txt']);
    });

    it('should pass through all service options', () => {
      const caps = createElectronCapabilities({
        appBinaryPath: '/path/to/app',
        captureMainProcessLogs: true,
        mainProcessLogLevel: 'debug',
        logDir: './logs',
        clearMocks: true,
      });

      expect(caps['wdio:electronServiceOptions']).toMatchObject({
        appBinaryPath: '/path/to/app',
        captureMainProcessLogs: true,
        mainProcessLogLevel: 'debug',
        logDir: './logs',
        clearMocks: true,
      });
    });

    it('should throw when neither appBinaryPath nor appEntryPoint is provided', () => {
      expect(() => createElectronCapabilities({})).toThrow('Either appBinaryPath or appEntryPoint must be provided');
    });
  });
});
