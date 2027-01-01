import type { IncomingMessage } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockOnPrepare,
  mockOnWorkerStart,
  mockOnWorkerEnd,
  mockOnComplete,
  mockBefore,
  mockAfter,
  mockAfterSession,
  mockOnReload,
  mockLogWriterInitialize,
  mockLogWriterGetLogDir,
  mockLogWriterGetLogFile,
  mockRemote,
  mockHttpGet,
  mockLog,
  launcherState,
} = vi.hoisted(() => ({
  mockOnPrepare: vi.fn().mockResolvedValue(undefined),
  mockOnWorkerStart: vi.fn().mockResolvedValue(undefined),
  mockOnWorkerEnd: vi.fn().mockResolvedValue(undefined),
  mockOnComplete: vi.fn().mockResolvedValue(undefined),
  mockBefore: vi.fn().mockResolvedValue(undefined),
  mockAfter: vi.fn().mockResolvedValue(undefined),
  mockAfterSession: vi.fn().mockResolvedValue(undefined),
  mockOnReload: vi.fn().mockResolvedValue(undefined),
  mockLogWriterInitialize: vi.fn(),
  mockLogWriterGetLogDir: vi.fn().mockReturnValue('/tmp/logs'),
  mockLogWriterGetLogFile: vi.fn().mockReturnValue('/tmp/logs/test.log'),
  mockRemote: vi.fn(),
  mockHttpGet: vi.fn(),
  mockLog: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  launcherState: { isBrowserMode: false },
}));

vi.mock('@wdio/native-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-core')>()),
  getLogWriter: vi.fn().mockReturnValue({
    initialize: mockLogWriterInitialize,
    getLogDir: mockLogWriterGetLogDir,
    getLogFile: mockLogWriterGetLogFile,
  }),
  closeLogWriter: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@wdio/native-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-utils')>()),
  createLogger: () => mockLog,
}));

vi.mock('../src/launcher.js', () => ({
  default: vi.fn().mockImplementation(function MockLauncher() {
    return {
      onPrepare: mockOnPrepare,
      onWorkerStart: mockOnWorkerStart,
      onWorkerEnd: mockOnWorkerEnd,
      onComplete: mockOnComplete,
      get isBrowserMode() {
        return launcherState.isBrowserMode;
      },
    };
  }),
}));

vi.mock('../src/service.js', () => ({
  default: vi.fn().mockImplementation(function MockService() {
    return {
      before: mockBefore,
      after: mockAfter,
      afterSession: mockAfterSession,
      onReload: mockOnReload,
    };
  }),
}));

vi.mock('webdriverio', () => ({
  remote: mockRemote,
}));

vi.mock('node:http', () => ({
  default: {
    get: mockHttpGet,
  },
}));

import { closeLogWriter, getLogWriter } from '@wdio/native-core';
import { DEFAULT_TEARDOWN_TIMEOUT_MS, PROCESS_TEARDOWN_TIMEOUT_MS } from '@wdio/native-utils';
import TauriLaunchService from '../src/launcher.js';
import TauriWorkerService from '../src/service.js';
import { cleanup, createTauriCapabilities, init } from '../src/session.js';
import type { TauriCapabilities } from '../src/types.js';

function createMockBrowser(overrides: Record<string, unknown> = {}): WebdriverIO.Browser {
  return {
    sessionId: 'mock-session-id',
    isMultiremote: false,
    instances: [],
    getInstance: vi.fn(),
    execute: vi.fn(),
    deleteSession: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as WebdriverIO.Browser;
}

function simulateHealthyDriver() {
  mockHttpGet.mockImplementation((_url: string, callback: (res: IncomingMessage) => void) => {
    const mockResponse = {
      statusCode: 200,
      resume: vi.fn(),
    } as unknown as IncomingMessage;
    callback(mockResponse);
    return {
      setTimeout: vi.fn(),
      on: vi.fn(),
      destroy: vi.fn(),
    };
  });
}

describe('session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations to defaults (clearAllMocks only clears call history)
    mockOnPrepare.mockResolvedValue(undefined);
    mockOnWorkerStart.mockResolvedValue(undefined);
    mockOnWorkerEnd.mockResolvedValue(undefined);
    mockOnComplete.mockResolvedValue(undefined);
    mockBefore.mockResolvedValue(undefined);
    mockAfter.mockResolvedValue(undefined);
    mockAfterSession.mockResolvedValue(undefined);
    launcherState.isBrowserMode = false;
  });

  describe('createTauriCapabilities', () => {
    it('should create capabilities with only appBinaryPath', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/path/to/app' });

      expect(caps).toStrictEqual({
        browserName: 'tauri',
        'tauri:options': {
          application: '/path/to/app',
        },
        'wdio:tauriServiceOptions': {
          appBinaryPath: '/path/to/app',
        },
      });
    });

    it('should leave optional fields unset so global options are not overridden', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app' });

      expect(caps['wdio:tauriServiceOptions']).toStrictEqual({ appBinaryPath: '/app' });
      expect(caps['tauri:options']).toStrictEqual({ application: '/app' });
    });

    it('should throw when appBinaryPath is missing in native mode', () => {
      expect(() => createTauriCapabilities({})).toThrow(/appBinaryPath is required/);
      expect(() => createTauriCapabilities({ appArgs: ['--dev'] })).toThrow(/appBinaryPath is required/);
    });

    it('should allow omitting appBinaryPath in browser mode', () => {
      const caps = createTauriCapabilities({
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
        clearMocks: true,
      });

      expect(caps).toStrictEqual({
        browserName: 'tauri',
        'wdio:tauriServiceOptions': {
          mode: 'browser',
          devServerUrl: 'http://localhost:1420',
          clearMocks: true,
        },
      });
      expect(caps['tauri:options']).toBeUndefined();
    });

    it('should omit tauri:options in browser mode even when appBinaryPath is present', () => {
      const caps = createTauriCapabilities({
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
        appBinaryPath: '/app',
      });

      expect(caps['tauri:options']).toBeUndefined();
      expect(caps['wdio:tauriServiceOptions']).toMatchObject({
        mode: 'browser',
        devServerUrl: 'http://localhost:1420',
        appBinaryPath: '/app',
      });
    });

    it("should not share the caller's appArgs or env with the capability", () => {
      const options = { appBinaryPath: '/app', appArgs: ['--a'], env: { A: '1' } };
      const caps = createTauriCapabilities(options);

      options.appArgs.push('--b');
      options.env.A = '2';

      expect(caps['wdio:tauriServiceOptions']?.appArgs).toStrictEqual(['--a']);
      expect(caps['wdio:tauriServiceOptions']?.env).toStrictEqual({ A: '1' });
      expect(caps['tauri:options']?.args).toStrictEqual(['--a']);
    });

    it('should set custom appArgs', () => {
      const caps = createTauriCapabilities({
        appBinaryPath: '/app',
        appArgs: ['--verbose', '--port=3000'],
      });

      expect(caps['tauri:options']?.args).toEqual(['--verbose', '--port=3000']);
      expect(caps['wdio:tauriServiceOptions']?.appArgs).toEqual(['--verbose', '--port=3000']);
    });

    it('should set custom logLevel', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', logLevel: 'debug' });
      expect(caps['wdio:tauriServiceOptions']?.logLevel).toBe('debug');
    });

    it('should set logLevel to trace', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', logLevel: 'trace' });
      expect(caps['wdio:tauriServiceOptions']?.logLevel).toBe('trace');
    });

    it('should set logLevel to error', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', logLevel: 'error' });
      expect(caps['wdio:tauriServiceOptions']?.logLevel).toBe('error');
    });

    it('should set custom startTimeout', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', startTimeout: 60000 });
      expect(caps['wdio:tauriServiceOptions']?.startTimeout).toBe(60000);
    });

    it('should set driverProvider to external', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', driverProvider: 'external' });
      expect(caps['wdio:tauriServiceOptions']?.driverProvider).toBe('external');
    });

    it('should set driverProvider to crabnebula', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', driverProvider: 'crabnebula' });
      expect(caps['wdio:tauriServiceOptions']?.driverProvider).toBe('crabnebula');
    });

    it('should set driverProvider to embedded', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', driverProvider: 'embedded' });
      expect(caps['wdio:tauriServiceOptions']?.driverProvider).toBe('embedded');
    });

    it('should set autoInstallTauriDriver', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', autoInstallTauriDriver: true });
      expect(caps['wdio:tauriServiceOptions']?.autoInstallTauriDriver).toBe(true);
    });

    it('should set autoInstallTauriDriver to false', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', autoInstallTauriDriver: false });
      expect(caps['wdio:tauriServiceOptions']?.autoInstallTauriDriver).toBe(false);
    });

    it('should forward all TauriServiceOptions fields', () => {
      const caps = createTauriCapabilities({
        appBinaryPath: '/my/app',
        appArgs: ['--dev'],
        logLevel: 'warn',
        startTimeout: 45000,
        driverProvider: 'crabnebula',
        autoInstallTauriDriver: true,
        captureBackendLogs: true,
        captureFrontendLogs: true,
        backendLogLevel: 'info',
        frontendLogLevel: 'debug',
        logDir: '/tmp/tauri-logs',
        clearMocks: true,
        resetMocks: false,
        restoreMocks: true,
        env: { NODE_ENV: 'test' },
        windowLabel: 'settings',
      });

      expect(caps).toEqual({
        browserName: 'tauri',
        'tauri:options': {
          application: '/my/app',
          args: ['--dev'],
        },
        'wdio:tauriServiceOptions': {
          appBinaryPath: '/my/app',
          appArgs: ['--dev'],
          logLevel: 'warn',
          startTimeout: 45000,
          driverProvider: 'crabnebula',
          autoInstallTauriDriver: true,
          captureBackendLogs: true,
          captureFrontendLogs: true,
          backendLogLevel: 'info',
          frontendLogLevel: 'debug',
          logDir: '/tmp/tauri-logs',
          clearMocks: true,
          resetMocks: false,
          restoreMocks: true,
          env: { NODE_ENV: 'test' },
          windowLabel: 'settings',
        },
      });
    });

    it('should set application path in tauri:options', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/usr/bin/my-tauri-app' });
      expect(caps['tauri:options']?.application).toBe('/usr/bin/my-tauri-app');
    });

    it('should preserve empty appArgs as empty array', () => {
      const caps = createTauriCapabilities({ appBinaryPath: '/app', appArgs: [] });
      expect(caps['tauri:options']?.args).toEqual([]);
      expect(caps['wdio:tauriServiceOptions']?.appArgs).toEqual([]);
    });
  });

  describe('init', () => {
    let mockBrowser: ReturnType<typeof createMockBrowser>;

    beforeEach(() => {
      simulateHealthyDriver();
      mockBrowser = createMockBrowser();
      mockRemote.mockResolvedValue(mockBrowser);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should tell the worker about a reload', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      await init(createTauriCapabilities({ appBinaryPath: '/app' }));

      await mockRemote.mock.calls[0][0].onReload[0]('old', 'new');

      expect(mockOnReload).toHaveBeenCalledWith('old', 'new');
    });

    it('should throw if port is not set on capabilities', async () => {
      mockOnPrepare.mockImplementation(() => Promise.resolve());
      mockOnWorkerStart.mockImplementation(() => Promise.resolve());

      const capabilities: TauriCapabilities = {
        'tauri:options': {
          application: '/app',
        },
        'wdio:tauriServiceOptions': {
          appBinaryPath: '/app',
        },
      };

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set on capabilities by onPrepare');
    });

    it('should create launcher with the given global options', async () => {
      const capabilities: TauriCapabilities = {
        'tauri:options': { application: '/app' },
      };

      await expect(init(capabilities, { tauriDriverPort: 5555 })).rejects.toThrow('Tauri driver port was not set');

      expect(TauriLaunchService).toHaveBeenCalledWith({ tauriDriverPort: 5555 }, capabilities, { capabilities: [] });
    });

    it('should create launcher with empty global options when not provided', async () => {
      const capabilities: TauriCapabilities = {
        'tauri:options': { application: '/app' },
      };

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set');

      expect(TauriLaunchService).toHaveBeenCalledWith({}, capabilities, { capabilities: [] });
    });

    it('should call onPrepare and onWorkerStart in order', async () => {
      const callOrder: string[] = [];
      mockOnPrepare.mockImplementation(async () => {
        callOrder.push('onPrepare');
      });
      mockOnWorkerStart.mockImplementation(async () => {
        callOrder.push('onWorkerStart');
      });

      const capabilities: TauriCapabilities = {
        'tauri:options': { application: '/app' },
      };

      await expect(init(capabilities)).rejects.toThrow();

      expect(callOrder).toEqual(['onPrepare', 'onWorkerStart']);
    });

    it('should pass a unique worker id to onWorkerStart for each concurrent standalone session', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      mockRemote
        .mockResolvedValueOnce(createMockBrowser({ sessionId: 'session-1' }))
        .mockResolvedValueOnce(createMockBrowser({ sessionId: 'session-2' }));

      const [browser1, browser2] = await Promise.all([
        init({ 'tauri:options': { application: '/app' } }),
        init({ 'tauri:options': { application: '/app' } }),
      ]);

      expect(mockOnWorkerStart).toHaveBeenCalledTimes(2);
      const cid1 = mockOnWorkerStart.mock.calls[0][0] as string;
      const cid2 = mockOnWorkerStart.mock.calls[1][0] as string;
      expect(cid1).toMatch(/^standalone-/);
      expect(cid2).toMatch(/^standalone-/);
      expect(cid1).not.toBe(cid2);

      await cleanup(browser1);
      await cleanup(browser2);
    });

    it('should strip hostname, port, and browserName from driver capabilities', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.hostname = 'localhost';
        caps.port = 4444;
        caps.browserName = 'wry';
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { appBinaryPath: '/app' },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      const remoteCall = mockRemote.mock.calls[0][0] as {
        hostname: string;
        port: number;
        capabilities: Record<string, unknown>;
      };

      expect(remoteCall.hostname).toBe('localhost');
      expect(remoteCall.port).toBe(4444);
      expect(remoteCall.capabilities).not.toHaveProperty('hostname');
      expect(remoteCall.capabilities).not.toHaveProperty('port');
      expect(remoteCall.capabilities).not.toHaveProperty('browserName');
    });

    it('should use default hostname localhost when not set', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 5555;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      const remoteCall = mockRemote.mock.calls[0][0] as {
        hostname: string;
        port: number;
      };
      expect(remoteCall.hostname).toBe('localhost');
    });

    it('should leave connectionRetryTimeout unset on remote() by default even when startTimeout is set', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          appBinaryPath: '/app',
          startTimeout: 15000,
        },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      const remoteCall = mockRemote.mock.calls[0][0];
      expect(remoteCall).not.toHaveProperty('connectionRetryTimeout');
      expect(remoteCall).not.toHaveProperty('connectionRetryCount');
    });

    it('should forward connectionRetryTimeout from globalOptions to remote()', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = createTauriCapabilities({ appBinaryPath: '/app' });

      await init(capabilities, { connectionRetryTimeout: 180000 });

      expect(mockRemote.mock.calls[0][0].connectionRetryTimeout).toBe(180000);
    });

    it('should call service.before with the browser', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { appBinaryPath: '/app' },
      } as unknown as TauriCapabilities;

      const browser = await init(capabilities);

      expect(mockBefore).toHaveBeenCalledWith({ ...capabilities, port: 4444 }, [], browser);
    });

    it('should return the browser instance', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      const browser = await init(capabilities);
      expect(browser).toBe(mockBrowser);
    });

    it('should re-throw errors from remote()', async () => {
      mockRemote.mockRejectedValue(new Error('Connection refused'));

      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      await expect(init(capabilities)).rejects.toThrow('Connection refused');
    });

    it('should initialize log writer when captureBackendLogs is enabled with logDir', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          captureBackendLogs: true,
          logDir: '/tmp/test-logs',
        },
      } as unknown as TauriCapabilities;

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set');

      expect(getLogWriter).toHaveBeenCalled();
      expect(mockLogWriterInitialize).toHaveBeenCalledWith('/tmp/test-logs');
    });

    it('should initialize log writer when captureFrontendLogs is enabled with logDir', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          captureFrontendLogs: true,
          logDir: '/tmp/test-logs',
        },
      } as unknown as TauriCapabilities;

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set');

      expect(getLogWriter).toHaveBeenCalled();
      expect(mockLogWriterInitialize).toHaveBeenCalledWith('/tmp/test-logs');
    });

    it('should not initialize log writer when logging is disabled', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          captureBackendLogs: false,
          captureFrontendLogs: false,
        },
      } as unknown as TauriCapabilities;

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set');

      expect(mockLogWriterInitialize).not.toHaveBeenCalled();
    });

    it('should not initialize log writer when logDir is not specified', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          captureBackendLogs: true,
        },
      } as unknown as TauriCapabilities;

      await expect(init(capabilities)).rejects.toThrow('Tauri driver port was not set');

      expect(mockLogWriterInitialize).not.toHaveBeenCalled();
      expect(mockLog.info).toHaveBeenCalledWith(expect.stringContaining('logs will be written to'));
      expect(mockLog.warn).not.toHaveBeenCalledWith(expect.stringContaining('logs will not be captured'));
    });

    it('should create TauriWorkerService with empty options when no global options are given', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      expect(TauriWorkerService).toHaveBeenCalledWith({}, { ...capabilities, port: 4444 });
    });

    it('should give the launcher and worker the global options with the capability options merged over them', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { windowLabel: 'settings' },
      } as unknown as TauriCapabilities;

      await init(capabilities, { windowLabel: 'main', tauriDriverPort: 5555 });

      const expected = { windowLabel: 'settings', tauriDriverPort: 5555 };
      expect(TauriLaunchService).toHaveBeenCalledWith(expected, expect.anything(), expect.anything());
      expect(TauriWorkerService).toHaveBeenCalledWith(expected, { ...capabilities, port: 4444 });
    });

    it('should keep a global driverProvider that createTauriCapabilities leaves undefined', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = createTauriCapabilities({ appBinaryPath: '/app' });

      await init(capabilities, { driverProvider: 'external' });

      const [workerOptions, workerCapabilities] = vi.mocked(TauriWorkerService).mock.calls[0];
      const { default: RealTauriWorkerService } =
        await vi.importActual<typeof import('../src/service.js')>('../src/service.js');
      const worker = new RealTauriWorkerService(workerOptions, workerCapabilities);
      expect((worker as unknown as { driverProvider?: string }).driverProvider).toBe('external');
    });

    it('should open a native session when the capability options hold a devServer function', async () => {
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': {
          devServer: async () => ({ url: 'http://localhost:1420', close: async () => {} }),
        },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      expect(mockRemote).toHaveBeenCalledWith(expect.objectContaining({ port: 4444 }));
      expect(mockRemote.mock.calls[0][0].capabilities).not.toHaveProperty('port');
    });

    it("should leave the caller's capabilities untouched by the launcher's native-mode writes", async () => {
      mockOnPrepare.mockImplementation(
        async (_config: unknown, [caps]: [TauriCapabilities & Record<string, unknown>]) => {
          caps.port = 4444;
          caps.hostname = '127.0.0.1';
          if (caps['tauri:options']) {
            caps['tauri:options'].application = '/resolved/app';
          }
        },
      );
      const capabilities = {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { appBinaryPath: '/app' },
      } as unknown as TauriCapabilities;

      await init(capabilities);

      expect(capabilities).toEqual({
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { appBinaryPath: '/app' },
      });
      expect(mockRemote.mock.calls[0][0]).toMatchObject({ hostname: '127.0.0.1', port: 4444 });
    });

    it('should honour the log options from the global options', async () => {
      await expect(
        init(createTauriCapabilities({ appBinaryPath: '/app' }), {
          captureBackendLogs: true,
          logDir: '/tmp/global-logs',
        }),
      ).rejects.toMatchObject({ message: expect.stringContaining('Tauri driver port was not set') });

      expect(mockLogWriterInitialize).toHaveBeenCalledWith('/tmp/global-logs');
    });

    it('should honour captureFrontendLogs from the global options combined with a capability logDir', async () => {
      await expect(
        init(
          {
            'tauri:options': { application: '/app' },
            'wdio:tauriServiceOptions': { logDir: '/tmp/cap-logs' },
          } as unknown as TauriCapabilities,
          { captureFrontendLogs: true },
        ),
      ).rejects.toMatchObject({ message: expect.stringContaining('Tauri driver port was not set') });

      expect(mockLogWriterInitialize).toHaveBeenCalledWith('/tmp/cap-logs');
    });

    it('should let capability log options override the global log options', async () => {
      await expect(
        init(
          {
            'tauri:options': { application: '/app' },
            'wdio:tauriServiceOptions': { captureBackendLogs: false, logDir: '/tmp/cap-logs' },
          } as unknown as TauriCapabilities,
          { captureBackendLogs: true, logDir: '/tmp/global-logs' },
        ),
      ).rejects.toMatchObject({ message: expect.stringContaining('Tauri driver port was not set') });

      expect(mockLogWriterInitialize).not.toHaveBeenCalled();
    });
  });

  describe('browser mode', () => {
    const devServerUrl = 'http://localhost:1420';

    beforeEach(() => {
      // Mirrors the launcher's browser-mode onPrepare: a Chrome capability and no driver port.
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.browserName = 'chrome';
        delete caps['tauri:options'];
        launcherState.isBrowserMode = true;
      });
      mockRemote.mockResolvedValue(createMockBrowser());
    });

    function browserModeCapabilities(): TauriCapabilities {
      return {
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { mode: 'browser', devServerUrl },
      } as unknown as TauriCapabilities;
    }

    const chromeSessionCapabilities = {
      browserName: 'chrome',
      'wdio:tauriServiceOptions': { mode: 'browser', devServerUrl },
    };

    it('should open the session through WebdriverIO without a driver port', async () => {
      const browser = await init(browserModeCapabilities());

      expect(mockRemote).toHaveBeenCalledWith({
        capabilities: chromeSessionCapabilities,
        onReload: [expect.any(Function)],
      });
      expect(mockHttpGet).not.toHaveBeenCalled();
      expect(mockBefore).toHaveBeenCalledWith(chromeSessionCapabilities, [], browser);
    });

    it('should forward connectionRetryTimeout from globalOptions in browser mode', async () => {
      await init(browserModeCapabilities(), { connectionRetryTimeout: 90000 });

      expect(mockRemote).toHaveBeenCalledWith({
        capabilities: chromeSessionCapabilities,
        connectionRetryTimeout: 90000,
        onReload: [expect.any(Function)],
      });
    });

    it('should open a browser-mode session when mode comes from the global options', async () => {
      await init({} as TauriCapabilities, { mode: 'browser', devServerUrl });

      expect(mockRemote).toHaveBeenCalledWith({
        capabilities: { browserName: 'chrome' },
        onReload: [expect.any(Function)],
      });
      expect(TauriWorkerService).toHaveBeenCalledWith(expect.objectContaining({ mode: 'browser' }), {
        browserName: 'chrome',
      });
    });

    it("should follow the launcher's browser-mode decision", async () => {
      await init({ 'tauri:options': { application: '/app' } } as unknown as TauriCapabilities);

      expect(mockRemote).toHaveBeenCalledWith({
        capabilities: { browserName: 'chrome' },
        onReload: [expect.any(Function)],
      });
    });

    it("should leave the caller's capabilities untouched by the launcher's browser-mode rewrite", async () => {
      const capabilities = browserModeCapabilities();

      await init(capabilities);

      expect(capabilities).toEqual(browserModeCapabilities());
    });

    it('should strip a user-supplied port and hostname from the browser session capabilities', async () => {
      await init({ ...browserModeCapabilities(), hostname: 'localhost', port: 9999 } as TauriCapabilities);

      expect(mockRemote).toHaveBeenCalledWith({
        capabilities: chromeSessionCapabilities,
        onReload: [expect.any(Function)],
      });
    });

    it("should keep WebdriverIO's capability writes off the caller's object", async () => {
      // Mirrors what WebdriverIO does to the capabilities it starts a Chrome session with.
      mockRemote.mockImplementationOnce(async ({ capabilities: sessionCapabilities }) => {
        sessionCapabilities.webSocketUrl = true;
        sessionCapabilities.unhandledPromptBehavior = 'ignore';
        const chromedriverOptions = sessionCapabilities['wdio:chromedriverOptions'];
        chromedriverOptions.allowedOrigins = chromedriverOptions.allowedOrigins || ['*'];
        chromedriverOptions.allowedIps = chromedriverOptions.allowedIps || ['0.0.0.0'];
        sessionCapabilities['goog:chromeOptions'] = { binary: '/path/to/chrome' };
        return createMockBrowser();
      });
      const capabilities = {
        ...browserModeCapabilities(),
        'wdio:chromedriverOptions': { binary: '/path/to/chromedriver' },
      } as TauriCapabilities;

      await init(capabilities);

      expect(capabilities).toEqual({
        ...browserModeCapabilities(),
        'wdio:chromedriverOptions': { binary: '/path/to/chromedriver' },
      });
    });

    it('should warn that log capture is unavailable instead of pointing at a log directory', async () => {
      await init({
        'tauri:options': { application: '/app' },
        'wdio:tauriServiceOptions': { mode: 'browser', devServerUrl, captureBackendLogs: true },
      } as unknown as TauriCapabilities);

      expect(mockLog.warn).toHaveBeenCalledWith(expect.stringContaining('unavailable in browser mode'));
      expect(mockLog.info).not.toHaveBeenCalledWith(expect.stringContaining('logs will be written to'));
    });

    it('should warn that log capture is unavailable when browser mode comes from the global options', async () => {
      await init(
        {
          'tauri:options': { application: '/app' },
          'wdio:tauriServiceOptions': { captureBackendLogs: true },
        } as unknown as TauriCapabilities,
        { mode: 'browser', devServerUrl },
      );

      expect(mockLog.warn).toHaveBeenCalledWith(expect.stringContaining('unavailable in browser mode'));
      expect(mockLog.info).not.toHaveBeenCalledWith(expect.stringContaining('logs will be written to'));
    });

    it('should stop the launcher, which stops the managed dev server, on cleanup', async () => {
      const browser = await init(browserModeCapabilities());
      expect(mockOnComplete).not.toHaveBeenCalled();

      await cleanup(browser);

      expect(mockOnComplete).toHaveBeenCalledOnce();
    });

    it('should stop the launcher when the browser session fails to start', async () => {
      const error = new Error('chromedriver failed to start');
      mockRemote.mockRejectedValueOnce(error);

      await expect(init(browserModeCapabilities())).rejects.toBe(error);
      expect(mockOnComplete).toHaveBeenCalledOnce();
    });
  });

  describe('standalone failed startup cleanup', () => {
    beforeEach(() => {
      simulateHealthyDriver();
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.hostname = '127.0.0.1';
        caps.port = 4445;
      });
      mockRemote.mockResolvedValue(createMockBrowser());
    });

    it.each(['prepare', 'worker', 'remote', 'before'] as const)(
      'should clean up when %s fails and preserves the original failure',
      async (stage) => {
        const error = new Error(`${stage} failed`);
        const hook = { prepare: mockOnPrepare, worker: mockOnWorkerStart, remote: mockRemote, before: mockBefore }[
          stage
        ];
        hook.mockRejectedValueOnce(error);
        await expect(init({})).rejects.toBe(error);
        expect(mockOnComplete).toHaveBeenCalledOnce();
      },
    );

    it('should wait for launcher cleanup before rejecting startup', async () => {
      const error = new Error('prepare failed');
      mockOnPrepare.mockRejectedValueOnce(error);
      let finishCleanup: () => void = () => {};
      mockOnComplete.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishCleanup = resolve;
          }),
      );
      let settled = false;
      const result = init({}).catch((failure: unknown) => {
        settled = true;
        return failure;
      });
      await vi.waitFor(() => expect(mockOnComplete).toHaveBeenCalledOnce());
      expect(settled).toBe(false);
      finishCleanup();
      expect(await result).toBe(error);
    });

    it('should preserve startup and launcher cleanup failures', async () => {
      const startup = new Error('worker service failed');
      const launcherCleanup = new Error('process did not exit');
      mockRemote.mockResolvedValueOnce(createMockBrowser());
      mockBefore.mockRejectedValueOnce(startup);
      mockOnComplete.mockRejectedValueOnce(launcherCleanup);
      await expect(init({})).rejects.toMatchObject({
        cause: startup,
        errors: [startup, launcherCleanup],
      });
      expect(mockOnComplete).toHaveBeenCalledOnce();
    });

    it('should warn on a non-benign session-cleanup failure and rethrow only the startup error', async () => {
      const startup = new Error('worker service failed');
      const deleteSession = vi.fn().mockRejectedValue(new Error('chrome not reachable'));
      mockRemote.mockResolvedValueOnce(createMockBrowser({ deleteSession }));
      mockBefore.mockRejectedValueOnce(startup);
      await expect(init({})).rejects.toBe(startup);
      expect(deleteSession).toHaveBeenCalledOnce();
      expect(mockLog.warn).toHaveBeenCalledWith(
        'Failed to delete session during startup cleanup: chrome not reachable',
      );
      expect(mockOnComplete).toHaveBeenCalledOnce();
    });

    it('should swallow a benign session-cleanup error and rethrow only the startup error', async () => {
      const startup = new Error('worker service failed');
      const browser = createMockBrowser({ deleteSession: vi.fn().mockRejectedValue(new Error('session not found')) });
      mockRemote.mockResolvedValueOnce(browser);
      mockBefore.mockRejectedValueOnce(startup);
      await expect(init({})).rejects.toBe(startup);
    });
  });

  describe('cleanup', () => {
    beforeEach(() => {
      simulateHealthyDriver();
      mockRemote.mockResolvedValue(createMockBrowser());
      mockOnPrepare.mockImplementation(async (_config: unknown, [caps]: [Record<string, unknown>]) => {
        caps.port = 4444;
      });
    });

    it('should run after, afterSession, deleteSession, and onComplete in order during cleanup', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      const browser = await init(capabilities);

      vi.clearAllMocks();

      await cleanup(browser);

      expect(mockOnWorkerEnd).not.toHaveBeenCalled();
      expect(mockAfter).toHaveBeenCalledTimes(1);
      expect(mockAfterSession).toHaveBeenCalledTimes(1);
      expect(browser.deleteSession).toHaveBeenCalledTimes(1);
      expect(mockOnComplete).toHaveBeenCalledTimes(1);
      expect(mockAfter.mock.invocationCallOrder[0]).toBeLessThan(mockAfterSession.mock.invocationCallOrder[0]);
      expect(mockAfterSession.mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(browser.deleteSession).mock.invocationCallOrder[0],
      );
      expect(vi.mocked(browser.deleteSession).mock.invocationCallOrder[0]).toBeLessThan(
        mockOnComplete.mock.invocationCallOrder[0],
      );
    });

    it.each([
      ['Session not found', new Error('Session not found')],
      ['UND_ERR_CLOSED', Object.assign(new Error('other side closed'), { code: 'UND_ERR_CLOSED' })],
      ['an unexpected error', new Error('boom')],
    ])('should still stop the launcher when deleteSession rejects with %s', async (_, error) => {
      const browser = await init({ 'tauri:options': { application: '/app' } } as unknown as TauriCapabilities);
      vi.clearAllMocks();
      vi.mocked(browser.deleteSession).mockRejectedValueOnce(error);

      await expect(cleanup(browser)).resolves.toBeUndefined();
      expect(mockOnComplete).toHaveBeenCalledTimes(1);
    });

    it('should not hang cleanup when deleteSession never settles', async () => {
      const browser = await init({ 'tauri:options': { application: '/app' } } as unknown as TauriCapabilities);
      vi.clearAllMocks();
      vi.mocked(browser.deleteSession).mockReturnValueOnce(new Promise<void>(() => {}));

      vi.useFakeTimers();
      try {
        const cleanupPromise = cleanup(browser);
        await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS + 1_000);
        await expect(cleanupPromise).resolves.toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
      expect(mockOnComplete).toHaveBeenCalledTimes(1);
    });

    it('should swallow a launcher.onComplete failure during cleanup', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;
      const browser = await init(capabilities);
      vi.clearAllMocks();
      mockOnComplete.mockRejectedValueOnce(new Error('driver stop boom'));

      await expect(cleanup(browser)).resolves.toBeUndefined();
    });

    it('should wait past the default teardown deadline for a slow multi-process onComplete', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;
      const browser = await init(capabilities);
      vi.clearAllMocks();
      let finishStop: () => void = () => {};
      mockOnComplete.mockReturnValueOnce(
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

    it('should remove launcher from active launchers after cleanup', async () => {
      const capabilities = {
        'tauri:options': { application: '/app' },
      } as unknown as TauriCapabilities;

      const browser = await init(capabilities);

      await cleanup(browser);

      vi.clearAllMocks();

      await cleanup(browser);

      expect(mockOnWorkerEnd).not.toHaveBeenCalled();
      expect(mockOnComplete).not.toHaveBeenCalled();
    });

    it('should warn when no launcher is found for browser', async () => {
      const unknownBrowser = createMockBrowser();

      await cleanup(unknownBrowser);

      expect(mockOnWorkerEnd).not.toHaveBeenCalled();
      expect(mockOnComplete).not.toHaveBeenCalled();
      expect(closeLogWriter).not.toHaveBeenCalled();
    });
  });
});
