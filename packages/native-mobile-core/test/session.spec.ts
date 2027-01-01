import { DEFAULT_TEARDOWN_TIMEOUT_MS, PROCESS_TEARDOWN_TIMEOUT_MS } from '@wdio/native-utils';
import type { Options } from '@wdio/types';
import { describe, expect, it, vi } from 'vitest';

const deleteSession = vi.fn().mockResolvedValue(undefined);
const fakeBrowser = { sessionId: 'sid', deleteSession } as unknown as WebdriverIO.Browser;
const remoteMock = vi.fn().mockResolvedValue(fakeBrowser);
vi.mock('webdriverio', () => ({ remote: (...args: unknown[]) => remoteMock(...args) }));

import { createMobileSession } from '../src/session.js';

const onPrepare = vi.fn().mockResolvedValue(undefined);
const onComplete = vi.fn().mockResolvedValue(undefined);
const before = vi.fn().mockResolvedValue(undefined);
const after = vi.fn().mockResolvedValue(undefined);
const afterSession = vi.fn().mockResolvedValue(undefined);

// FakeLauncher mirrors RN's launcher, which owns Metro and stops it in onComplete.
class FakeLauncher {
  constructor(
    public options: unknown,
    public capability: unknown,
    public config: Options.Testrunner,
  ) {}
  onPrepare = onPrepare;
  onComplete = onComplete;
}
// Mirrors Flutter's launcher, which owns nothing to stop.
class NoCompleteLauncher {
  constructor(
    public options: unknown,
    public capability: unknown,
    public config: Options.Testrunner,
  ) {}
  onPrepare = onPrepare;
}
class FakeWorker {
  constructor(
    public options: unknown,
    public capability: unknown,
  ) {}
  before = before;
  after = after;
  afterSession = afterSession;
}

type TestCapability = { platformName?: string; 'wdio:testServiceOptions'?: Record<string, unknown> };

const makeSession = () =>
  createMobileSession<Record<string, unknown>, TestCapability>({
    LauncherClass: FakeLauncher as never,
    WorkerClass: FakeWorker as never,
    capabilityKey: 'wdio:testServiceOptions',
    apiName: 'test',
    logNamespace: 'test-service',
  });

const resetMocks = () => {
  onPrepare.mockClear().mockResolvedValue(undefined);
  onComplete.mockClear().mockResolvedValue(undefined);
  before.mockClear().mockResolvedValue(undefined);
  after.mockClear().mockResolvedValue(undefined);
  afterSession.mockClear().mockResolvedValue(undefined);
  deleteSession.mockClear();
  remoteMock.mockClear().mockResolvedValue(fakeBrowser);
};

describe('createMobileSession init', () => {
  it('should drive launcher.onPrepare, open the session, and call worker.before', async () => {
    resetMocks();
    const browser = await makeSession().init({ platformName: 'Android' });
    expect(onPrepare).toHaveBeenCalled();
    expect(remoteMock).toHaveBeenCalled();
    expect(before).toHaveBeenCalled();
    expect(browser).toBe(fakeBrowser);
  });

  it('should default the Appium connection to localhost:4723/', async () => {
    resetMocks();
    await makeSession().init({ platformName: 'Android' });
    expect(remoteMock).toHaveBeenCalledWith(expect.objectContaining({ hostname: 'localhost', port: 4723, path: '/' }));
  });

  it("should run the worker's onReload hook when the session is reloaded", async () => {
    resetMocks();
    const onReload = vi.fn(async () => {});
    const session = createMobileSession<Record<string, unknown>, TestCapability>({
      LauncherClass: FakeLauncher as never,
      WorkerClass: class extends FakeWorker {
        onReload = onReload;
      } as never,
      capabilityKey: 'wdio:testServiceOptions',
      apiName: 'test',
      logNamespace: 'test-service',
    });

    await session.init({ platformName: 'Android' });
    const [hook] = remoteMock.mock.calls[0][0].onReload;
    await hook('old', 'new');

    expect(onReload).toHaveBeenCalledWith('old', 'new');
  });

  it('should let the caller override the connection', async () => {
    resetMocks();
    await makeSession().init({ platformName: 'Android' }, { port: 4444, path: '/wd/hub' });
    expect(remoteMock).toHaveBeenCalledWith(expect.objectContaining({ port: 4444, path: '/wd/hub' }));
    expect(remoteMock.mock.calls[0][0]).not.toHaveProperty('connectionRetryTimeout');
  });

  it('should give the launcher and worker the global options with the capability options merged over them', async () => {
    resetMocks();
    const launchers: FakeLauncher[] = [];
    const workers: FakeWorker[] = [];
    const session = createMobileSession<Record<string, unknown>, TestCapability>({
      LauncherClass: class extends FakeLauncher {
        constructor(...args: ConstructorParameters<typeof FakeLauncher>) {
          super(...args);
          launchers.push(this);
        }
      } as never,
      WorkerClass: class extends FakeWorker {
        constructor(...args: ConstructorParameters<typeof FakeWorker>) {
          super(...args);
          workers.push(this);
        }
      } as never,
      capabilityKey: 'wdio:testServiceOptions',
      apiName: 'test',
      logNamespace: 'test-service',
    });
    await session.init(
      { platformName: 'Android', 'wdio:testServiceOptions': { devices: ['emulator-5554'] } },
      { devices: ['emulator-5556'], logDir: './logs', port: 4444, connectionRetryTimeout: 180_000 },
    );

    const expected = { devices: ['emulator-5554'], logDir: './logs' };
    expect(launchers[0].options).toEqual(expected);
    expect(workers[0].options).toEqual(expected);
  });

  it('should forward connectionRetryTimeout from globalOptions to remote()', async () => {
    resetMocks();
    await makeSession().init({ platformName: 'Android' }, { connectionRetryTimeout: 180_000 });
    expect(remoteMock).toHaveBeenCalledWith(expect.objectContaining({ connectionRetryTimeout: 180_000 }));
  });

  it('should delete the session, stop the launcher, and rethrow when worker.before fails', async () => {
    resetMocks();
    before.mockRejectedValueOnce(new Error('before boom'));
    await expect(makeSession().init({ platformName: 'Android' })).rejects.toThrow('before boom');
    expect(deleteSession).toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalled();
  });

  it('should stop the launcher when remote() fails (onPrepare already ran)', async () => {
    resetMocks();
    remoteMock.mockRejectedValueOnce(new Error('remote boom'));
    await expect(makeSession().init({ platformName: 'Android' })).rejects.toThrow('remote boom');
    expect(onComplete).toHaveBeenCalled();
  });

  it('should surface both the startup error and a launcher-cleanup failure via AggregateError', async () => {
    resetMocks();
    before.mockRejectedValueOnce(new Error('before boom'));
    onComplete.mockRejectedValueOnce(new Error('metro stop boom'));
    await expect(makeSession().init({ platformName: 'Android' })).rejects.toMatchObject({
      cause: expect.objectContaining({ message: 'before boom' }),
      errors: [
        expect.objectContaining({ message: 'before boom' }),
        expect.objectContaining({ message: 'metro stop boom' }),
      ],
    });
  });

  it('should not throw for a launcher without onComplete (e.g. Flutter) on a startup failure', async () => {
    resetMocks();
    before.mockRejectedValueOnce(new Error('before boom'));
    const session = createMobileSession<Record<string, unknown>, TestCapability>({
      LauncherClass: NoCompleteLauncher as never,
      WorkerClass: FakeWorker as never,
      capabilityKey: 'wdio:testServiceOptions',
      apiName: 'test',
      logNamespace: 'test-service',
    });
    // No onComplete to call, so the original error propagates unchanged.
    await expect(session.init({ platformName: 'Android' })).rejects.toThrow('before boom');
  });

  it('should stop the launcher without opening a session when the worker constructor throws', async () => {
    resetMocks();
    class ThrowingWorker {
      constructor() {
        throw new Error('worker ctor boom');
      }
    }
    const session = createMobileSession<Record<string, unknown>, TestCapability>({
      LauncherClass: FakeLauncher as never,
      WorkerClass: ThrowingWorker as never,
      capabilityKey: 'wdio:testServiceOptions',
      apiName: 'test',
      logNamespace: 'test-service',
    });
    await expect(session.init({ platformName: 'Android' })).rejects.toThrow('worker ctor boom');
    expect(remoteMock).not.toHaveBeenCalled(); // constructed before remote(), so no live session leaks
    expect(onComplete).toHaveBeenCalled(); // onPrepare already ran, so the launcher is stopped
  });
});

describe('createMobileSession cleanup', () => {
  it('should call worker.after, worker.afterSession, deleteSession, and launcher.onComplete in order for a managed browser', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    await session.cleanup(browser);
    expect(after).toHaveBeenCalledTimes(1);
    expect(afterSession).toHaveBeenCalledTimes(1);
    expect(deleteSession).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(after.mock.invocationCallOrder[0]).toBeLessThan(afterSession.mock.invocationCallOrder[0]);
    expect(afterSession.mock.invocationCallOrder[0]).toBeLessThan(deleteSession.mock.invocationCallOrder[0]);
    expect(deleteSession.mock.invocationCallOrder[0]).toBeLessThan(onComplete.mock.invocationCallOrder[0]);
  });

  it('should not throw when launcher.onComplete fails during cleanup (best-effort)', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    onComplete.mockRejectedValueOnce(new Error('metro stop boom'));
    await expect(session.cleanup(browser)).resolves.toBeUndefined();
  });

  it('should bound a stalled launcher.onComplete during cleanup so it cannot hang', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    onComplete.mockReturnValueOnce(new Promise<void>(() => {}));
    vi.useFakeTimers();
    try {
      const pending = session.cleanup(browser);
      await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS);
      await expect(pending).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should bound a hung worker.after, which afterSession runs again, so cleanup still finishes', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    const hang = new Promise<void>(() => {});
    after.mockReturnValueOnce(hang).mockReturnValueOnce(hang);
    afterSession.mockImplementationOnce(() => after());
    vi.useFakeTimers();
    try {
      const pending = session.cleanup(browser);
      await vi.advanceTimersByTimeAsync(2 * DEFAULT_TEARDOWN_TIMEOUT_MS);
      await expect(pending).resolves.toBeUndefined();
      expect(deleteSession).toHaveBeenCalledTimes(1);
      expect(onComplete).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should wait past the desktop teardown deadlines for a slow Appium deleteSession', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    let finishDelete: () => void = () => {};
    deleteSession.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishDelete = resolve;
      }),
    );
    vi.useFakeTimers();
    try {
      let settled = false;
      const pending = session.cleanup(browser).then(() => {
        settled = true;
      });
      await vi.advanceTimersByTimeAsync(PROCESS_TEARDOWN_TIMEOUT_MS);
      expect(settled).toBe(false);

      finishDelete();
      await pending;
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should wait past the default teardown deadline for a slow Metro stop', async () => {
    resetMocks();
    const session = makeSession();
    const browser = await session.init({ platformName: 'Android' });
    let finishStop: () => void = () => {};
    onComplete.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishStop = resolve;
      }),
    );
    vi.useFakeTimers();
    try {
      let settled = false;
      const pending = session.cleanup(browser).then(() => {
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

  it('should warn and no-op (no after, no deleteSession) for a browser it did not create', async () => {
    resetMocks();
    // A browser this factory never init()'d (not in activeLaunchers) must be left untouched — no
    // worker teardown and no deleteSession, so a double-cleanup or a foreign browser is a safe no-op.
    const foreignDelete = vi.fn().mockResolvedValue(undefined);
    await makeSession().cleanup({ sessionId: 'x', deleteSession: foreignDelete } as unknown as WebdriverIO.Browser);
    expect(after).not.toHaveBeenCalled();
    expect(foreignDelete).not.toHaveBeenCalled();
  });
});
