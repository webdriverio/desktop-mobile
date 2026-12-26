import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isTestRunnerBackendHealthy,
  startTestRunnerBackend,
  stopTestRunnerBackend,
  waitTestRunnerBackendReady,
} from '../src/crabnebulaBackend.js';
import * as driverManager from '../src/driverManager.js';

vi.mock('node:child_process', () => ({
  execFileSync: vi.fn(),
  spawn: vi.fn(),
}));

vi.mock('../src/driverManager.js', () => ({
  findTestRunnerBackend: vi.fn(),
}));

type MockSocket = EventEmitter & {
  connect: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  setTimeout: ReturnType<typeof vi.fn>;
};

let onConnect: (socket: MockSocket) => void = () => {};
const createMockSocket = () => {
  const socket = Object.assign(new EventEmitter(), {
    connect: vi.fn().mockImplementation(function (this: MockSocket) {
      onConnect(this);
    }),
    destroy: vi.fn(),
    setTimeout: vi.fn(),
  }) as MockSocket;
  return socket;
};

function MockSocket() {
  return createMockSocket();
}

vi.mock('node:net', () => ({
  default: { Socket: MockSocket },
  Socket: MockSocket,
}));

describe('CrabNebula Backend', () => {
  let mockProc: EventEmitter & Partial<ChildProcess>;

  beforeEach(() => {
    vi.resetAllMocks();
    mockProc = new EventEmitter() as EventEmitter & Partial<ChildProcess>;
    Object.assign(mockProc, { exitCode: null, signalCode: null });
    Object.defineProperty(mockProc, 'killed', {
      value: false,
      writable: true,
      configurable: true,
    });
    mockProc.kill = vi.fn().mockImplementation(() => {
      Object.defineProperty(mockProc, 'killed', { value: true, writable: true, configurable: true });
      return true;
    });
    mockProc.stdout = Object.assign(new EventEmitter(), {
      resume: vi.fn(),
      pause: vi.fn(),
      setEncoding: vi.fn(),
      [Symbol.asyncIterator]: undefined,
    }) as unknown as ChildProcess['stdout'];
    mockProc.stderr = Object.assign(new EventEmitter(), {
      resume: vi.fn(),
      pause: vi.fn(),
      setEncoding: vi.fn(),
      [Symbol.asyncIterator]: undefined,
    }) as unknown as ChildProcess['stderr'];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.CN_API_KEY;
  });

  describe('startTestRunnerBackend', () => {
    it('should throw when test-runner-backend is not found', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue(undefined);

      await expect(startTestRunnerBackend({ port: 3000 })).rejects.toThrow('test-runner-backend not found');
    });

    it('should throw when CN_API_KEY is not set', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      delete process.env.CN_API_KEY;

      await expect(startTestRunnerBackend({ port: 3000 })).rejects.toThrow('CN_API_KEY');
    });

    it('should throw when CN_API_KEY is empty', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = '   ';

      await expect(startTestRunnerBackend({ port: 3000 })).rejects.toThrow(
        'CN_API_KEY environment variable is set but empty',
      );
    });

    it('should start with a short CN_API_KEY rather than fail to redact it', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'abc';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const started = startTestRunnerBackend({ port: 3000 });
      setImmediate(() => {
        mockProc.emit('spawn');
      });

      await expect(started).resolves.toBeDefined();
    }, 10000);

    it("should check the CN_API_KEY the backend gets, which the app's env can set", async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';

      await expect(
        startTestRunnerBackend({ port: 3000, serviceOptions: { env: { CN_API_KEY: '   ' } } }),
      ).rejects.toMatchObject({ message: expect.stringContaining('CN_API_KEY environment variable is set but empty') });

      delete process.env.CN_API_KEY;
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);
      const started = startTestRunnerBackend({
        port: 3000,
        serviceOptions: { env: { CN_API_KEY: 'key-from-app-env-1234' } },
      });
      setImmediate(() => {
        mockProc.emit('spawn');
      });
      await started;

      expect(vi.mocked(spawn).mock.calls.at(-1)?.[2]?.env).toMatchObject({ CN_API_KEY: 'key-from-app-env-1234' });
    }, 10000);

    it('should start backend with correct environment', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({ port: 3000 });

      setImmediate(() => {
        mockProc.emit('spawn');
      });

      const result = await promise;

      expect(spawn).toHaveBeenCalledWith(
        '/mock/backend',
        ['--port', '3000'],
        expect.objectContaining({
          stdio: ['ignore', 'pipe', 'pipe'],
          env: expect.objectContaining({
            CN_API_KEY: 'test-api-key-long-enough',
            PORT: '3000',
          }),
        }),
      );
      expect(result.proc).toBe(mockProc);
      expect(result.port).toBe(3000);
    }, 10000);

    it("should pass the app's env to the backend, which launches the app, and keep its own PORT", async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({
        port: 3000,
        serviceOptions: { env: { APP_FLAG: 'on', PORT: '9999' } },
      });
      setImmediate(() => {
        mockProc.emit('spawn');
      });
      await promise;

      expect(vi.mocked(spawn).mock.calls[0][2]?.env).toMatchObject({
        CN_API_KEY: 'test-api-key-long-enough',
        APP_FLAG: 'on',
        PORT: '3000',
      });
    }, 10000);

    it("should set the env it's given, such as the data directory, over the app's env", async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({
        port: 3000,
        serviceOptions: { env: { APP_FLAG: 'on', TAURI_DATA_DIR: '/user/data' } },
        env: { TAURI_DATA_DIR: '/isolated', PORT: '9999' },
      });
      setImmediate(() => {
        mockProc.emit('spawn');
      });
      await promise;

      expect(vi.mocked(spawn).mock.calls[0][2]?.env).toMatchObject({
        APP_FLAG: 'on',
        TAURI_DATA_DIR: '/isolated',
        PORT: '3000',
      });
    }, 10000);

    it('should resolve when the process spawns, before any stdout line', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({ port: 3000 });

      setImmediate(() => {
        mockProc.emit('spawn');
      });

      const result = await promise;
      expect(result.port).toBe(3000);
    }, 10000);

    it('should keep the log-capture pipes flowing after ready (never pause them)', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({
        port: 3000,
        serviceOptions: { captureBackendLogs: true },
      });

      setImmediate(() => {
        mockProc.emit('spawn');
      });

      await promise;

      // Readiness must never pause a pipe — that would drop the forwarded app logs mid-test.
      expect(mockProc.stdout?.pause).not.toHaveBeenCalled();
      expect(mockProc.stderr?.pause).not.toHaveBeenCalled();
    }, 10000);

    it('should reject if process exits with error', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({ port: 3000 });

      setTimeout(() => {
        mockProc.emit('exit', 1);
      }, 10);

      await expect(promise).rejects.toThrow('exited with code 1');
    });

    it('should reject if process emits error during startup', async () => {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);

      const promise = startTestRunnerBackend({ port: 3000 });

      setTimeout(() => {
        mockProc.emit('error', new Error('ENOENT'));
      }, 10);

      await expect(promise).rejects.toThrow('Failed to start test-runner-backend');
    });
  });

  describe('killing an orphaned backend', () => {
    async function startWithPortHeldBy(psOutput: string) {
      vi.mocked(driverManager.findTestRunnerBackend).mockReturnValue('/mock/backend');
      process.env.CN_API_KEY = 'test-api-key-long-enough';
      vi.mocked(execFileSync).mockImplementation((file) => (file === 'lsof' ? '4242\n' : psOutput));
      vi.mocked(spawn).mockReturnValue(mockProc as ChildProcess);
      const kill = vi.spyOn(process, 'kill').mockReturnValue(true);
      setImmediate(() => mockProc.emit('spawn'));
      await startTestRunnerBackend({ port: 3000 });
      return kill;
    }

    it.each([
      ['an npm', '/app/node_modules/.bin/test-runner-backend'],
      ['a pnpm', '/app/node_modules/.bin/../.pnpm/x/node_modules/@crabnebula/test-runner-backend/cli.js'],
    ])('should kill a backend started from %s install whose run has ended', async (_, script) => {
      const kill = await startWithPortHeldBy(`    1 node ${script} --port 3000\n`);
      expect(kill).toHaveBeenCalledWith(4242, 'SIGKILL');
    });

    it.each([
      ['another program', '    1 node /app/node_modules/.bin/vite --port 3000\n'],
      ['a program in a folder named after it', '    1 node /work/test-runner-backend-demo/server.js --port 3000\n'],
      ["another run's backend", ' 9000 node /app/node_modules/.bin/test-runner-backend --port 3000\n'],
    ])('should leave %s running', async (_, psOutput) => {
      const kill = await startWithPortHeldBy(psOutput);
      expect(kill).not.toHaveBeenCalled();
    });

    it('should look only for processes listening on the port, not clients connected to it', async () => {
      await startWithPortHeldBy('');
      expect(execFileSync).toHaveBeenCalledWith('lsof', expect.arrayContaining(['-sTCP:LISTEN']), expect.anything());
    });
  });

  describe('stopTestRunnerBackend', () => {
    it('should return early if the process has already exited', async () => {
      Object.assign(mockProc, { exitCode: 0 });

      await stopTestRunnerBackend(mockProc as ChildProcess);

      expect(mockProc.kill).not.toHaveBeenCalled();
    });

    it('should send SIGTERM for graceful shutdown', async () => {
      const stopPromise = stopTestRunnerBackend(mockProc as ChildProcess);

      setTimeout(() => {
        mockProc.emit('exit', 0);
      }, 10);

      await stopPromise;

      expect(mockProc.kill).toHaveBeenCalledWith('SIGTERM');
    });

    it('should send SIGKILL if the process ignores SIGTERM, then wait for it to exit', async () => {
      vi.useFakeTimers();
      try {
        let settled = false;
        const stopPromise = stopTestRunnerBackend(mockProc as ChildProcess).then(() => {
          settled = true;
        });
        await vi.advanceTimersByTimeAsync(5000);
        expect(mockProc.kill).toHaveBeenCalledWith('SIGKILL');
        expect(settled).toBe(false);

        mockProc.emit('exit', null, 'SIGKILL');
        await stopPromise;
      } finally {
        vi.useRealTimers();
      }
    });

    it('should not reject when the kill itself fails', async () => {
      mockProc.kill = vi.fn(() => {
        throw new Error('kill EPERM');
      });

      await expect(stopTestRunnerBackend(mockProc as ChildProcess)).resolves.toBeUndefined();
    });
  });

  describe('waitTestRunnerBackendReady', () => {
    it('should resolve when port is accepting connections', async () => {
      onConnect = (socket) => setImmediate(() => socket.emit('connect'));

      await expect(waitTestRunnerBackendReady('127.0.0.1', 3000, 5000)).resolves.toBeUndefined();
    });

    it('should reject after timeout when connection is refused', async () => {
      vi.useFakeTimers();

      onConnect = (socket) => setImmediate(() => socket.emit('error', new Error('ECONNREFUSED')));

      const promise = waitTestRunnerBackendReady('127.0.0.1', 1, 500);
      // Prevent unhandled rejection while timers advance
      let rejection: Error | undefined;
      promise.catch((err: Error) => {
        rejection = err;
      });

      await vi.advanceTimersByTimeAsync(600);

      expect(rejection).toBeDefined();
      expect(rejection?.message).toContain('did not become ready within 500ms');

      vi.useRealTimers();
    });

    it('should retry and eventually connect', async () => {
      vi.useFakeTimers();

      let connectAttempts = 0;
      onConnect = (socket) => {
        connectAttempts++;
        setImmediate(() => {
          if (connectAttempts < 3) {
            socket.emit('error', new Error('ECONNREFUSED'));
          } else {
            socket.emit('connect');
          }
        });
      };

      const promise = waitTestRunnerBackendReady('127.0.0.1', 3000, 5000);

      await vi.advanceTimersByTimeAsync(500);

      await expect(promise).resolves.toBeUndefined();
      expect(connectAttempts).toBeGreaterThanOrEqual(3);

      vi.useRealTimers();
    });
  });

  describe('isTestRunnerBackendHealthy', () => {
    it('should return true when backend is accepting connections', async () => {
      onConnect = (socket) => setImmediate(() => socket.emit('connect'));

      const healthy = await isTestRunnerBackendHealthy('127.0.0.1', 3000);
      expect(healthy).toBe(true);
    });

    it('should return false when backend is not accepting connections', async () => {
      onConnect = (socket) => setImmediate(() => socket.emit('error', new Error('ECONNREFUSED')));

      const healthy = await isTestRunnerBackendHealthy('127.0.0.1', 1);
      expect(healthy).toBe(false);
    });
  });
});
