import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SevereServiceError } from 'webdriverio';

const spawnMock = vi.fn();
const execFileSyncMock = vi.fn();
const mkdtempSyncMock = vi.fn();
const cpSyncMock = vi.fn();
const rmSyncMock = vi.fn();
const createLogCaptureMock = vi.fn();
const writeRemoteDebuggingPortMock = vi.fn();

vi.mock('node:child_process', () => ({
  spawn: (...args: unknown[]) => spawnMock(...args),
  execFileSync: (...args: unknown[]) => execFileSyncMock(...args),
}));

vi.mock('node:fs', () => ({
  mkdtempSync: (...args: unknown[]) => mkdtempSyncMock(...args),
  cpSync: (...args: unknown[]) => cpSyncMock(...args),
  rmSync: (...args: unknown[]) => rmSyncMock(...args),
}));

vi.mock('@wdio/native-core', () => ({
  createLogCapture: (...args: unknown[]) => createLogCaptureMock(...args),
}));

vi.mock('../src/electrobunConfig.js', () => ({
  writeRemoteDebuggingPort: (...args: unknown[]) => writeRemoteDebuggingPortMock(...args),
}));

import { mockPlatform, restorePlatform } from '@repo/test-utils';
import type { ResolvedElectrobunApp } from '../src/electrobunConfig.js';
import { cloneAppBundle, spawnElectrobunApp, stopElectrobunApp, waitForCdpReady } from '../src/nativeMode.js';
import type { ElectrobunServiceOptions } from '../src/types.js';

interface FakeProc extends EventEmitter {
  pid: number;
  exitCode: number | null;
  signalCode: string | null;
  stdout: EventEmitter | null;
  stderr: EventEmitter | null;
  kill: ReturnType<typeof vi.fn>;
}

function makeFakeProc(): FakeProc {
  const proc = new EventEmitter() as FakeProc;
  proc.pid = 4321;
  proc.exitCode = null;
  proc.signalCode = null;
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.kill = vi.fn();
  return proc;
}

const APP: ResolvedElectrobunApp = {
  binaryPath: '/apps/Demo.app/Contents/MacOS/Demo',
  bundlePath: '/apps/Demo.app',
  resourcesDir: '/apps/Demo.app/Contents/Resources',
  buildJsonPath: '/apps/Demo.app/Contents/Resources/build.json',
  identifier: 'com.example.demo',
};

const CLONE_PARENT = '/tmp/wdio-electrobun-bundle-xyz';
const USER_HOME = '/tmp/wdio-electrobun-home-abc';

// These suites force the platform to darwin to exercise the macOS clone/spawn paths, but
// node:path uses the RUNNER's separator regardless — so their hardcoded POSIX path
// assertions can't match on a Windows runner (the logic is OS-identical since the
// platform is mocked, and is covered on Linux/macOS; real Windows behaviour is exercised
// by the e2e suite). Skip on win32 rather than re-assert every path per separator.
// Aliased to describe.skip (not describe.skipIf) so vitest/valid-describe-callback
// doesn't trip on a curried describe modifier with no name/callback.
const describePosixPaths = process.platform === 'win32' ? describe.skip : describe;

describe('nativeMode', () => {
  let proc: FakeProc;

  beforeEach(() => {
    vi.clearAllMocks();
    proc = makeFakeProc();
    spawnMock.mockReturnValue(proc);
    // mkdtempSync is called with distinct prefixes for the bundle clone vs the
    // the per-run --user-data-dir; key the stub off the prefix so call order doesn't matter.
    mkdtempSyncMock.mockImplementation((prefix: string) => (prefix.includes('bundle') ? CLONE_PARENT : USER_HOME));
    createLogCaptureMock.mockReturnValue({ close: vi.fn() });
    mockPlatform('darwin');
    vi.stubEnv('DISPLAY', '');
    vi.stubEnv('WAYLAND_DISPLAY', '');
  });

  afterEach(() => {
    restorePlatform();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describePosixPaths('cloneAppBundle', () => {
    it('should use the APFS clonefile (cp -Rc) on darwin', () => {
      mockPlatform('darwin');

      const result = cloneAppBundle('/apps/Demo.app');

      expect(execFileSyncMock).toHaveBeenCalledWith('cp', [
        '-Rc',
        '/apps/Demo.app',
        '/tmp/wdio-electrobun-bundle-xyz/Demo.app',
      ]);
      expect(cpSyncMock).not.toHaveBeenCalled();
      expect(result).toEqual({
        cloneParentDir: CLONE_PARENT,
        clonedBundlePath: '/tmp/wdio-electrobun-bundle-xyz/Demo.app',
      });
    });

    it('should fall back to a recursive cpSync when the APFS clone fails', () => {
      mockPlatform('darwin');
      execFileSyncMock.mockImplementationOnce(() => {
        throw new Error('clonefile unsupported on this volume');
      });

      const result = cloneAppBundle('/apps/Demo.app');

      expect(execFileSyncMock).toHaveBeenCalledTimes(1);
      // The failed cp -Rc may have left a partial tree — it must be cleared before the
      // cpSync fallback so the copy never merges onto a half-written destination.
      const rmOrder = rmSyncMock.mock.invocationCallOrder[0];
      const cpOrder = cpSyncMock.mock.invocationCallOrder[0];
      expect(rmSyncMock).toHaveBeenCalledWith('/tmp/wdio-electrobun-bundle-xyz/Demo.app', {
        recursive: true,
        force: true,
      });
      expect(rmOrder).toBeLessThan(cpOrder);
      expect(cpSyncMock).toHaveBeenCalledWith('/apps/Demo.app', '/tmp/wdio-electrobun-bundle-xyz/Demo.app', {
        recursive: true,
      });
      expect(result.clonedBundlePath).toBe('/tmp/wdio-electrobun-bundle-xyz/Demo.app');
    });

    it('should use cpSync (not cp -Rc) on non-darwin platforms', () => {
      mockPlatform('linux');

      cloneAppBundle('/apps/Demo');

      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(cpSyncMock).toHaveBeenCalledWith('/apps/Demo', '/tmp/wdio-electrobun-bundle-xyz/Demo', {
        recursive: true,
      });
    });

    it('should remove the empty temp parent dir if the copy throws (no leak)', () => {
      mockPlatform('linux');
      cpSyncMock.mockImplementationOnce(() => {
        throw new Error('ENOSPC: no space left on device');
      });

      expect(() => cloneAppBundle('/apps/Demo')).toThrow('ENOSPC');
      expect(rmSyncMock).toHaveBeenCalledWith('/tmp/wdio-electrobun-bundle-xyz', { recursive: true, force: true });
    });
  });

  describePosixPaths('spawnElectrobunApp', () => {
    it('should clone the bundle and pin the port into the CLONE build.json (not the original)', () => {
      spawnElectrobunApp({
        app: APP,
        appArgs: ['--flag'],
        port: 9333,
        options: {} as ElectrobunServiceOptions,
      });

      expect(execFileSyncMock).toHaveBeenCalledWith('cp', [
        '-Rc',
        '/apps/Demo.app',
        '/tmp/wdio-electrobun-bundle-xyz/Demo.app',
      ]);
      expect(writeRemoteDebuggingPortMock).toHaveBeenCalledTimes(1);
      const [buildJsonPath, port] = writeRemoteDebuggingPortMock.mock.calls[0];
      expect(buildJsonPath).toBe('/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/Resources/build.json');
      expect(buildJsonPath).not.toBe(APP.buildJsonPath);
      expect(port).toBe(9333);
    });

    it('should remove the clone if pinning the port throws (no temp-dir leak)', () => {
      writeRemoteDebuggingPortMock.mockImplementationOnce(() => {
        throw new Error('EACCES: build.json not writable');
      });

      expect(() =>
        spawnElectrobunApp({ app: APP, appArgs: [], port: 9333, options: {} as ElectrobunServiceOptions }),
      ).toThrow('EACCES');

      expect(rmSyncMock).toHaveBeenCalledWith(CLONE_PARENT, { recursive: true, force: true });
    });

    it('should spawn the CLONED binary and pin the port WITHOUT a separate --user-data-dir', () => {
      const result = spawnElectrobunApp({
        app: APP,
        appArgs: ['--flag'],
        port: 9333,
        options: {} as ElectrobunServiceOptions,
      });

      const [binary, args] = spawnMock.mock.calls[0] as [string, string[]];
      expect(binary).toBe('/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/MacOS/Demo');
      expect(args).toEqual(['--flag']);
      // No --user-data-dir: CEF uses its own root_cache_path so the persist:default
      // partition profile is created inside the profile dir (avoids the catch-22).
      expect(writeRemoteDebuggingPortMock).toHaveBeenCalledWith(
        '/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/Resources/build.json',
        9333,
      );
      expect(result.cleanupDirs).toEqual([CLONE_PARENT]);
    });

    it('should wrap the spawn in xvfb-run on Linux (headless CI needs an X display)', () => {
      mockPlatform('linux');

      spawnElectrobunApp({ app: APP, appArgs: ['--flag'], port: 9333, options: {} as ElectrobunServiceOptions });

      const [command, args] = spawnMock.mock.calls[0] as [string, string[]];
      expect(command).toBe('xvfb-run');
      expect(args).toEqual(['-a', '/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/MacOS/Demo', '--flag']);
    });

    it('should start its own X display on X11 when only a Wayland display is set', () => {
      mockPlatform('linux');
      vi.stubEnv('WAYLAND_DISPLAY', 'wayland-0');

      spawnElectrobunApp({ app: APP, appArgs: [], port: 9333, options: {} as ElectrobunServiceOptions });

      const [command, , opts] = spawnMock.mock.calls[0] as [string, string[], { env: NodeJS.ProcessEnv }];
      expect(command).toBe('xvfb-run');
      expect(opts.env).toMatchObject({ GDK_BACKEND: 'x11', XDG_SESSION_TYPE: 'x11' });
      expect(opts.env.WAYLAND_DISPLAY).toBeUndefined();
    });

    it('should reuse an X display already set on Linux instead of starting one', () => {
      mockPlatform('linux');
      vi.stubEnv('DISPLAY', ':99');

      spawnElectrobunApp({ app: APP, appArgs: ['--flag'], port: 9333, options: {} as ElectrobunServiceOptions });

      const [command, args] = spawnMock.mock.calls[0] as [string, string[]];
      expect(command).toBe('/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/MacOS/Demo');
      expect(args).toEqual(['--flag']);
    });

    it('should take the cpSync fallback when the APFS clone fails', () => {
      execFileSyncMock.mockImplementationOnce(() => {
        throw new Error('clonefile unsupported');
      });

      spawnElectrobunApp({
        app: APP,
        appArgs: [],
        port: 9333,
        options: {} as ElectrobunServiceOptions,
      });

      expect(cpSyncMock).toHaveBeenCalledWith('/apps/Demo.app', '/tmp/wdio-electrobun-bundle-xyz/Demo.app', {
        recursive: true,
      });
      const [binary] = spawnMock.mock.calls[0] as [string];
      expect(binary).toBe('/tmp/wdio-electrobun-bundle-xyz/Demo.app/Contents/MacOS/Demo');
    });

    it('should clone with cpSync on non-darwin and spawn the cloned binary', () => {
      mockPlatform('linux');
      const linuxApp: ResolvedElectrobunApp = {
        binaryPath: '/apps/Demo/Demo',
        bundlePath: '/apps/Demo',
        resourcesDir: '/apps/Demo',
        buildJsonPath: '/apps/Demo/build.json',
      };

      spawnElectrobunApp({
        app: linuxApp,
        appArgs: [],
        port: 9333,
        options: {} as ElectrobunServiceOptions,
      });

      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(writeRemoteDebuggingPortMock).toHaveBeenCalledWith(
        '/tmp/wdio-electrobun-bundle-xyz/Demo/build.json',
        9333,
      );
      // On Linux the cloned binary is spawned under xvfb-run (headless CI display).
      const [command, args] = spawnMock.mock.calls[0] as [string, string[]];
      expect(command).toBe('xvfb-run');
      expect(args).toEqual(['-a', '/tmp/wdio-electrobun-bundle-xyz/Demo/Demo']);
    });

    it('should throw a SevereServiceError when the app has no build.json path', () => {
      const noBuildJson = { ...APP, buildJsonPath: undefined as unknown as string };

      expect(() =>
        spawnElectrobunApp({
          app: noBuildJson,
          appArgs: [],
          port: 9333,
          options: {} as ElectrobunServiceOptions,
        }),
      ).toThrow(SevereServiceError);
      expect(spawnMock).not.toHaveBeenCalled();
      expect(writeRemoteDebuggingPortMock).not.toHaveBeenCalled();
    });

    it('should merge user-supplied env over process.env', () => {
      spawnElectrobunApp({
        app: APP,
        appArgs: [],
        port: 9333,
        options: { env: { MY_FLAG: 'on' } } as ElectrobunServiceOptions,
      });

      const opts = spawnMock.mock.calls[0][2] as { env: NodeJS.ProcessEnv };
      expect(opts.env.MY_FLAG).toBe('on');
    });

    it('should not wire log capture when captureBackendLogs is off', () => {
      spawnElectrobunApp({
        app: APP,
        appArgs: [],
        port: 9333,
        options: { captureBackendLogs: false } as ElectrobunServiceOptions,
      });

      expect(createLogCaptureMock).not.toHaveBeenCalled();
    });

    it('should wire stdout + stderr log capture when captureBackendLogs is on', () => {
      const result = spawnElectrobunApp({
        app: APP,
        appArgs: [],
        port: 9333,
        options: { captureBackendLogs: true } as ElectrobunServiceOptions,
      });

      expect(createLogCaptureMock).toHaveBeenCalledTimes(2);
      expect(result.logHandlers).toHaveLength(2);
    });

    it('should not throw when the process emits a post-spawn error', () => {
      spawnElectrobunApp({
        app: APP,
        appArgs: [],
        port: 9333,
        options: {} as ElectrobunServiceOptions,
      });

      expect(() => proc.emit('error', new Error('ENOENT'))).not.toThrow();
    });
  });

  // The WebView2 (Windows native renderer) spawn path uses no node:path joins on the binary
  // (it's spawned in place), so its assertions hold on any runner regardless of separator.
  describe('spawnElectrobunApp — WebView2 (Windows native renderer)', () => {
    const winApp: ResolvedElectrobunApp = {
      binaryPath: 'C:/apps/Demo/bin/launcher.exe',
      bundlePath: 'C:/apps/Demo',
      resourcesDir: 'C:/apps/Demo/Resources',
      buildJsonPath: 'C:/apps/Demo/Resources/build.json',
      renderer: 'native',
    };

    it('should inject --remote-debugging-port via WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS and spawn the binary in place', () => {
      mockPlatform('win32');

      const result = spawnElectrobunApp({
        app: winApp,
        appArgs: ['--flag'],
        port: 9444,
        options: {} as ElectrobunServiceOptions,
      });

      const [binary, args, opts] = spawnMock.mock.calls[0] as [string, string[], { env: NodeJS.ProcessEnv }];
      expect(binary).toBe('C:/apps/Demo/bin/launcher.exe');
      expect(args).toEqual(['--flag']);
      expect(opts.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS).toBe('--remote-debugging-port=9444');
      // Per-instance WebView2 data isolation: LOCALAPPDATA redirected to a fresh temp dir
      // (the non-'bundle' mkdtemp prefix resolves to USER_HOME in the stub), tracked for teardown.
      expect(opts.env.LOCALAPPDATA).toBe(USER_HOME);
      expect(result.cleanupDirs).toEqual([USER_HOME]);
      // No CEF bundle clone / build.json pin on the WebView2 path.
      expect(execFileSyncMock).not.toHaveBeenCalled();
      expect(cpSyncMock).not.toHaveBeenCalled();
      expect(writeRemoteDebuggingPortMock).not.toHaveBeenCalled();
    });

    it("should keep the remote-debugging port first and append the user's WebView2 args", () => {
      mockPlatform('win32');

      spawnElectrobunApp({
        app: winApp,
        appArgs: [],
        port: 9444,
        options: { env: { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--lang=en-GB' } } as ElectrobunServiceOptions,
      });

      const opts = spawnMock.mock.calls[0][2] as { env: NodeJS.ProcessEnv };
      expect(opts.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS).toBe('--remote-debugging-port=9444 --lang=en-GB');
    });

    it("should let the user's env replace a variable whatever its case on Windows, but not the WebView2 ones", () => {
      mockPlatform('win32');
      vi.stubEnv('WDIO_ELECTROBUN_WV2_CASE', 'from-process');

      spawnElectrobunApp({
        app: winApp,
        appArgs: [],
        port: 9444,
        options: {
          env: {
            wdio_electrobun_wv2_case: 'from-user',
            localappdata: 'C:\\custom-local',
            webview2_additional_browser_arguments: '--lang=fr-FR',
          },
        } as ElectrobunServiceOptions,
      });

      const opts = spawnMock.mock.calls[0][2] as { env: NodeJS.ProcessEnv };
      expect(opts.env.wdio_electrobun_wv2_case).toBe('from-user');
      expect('WDIO_ELECTROBUN_WV2_CASE' in opts.env).toBe(false);
      expect(opts.env.LOCALAPPDATA).toBe(USER_HOME);
      expect('localappdata' in opts.env).toBe(false);
      expect(opts.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS).toBe('--remote-debugging-port=9444 --lang=fr-FR');
      expect('webview2_additional_browser_arguments' in opts.env).toBe(false);
    });

    it("should let the user's env replace a CEF app's variable whatever its case on Windows", () => {
      mockPlatform('win32');
      vi.stubEnv('WDIO_ELECTROBUN_CEF_CASE', 'from-process');
      const cefApp: ResolvedElectrobunApp = { ...winApp, renderer: 'cef' };

      spawnElectrobunApp({
        app: cefApp,
        appArgs: [],
        port: 9333,
        options: { env: { wdio_electrobun_cef_case: 'from-user' } } as ElectrobunServiceOptions,
      });

      const opts = spawnMock.mock.calls[0][2] as { env: NodeJS.ProcessEnv };
      expect(opts.env.wdio_electrobun_cef_case).toBe('from-user');
      expect('WDIO_ELECTROBUN_CEF_CASE' in opts.env).toBe(false);
    });
  });

  describePosixPaths('stopElectrobunApp', () => {
    it('should close log handlers, SIGTERM the live process, and remove every cleanup dir', async () => {
      const handler = { close: vi.fn() };
      // Process exits promptly after SIGTERM.
      proc.kill.mockImplementation(() => {
        proc.exitCode = 0;
        return true;
      });

      await stopElectrobunApp({
        proc: proc as unknown as import('node:child_process').ChildProcess,
        cleanupDirs: [USER_HOME, CLONE_PARENT],
        port: 9333,
        logHandlers: [handler as unknown as import('node:readline').Interface],
      });

      expect(handler.close).toHaveBeenCalled();
      expect(proc.kill).toHaveBeenCalledWith('SIGTERM');
      expect(rmSyncMock).toHaveBeenCalledWith(USER_HOME, { recursive: true, force: true });
      expect(rmSyncMock).toHaveBeenCalledWith(CLONE_PARENT, { recursive: true, force: true });
    });

    it('should SIGKILL after the grace window and wait for the reap before removing dirs', async () => {
      vi.useFakeTimers();
      try {
        proc.kill.mockImplementation((signal: string) => {
          if (signal === 'SIGKILL') {
            // OS reaps the process shortly after the kill.
            setTimeout(() => {
              proc.signalCode = 'SIGKILL';
            }, 300);
          }
          return true;
        });

        const stopPromise = stopElectrobunApp({
          proc: proc as unknown as import('node:child_process').ChildProcess,
          cleanupDirs: [USER_HOME, CLONE_PARENT],
          port: 9333,
          logHandlers: [],
        });

        await vi.advanceTimersByTimeAsync(5_000); // SIGTERM grace expires
        expect(proc.kill).toHaveBeenCalledWith('SIGKILL');
        // The reap-wait must hold rmSync until the process is gone.
        expect(rmSyncMock).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(400); // reap fires at +300
        await stopPromise;
        expect(rmSyncMock).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should skip killing an already-exited process but still remove the cleanup dirs', async () => {
      proc.exitCode = 0;

      await stopElectrobunApp({
        proc: proc as unknown as import('node:child_process').ChildProcess,
        cleanupDirs: [USER_HOME, CLONE_PARENT],
        port: 9333,
        logHandlers: [],
      });

      expect(proc.kill).not.toHaveBeenCalled();
      expect(rmSyncMock).toHaveBeenCalledTimes(2);
    });

    it('should keep removing remaining dirs when one removal fails', async () => {
      proc.exitCode = 0;
      rmSyncMock.mockImplementationOnce(() => {
        throw new Error('EBUSY');
      });

      await expect(
        stopElectrobunApp({
          proc: proc as unknown as import('node:child_process').ChildProcess,
          cleanupDirs: [USER_HOME, CLONE_PARENT],
          port: 9333,
          logHandlers: [],
        }),
      ).resolves.toBeUndefined();

      expect(rmSyncMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('stopElectrobunApp on Windows', () => {
    it('should taskkill the whole process tree instead of proc.kill-ing only the direct child', async () => {
      mockPlatform('win32');
      execFileSyncMock.mockImplementation((command: string) => {
        // taskkill reaps the tree; mark the process gone so the reap-wait doesn't spin.
        if (command === 'taskkill') {
          proc.exitCode = 0;
        }
      });

      await stopElectrobunApp({
        proc: proc as unknown as import('node:child_process').ChildProcess,
        cleanupDirs: [USER_HOME, CLONE_PARENT],
        port: 9333,
        logHandlers: [],
      });

      expect(execFileSyncMock).toHaveBeenCalledWith('taskkill', ['/pid', '4321', '/T', '/F'], { stdio: 'ignore' });
      expect(proc.kill).not.toHaveBeenCalled();
      expect(rmSyncMock).toHaveBeenCalledWith(USER_HOME, { recursive: true, force: true });
      expect(rmSyncMock).toHaveBeenCalledWith(CLONE_PARENT, { recursive: true, force: true });
    });

    it('should fall back to SIGKILL when taskkill fails', async () => {
      mockPlatform('win32');
      execFileSyncMock.mockImplementation((command: string) => {
        if (command === 'taskkill') {
          throw new Error('taskkill not found');
        }
      });
      proc.kill.mockImplementation(() => {
        proc.signalCode = 'SIGKILL';
        return true;
      });

      await stopElectrobunApp({
        proc: proc as unknown as import('node:child_process').ChildProcess,
        cleanupDirs: [USER_HOME],
        port: 9333,
        logHandlers: [],
      });

      expect(proc.kill).toHaveBeenCalledWith('SIGKILL');
      expect(rmSyncMock).toHaveBeenCalledWith(USER_HOME, { recursive: true, force: true });
    });
  });

  describe('waitForCdpReady', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('should resolve once /json reports a page target', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ type: 'page' }] });
      vi.stubGlobal('fetch', fetchMock);

      await expect(waitForCdpReady(9333, 1000)).resolves.toBeUndefined();
      expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:9333/json', expect.anything());
    });

    it('should resolve (not throw) on timeout when no page target ever appears', async () => {
      // /json responds but never lists a page target — should warn-and-proceed, not hang/throw.
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));

      await expect(waitForCdpReady(9333, 50)).resolves.toBeUndefined();
    });

    it('should resolve (not throw) when the endpoint never responds', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

      await expect(waitForCdpReady(9333, 50)).resolves.toBeUndefined();
    });
  });
});
