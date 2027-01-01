import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));

import { spawn } from 'node:child_process';

import { quoteForCmd } from '../src/cmdLine.js';
import { DriverProcess } from '../src/driverProcess.js';

const NATIVE_DRIVER = 'C:\\Program Files (x86)\\EdgeDriver\\msedgedriver.exe';
const originalPlatform = process.platform;

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true });
}

// Already exited, so start() rejects on its first readiness check without touching the network
function exitedProcess() {
  return Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 1,
    killed: false,
    exitCode: 1,
    signalCode: null,
  });
}

async function startWith(driverPath: string, options: { env?: NodeJS.ProcessEnv; nativeDriverPath?: string } = {}) {
  vi.mocked(spawn).mockReturnValue(exitedProcess() as never);
  await expect(
    new DriverProcess().start({
      mode: 'single',
      identifier: 'driver',
      port: 4444,
      nativePort: 4445,
      driverPath,
      nativeDriverPath: options.nativeDriverPath ?? NATIVE_DRIVER,
      env: options.env,
    }),
  ).rejects.toMatchObject({ message: 'driver [driver] process died during startup' });
  return vi.mocked(spawn).mock.calls[0] as unknown[];
}

// Starts on its startup marker, and exits when it's killed or taskkill ends it
async function startRunning(driverPath: string) {
  const proc = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    pid: 4321,
    killed: false,
    exitCode: null as number | null,
    signalCode: null,
    kill: vi.fn(() => {
      exit();
      return true;
    }),
  });
  const exit = () =>
    setImmediate(() => {
      proc.exitCode = 0;
      proc.emit('exit', 0, null);
    });
  vi.mocked(spawn).mockImplementation(((command: string) => {
    if (command === 'taskkill') {
      const taskkill = new EventEmitter();
      setImmediate(() => {
        taskkill.emit('exit', 0);
        exit();
      });
      return taskkill;
    }
    return proc;
  }) as never);

  const driver = new DriverProcess();
  const started = driver.start({
    mode: 'single',
    identifier: 'driver',
    port: 1,
    nativePort: 2,
    driverPath,
    startupMarkers: ['ready'],
  });
  proc.stdout.write('ready\n');
  await started;
  return { driver, proc };
}

describe('quoteForCmd', () => {
  it('should quote an argument with a space or a cmd.exe special character', () => {
    expect(quoteForCmd('C:\\Users\\Jane Smith\\driver.cmd')).toBe('"C:\\Users\\Jane Smith\\driver.cmd"');
    expect(quoteForCmd('C:\\a&b\\driver.cmd')).toBe('"C:\\a&b\\driver.cmd"');
  });

  it('should leave a plain argument alone', () => {
    expect(quoteForCmd('--port')).toBe('--port');
  });

  it('should re-quote an argument the caller already quoted, rather than trust it', () => {
    expect(quoteForCmd('"C:\\Program Files\\driver.exe"')).toBe('"C:\\Program Files\\driver.exe"');
  });
});

describe('DriverProcess.start', () => {
  afterEach(() => {
    setPlatform(originalPlatform);
    vi.clearAllMocks();
  });

  it('should start a Windows .exe driver directly, with its arguments as they are', async () => {
    setPlatform('win32');
    const driverPath = 'C:\\Users\\Jane Smith\\.cargo\\bin\\tauri-driver.exe';

    const [command, args, options] = await startWith(driverPath);

    expect(command).toBe(driverPath);
    expect(args).toEqual(['--port', '4444', '--native-port', '4445', '--native-driver', NATIVE_DRIVER]);
    expect(options).not.toHaveProperty('shell');
  });

  it("should drop a caller's quotes around a path when no cmd.exe is there to strip them", async () => {
    setPlatform('win32');

    const [command, args] = await startWith('"C:\\Program Files\\tauri-driver.exe"', {
      nativeDriverPath: `"${NATIVE_DRIVER}"`,
    });

    expect(command).toBe('C:\\Program Files\\tauri-driver.exe');
    expect(args).toContain(NATIVE_DRIVER);
  });

  it('should run a .cmd shim through cmd.exe as one quoted command line', async () => {
    setPlatform('win32');
    const driverPath = 'C:\\Users\\Jane Smith\\app\\node_modules\\.bin\\tauri-driver.cmd';

    const [command, options] = await startWith(driverPath);

    expect(command).toBe(
      `${quoteForCmd(driverPath)} --port 4444 --native-port 4445 --native-driver "${NATIVE_DRIVER}"`,
    );
    expect(options).toMatchObject({ shell: true });
  });

  it('should start the driver directly elsewhere', async () => {
    setPlatform('linux');

    const [command, args, options] = await startWith('/opt/my drivers/tauri-driver');

    expect(command).toBe('/opt/my drivers/tauri-driver');
    expect(args).toContain(NATIVE_DRIVER);
    expect(options).not.toHaveProperty('shell');
  });

  it("should set the driver's env over process.env, replacing a variable whatever its case on Windows", async () => {
    setPlatform('win32');
    const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
    const userKey = pathKey === 'PATH' ? 'Path' : 'PATH';

    const [, , options] = await startWith('C:\\drivers\\tauri-driver.exe', {
      env: { [userKey]: 'C:\\tools', APP_FLAG: 'on' },
    });

    const { env } = options as { env: NodeJS.ProcessEnv };
    expect(env).toMatchObject({ [userKey]: 'C:\\tools', APP_FLAG: 'on' });
    expect(env).not.toHaveProperty(pathKey);
  });

  it('should kill a running driver process on POSIX when an error marker rejects startup', async () => {
    setPlatform('linux');
    const proc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      pid: 4321,
      killed: false,
      exitCode: null as number | null,
      signalCode: null as NodeJS.Signals | null,
      kill: vi.fn((signal?: NodeJS.Signals) => {
        setImmediate(() => {
          proc.signalCode = signal ?? 'SIGTERM';
          proc.emit('exit', null, proc.signalCode);
        });
        return true;
      }),
    });
    vi.mocked(spawn).mockReturnValue(proc as never);

    const driver = new DriverProcess();
    vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

    const started = driver.start({
      mode: 'single',
      identifier: 'driver',
      port: 4444,
      nativePort: 4445,
      driverPath: '/usr/bin/tauri-driver',
      errorMarkers: ['can not listen'],
    });
    proc.stderr.write('Error: can not listen on port 4444\n');

    await expect(started).rejects.toThrow('can not listen');
    expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
    expect(proc.kill).not.toHaveBeenCalledWith('SIGKILL');
  });

  it('should force-kill with SIGKILL on POSIX when a failed driver ignores SIGTERM', async () => {
    setPlatform('linux');
    vi.stubEnv('CI', '');
    vi.useFakeTimers();
    try {
      const proc = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        pid: 4321,
        killed: false,
        exitCode: null as number | null,
        signalCode: null as NodeJS.Signals | null,
        kill: vi.fn((signal?: NodeJS.Signals) => {
          if (signal === 'SIGKILL') {
            proc.signalCode = 'SIGKILL';
            proc.emit('exit', null, 'SIGKILL');
          }
          return true;
        }),
      });
      vi.mocked(spawn).mockReturnValue(proc as never);

      const driver = new DriverProcess();
      vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

      let settled = false;
      const outcome = driver
        .start({
          mode: 'single',
          identifier: 'driver',
          port: 4444,
          nativePort: 4445,
          driverPath: '/usr/bin/tauri-driver',
          errorMarkers: ['can not listen'],
        })
        .then(
          () => {
            settled = true;
            return undefined;
          },
          (error: unknown) => {
            settled = true;
            return error;
          },
        );

      proc.stderr.write('Error: can not listen on port 4444\n');
      await vi.advanceTimersByTimeAsync(0);

      expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
      expect(proc.kill).not.toHaveBeenCalledWith('SIGKILL');
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(5_000);
      expect(await outcome).toMatchObject({ message: expect.stringContaining('can not listen') });
      expect(proc.kill).toHaveBeenCalledWith('SIGKILL');
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });

  it('should reject after the force-kill timeout if a failed driver never emits exit', async () => {
    setPlatform('linux');
    vi.stubEnv('CI', '');
    vi.useFakeTimers();
    try {
      const proc = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        pid: 4321,
        killed: false,
        exitCode: null as number | null,
        signalCode: null as NodeJS.Signals | null,
        kill: vi.fn(() => true),
      });
      vi.mocked(spawn).mockReturnValue(proc as never);

      const driver = new DriverProcess();
      vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

      const outcome = driver
        .start({
          mode: 'single',
          identifier: 'driver',
          port: 4444,
          nativePort: 4445,
          driverPath: '/usr/bin/tauri-driver',
          errorMarkers: ['can not listen'],
        })
        .then(
          () => undefined,
          (error: unknown) => error,
        );

      proc.stderr.write('Error: can not listen on port 4444\n');
      await vi.advanceTimersByTimeAsync(5_000);
      expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
      expect(proc.kill).toHaveBeenCalledWith('SIGKILL');

      await vi.advanceTimersByTimeAsync(5_000);
      expect(await outcome).toMatchObject({ message: expect.stringContaining('can not listen') });
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });

  it('should kill the Windows process tree when an error marker rejects startup', async () => {
    setPlatform('win32');
    const proc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      pid: 4321,
      killed: false,
      exitCode: null as number | null,
      signalCode: null,
      kill: vi.fn(() => true),
    });
    vi.mocked(spawn).mockImplementation(((command: string) => {
      if (command === 'taskkill') {
        const taskkill = new EventEmitter();
        setImmediate(() => {
          taskkill.emit('exit', 0);
          proc.exitCode = 1;
          proc.emit('exit', 1, null);
        });
        return taskkill;
      }
      return proc;
    }) as never);

    const driver = new DriverProcess();
    vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

    const started = driver.start({
      mode: 'single',
      identifier: 'driver',
      port: 4444,
      nativePort: 4445,
      driverPath: 'C:\\drivers\\tauri-driver.exe',
      errorMarkers: ['can not listen'],
    });
    proc.stderr.write('Error: can not listen on port 4444\n');

    await expect(started).rejects.toThrow('can not listen');
    expect(spawn).toHaveBeenCalledWith('taskkill', ['/pid', '4321', '/T', '/F'], { stdio: 'ignore' });
  });

  it('should kill a running driver when readiness polling times out', async () => {
    setPlatform('linux');
    vi.useFakeTimers();
    try {
      const proc = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        pid: 4321,
        killed: false,
        exitCode: null as number | null,
        signalCode: null as NodeJS.Signals | null,
        kill: vi.fn((signal?: NodeJS.Signals) => {
          proc.signalCode = signal ?? 'SIGTERM';
          proc.emit('exit', null, proc.signalCode);
          return true;
        }),
      });
      vi.mocked(spawn).mockReturnValue(proc as never);

      const driver = new DriverProcess();
      vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

      const outcome = driver
        .start({
          mode: 'single',
          identifier: 'driver',
          port: 4444,
          nativePort: 4445,
          driverPath: '/usr/bin/tauri-driver',
        })
        .then(
          () => undefined,
          (error: unknown) => error,
        );

      await vi.advanceTimersByTimeAsync(10_200);
      expect(await outcome).toMatchObject({
        message: expect.stringContaining('failed to become ready within 10000ms'),
      });
      expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
    } finally {
      vi.useRealTimers();
    }
  });

  it('should not try to kill when spawn fails with an error event and no pid', async () => {
    setPlatform('win32');
    const proc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      pid: undefined,
      killed: false,
      exitCode: null as number | null,
      signalCode: null,
      kill: vi.fn(() => true),
    });
    vi.mocked(spawn).mockReturnValue(proc as never);

    const driver = new DriverProcess();
    vi.spyOn(driver as unknown as { isPortOpen: () => Promise<boolean> }, 'isPortOpen').mockResolvedValue(false);

    const started = driver.start({
      mode: 'single',
      identifier: 'driver',
      port: 4444,
      nativePort: 4445,
      driverPath: 'C:\\missing\\tauri-driver.exe',
    });
    proc.emit('error', new Error('ENOENT'));

    await expect(started).rejects.toThrow('ENOENT');
    expect(proc.kill).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalledWith('taskkill', expect.anything(), expect.anything());
  });
});

describe('DriverProcess.stop', () => {
  afterEach(() => {
    setPlatform(originalPlatform);
    vi.clearAllMocks();
  });

  it("should end a Windows driver's whole process tree when cmd.exe started it", async () => {
    setPlatform('win32');
    const { driver, proc } = await startRunning('C:\\app\\node_modules\\.bin\\tauri-driver.cmd');

    await driver.stop();

    expect(spawn).toHaveBeenCalledWith('taskkill', ['/pid', '4321', '/T', '/F'], { stdio: 'ignore' });
    expect(proc.kill).not.toHaveBeenCalled();
  });

  it("should end a Windows .exe driver's whole process tree instead of sending SIGTERM", async () => {
    setPlatform('win32');
    const { driver, proc } = await startRunning('C:\\drivers\\tauri-driver.exe');

    await driver.stop();

    expect(spawn).toHaveBeenCalledWith('taskkill', ['/pid', '4321', '/T', '/F'], { stdio: 'ignore' });
    expect(proc.kill).not.toHaveBeenCalled();
  });

  it('should fall back to proc.kill on Windows when the driver process has no pid', async () => {
    setPlatform('win32');
    const { driver, proc } = await startRunning('C:\\drivers\\tauri-driver.exe');
    (proc as { pid: number | undefined }).pid = undefined;

    await driver.stop();

    expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
    expect(spawn).not.toHaveBeenCalledWith('taskkill', expect.anything(), expect.anything());
  });

  it('should send SIGTERM to a driver on non-Windows platforms', async () => {
    setPlatform('linux');
    const { driver, proc } = await startRunning('/usr/local/bin/tauri-driver');

    await driver.stop();

    expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
    expect(spawn).not.toHaveBeenCalledWith('taskkill', expect.anything(), expect.anything());
  });
});
