import { EventEmitter } from 'node:events';
import { mockPlatform, restorePlatform } from '@repo/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkEmbeddedServerAlive,
  DEFAULT_EMBEDDED_PORT,
  EMBEDDED_PORT_ENV_VAR,
  type EmbeddedDriverInfo,
  getEmbeddedPort,
  startEmbeddedDriver,
  stopEmbeddedDriver,
} from '../src/providers/embedded.js';
import type { DioxusServiceOptions } from '../src/types.js';

class FakeChildProcess extends EventEmitter {
  pid = 9999;
  exitCode: number | null = null;
  signalCode: string | null = null;
  stdout = new EventEmitter() as unknown as NodeJS.ReadableStream;
  stderr = new EventEmitter() as unknown as NodeJS.ReadableStream;
  /** Whether kill() should emit an 'exit' event (set false for spawn-error tests). */
  killEmitsExit = true;
  kill = vi.fn((signal?: string) => {
    if (this.killEmitsExit && (signal === 'SIGTERM' || signal === 'SIGKILL')) {
      this.exitCode = 0;
      this.emit('exit', 0, null);
    }
    return true;
  });
}

vi.mock('node:child_process', () => ({
  spawn: vi.fn(),
}));

const { spawn } = await import('node:child_process');

describe('getEmbeddedPort', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    Object.assign(process.env, originalEnv);
    delete process.env[EMBEDDED_PORT_ENV_VAR];
    vi.restoreAllMocks();
  });

  it('should return DEFAULT_EMBEDDED_PORT when neither the option nor the env var is set', () => {
    delete process.env[EMBEDDED_PORT_ENV_VAR];
    expect(getEmbeddedPort({} as DioxusServiceOptions)).toBe(DEFAULT_EMBEDDED_PORT);
  });

  it('should prefer the embeddedPort option over the env var', () => {
    process.env[EMBEDDED_PORT_ENV_VAR] = '5000';
    expect(getEmbeddedPort({ embeddedPort: 9876 } as DioxusServiceOptions)).toBe(9876);
  });

  it('should read the port from the env var when embeddedPort is not set', () => {
    process.env[EMBEDDED_PORT_ENV_VAR] = '5555';
    expect(getEmbeddedPort({} as DioxusServiceOptions)).toBe(5555);
  });

  it('should ignore an invalid env var value', () => {
    process.env[EMBEDDED_PORT_ENV_VAR] = 'not-a-number';
    expect(getEmbeddedPort({} as DioxusServiceOptions)).toBe(DEFAULT_EMBEDDED_PORT);
  });
});

describe('checkEmbeddedServerAlive', () => {
  afterEach(() => vi.restoreAllMocks());

  it('should return true when /status reports ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ value: { ready: true } }),
      }),
    );
    expect(await checkEmbeddedServerAlive(4444)).toBe(true);
  });

  it('should return false when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    expect(await checkEmbeddedServerAlive(4444)).toBe(false);
  });

  it('should return false when the response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    expect(await checkEmbeddedServerAlive(4444)).toBe(false);
  });
});

describe('startEmbeddedDriver', () => {
  let fakeChild: FakeChildProcess;

  beforeEach(() => {
    fakeChild = new FakeChildProcess();
    vi.mocked(spawn).mockReturnValue(fakeChild as unknown as ReturnType<typeof spawn>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    restorePlatform();
  });

  it('should reject when the app exits before the server is ready', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    const promise = startEmbeddedDriver('/app/dioxus-app', 4444, {
      startTimeout: 200,
    } as DioxusServiceOptions);

    // Simulate early process exit
    setTimeout(() => fakeChild.emit('exit', 1, null), 50);

    await expect(promise).rejects.toThrow(/exited before the embedded WebDriver server became ready/);
  });

  it('should reject when spawn fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    fakeChild.killEmitsExit = false; // kill() is called during cleanup; don't let it race with the error

    const promise = startEmbeddedDriver('/bad/path', 4444, {
      startTimeout: 200,
    } as DioxusServiceOptions);

    setTimeout(() => fakeChild.emit('error', new Error('ENOENT')), 20);

    await expect(promise).rejects.toThrow(/Failed to spawn Dioxus app/);
    await expect(promise).rejects.toThrow(/dx build --desktop/);
  });

  it('should say the server never started when nothing answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    const promise = startEmbeddedDriver('/app/dioxus-app', 4444, {
      startTimeout: 200,
    } as DioxusServiceOptions);

    await expect(promise).rejects.toThrow(/did not become ready on port 4444/);
    await expect(promise).rejects.toThrow(/nothing answered, so the server never started/);
    await expect(promise).rejects.toThrow(/calls wdio_dioxus::install\(config\) inside #\[cfg\(debug_assertions\)\]/);
  });

  it('should say the window never registered when the server is up but not ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ value: { ready: false } }),
      }),
    );

    const promise = startEmbeddedDriver('/app/dioxus-app', 4444, {
      startTimeout: 200,
    } as DioxusServiceOptions);

    await expect(promise).rejects.toThrow(/did not become ready on port 4444/);
    await expect(promise).rejects.toThrow(/window never registered with the bridge/);
    await expect(promise).rejects.toThrow(/call wdio_dioxus::on_window from it/);
  });

  it('should resolve with the process when the server becomes ready', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ value: { ready: true } }),
      }),
    );

    const info = await startEmbeddedDriver('/app/dioxus-app', 4444, {} as DioxusServiceOptions);
    expect(info.proc).toBe(fakeChild);
    expect(info.logHandlers).toBeInstanceOf(Array);
  });

  it('should give up on a status request after statusPollTimeout and send another', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        (_url: string, { signal }: { signal: AbortSignal }) =>
          new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
      )
      .mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ value: { ready: true } }) });
    vi.stubGlobal('fetch', fetchMock);

    await startEmbeddedDriver('/app/dioxus-app', 4444, { startTimeout: 3000, statusPollTimeout: 50 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('should stop waiting for a stalled status request when startTimeout runs out', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, { signal }: { signal: AbortSignal }) =>
          new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
      ),
    );

    await expect(
      startEmbeddedDriver('/app/dioxus-app', 4444, { startTimeout: 200, statusPollTimeout: 60_000 }),
    ).rejects.toThrow(/did not become ready on port 4444/);
  });

  it('should pass the port to the app in WDIO_EMBEDDED_PORT', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ value: { ready: true } }),
      }),
    );

    await startEmbeddedDriver('/app/dioxus-app', 7777, {} as DioxusServiceOptions);

    const calls = vi.mocked(spawn).mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[2]?.env?.[EMBEDDED_PORT_ENV_VAR]).toBe('7777');
  });

  it("should ignore the case of env names on Windows, and keep the service's variables", async () => {
    mockPlatform('win32');
    vi.stubEnv('WDIO_DIOXUS_CASE_TEST', 'from-process');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ value: { ready: true } }),
      }),
    );

    await startEmbeddedDriver('/app/dioxus-app', 7777, {
      env: {
        wdio_dioxus_case_test: 'from-user',
        wdio_embedded_port: '9999',
        dioxus_webview_automation: 'false',
      },
    } as DioxusServiceOptions);

    const calls = vi.mocked(spawn).mock.calls;
    const spawnedEnv = calls[calls.length - 1][2]?.env ?? {};
    expect(spawnedEnv.wdio_dioxus_case_test).toBe('from-user');
    expect('WDIO_DIOXUS_CASE_TEST' in spawnedEnv).toBe(false);
    expect(spawnedEnv[EMBEDDED_PORT_ENV_VAR]).toBe('7777');
    expect('wdio_embedded_port' in spawnedEnv).toBe(false);
    expect(spawnedEnv.DIOXUS_WEBVIEW_AUTOMATION).toBe('true');
    expect('dioxus_webview_automation' in spawnedEnv).toBe(false);
  });
});

describe('stopEmbeddedDriver', () => {
  afterEach(() => vi.restoreAllMocks());

  it('should send SIGTERM and resolve once the app exits', async () => {
    const fakeChild = new FakeChildProcess();
    const info: EmbeddedDriverInfo = { proc: fakeChild as unknown as EmbeddedDriverInfo['proc'], logHandlers: [] };

    await stopEmbeddedDriver(info);

    expect(fakeChild.kill).toHaveBeenCalledWith('SIGTERM');
  });

  it('should resolve when the process has no pid', async () => {
    const fakeChild = new FakeChildProcess();
    fakeChild.pid = undefined as unknown as number;
    const info: EmbeddedDriverInfo = { proc: fakeChild as unknown as EmbeddedDriverInfo['proc'], logHandlers: [] };

    await expect(stopEmbeddedDriver(info)).resolves.toBeUndefined();
  });
});
