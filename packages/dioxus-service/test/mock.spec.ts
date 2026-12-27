import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { execute, markAsEmbedded } from '../src/commands/execute.js';
import { mock } from '../src/commands/mock.js';
import { createMock } from '../src/mock.js';
import mockStore from '../src/mockStore.js';
import { createFakeMultiremote } from './commands/multiremoteFakes.js';
import { makeWebview, makeWebviewBrowser } from './fakeWebview.js';

function makeBrowser(): WebdriverIO.Browser {
  const browser = { execute: vi.fn().mockResolvedValue(undefined) } as unknown as WebdriverIO.Browser;
  markAsEmbedded(browser);
  return browser;
}

describe('createMock', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  afterEach(() => {
    mockStore.clear();
    vi.restoreAllMocks();
  });

  it('should return an object flagged as a DioxusMock', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    expect((m as unknown as { __isDioxusMock: boolean }).__isDioxusMock).toBe(true);
  });

  it('should name the outer mock dioxus.<command>', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    expect(m.getMockName()).toBe('dioxus.greet');
  });

  it('should register the inner mock via browser.execute', async () => {
    const browser = makeBrowser();
    await createMock('greet', browser);
    expect(browser.execute).toHaveBeenCalled();
    const [firstScript] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(firstScript).toContain('dioxus.greet');
    expect(firstScript).toContain('__wdio_spy__');
  });

  it('should store the mock under the browser it was created on', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    expect(mockStore.getMock(browser, 'dioxus.greet')).toBe(m);
  });

  it('should expose async lifecycle methods', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);

    expect(typeof m.mockImplementation).toBe('function');
    expect(typeof m.mockImplementationOnce).toBe('function');
    expect(typeof m.mockReturnValue).toBe('function');
    expect(typeof m.mockReturnValueOnce).toBe('function');
    expect(typeof m.mockResolvedValue).toBe('function');
    expect(typeof m.mockResolvedValueOnce).toBe('function');
    expect(typeof m.mockRejectedValue).toBe('function');
    expect(typeof m.mockRejectedValueOnce).toBe('function');
    expect(typeof m.mockClear).toBe('function');
    expect(typeof m.mockReset).toBe('function');
    expect(typeof m.mockRestore).toBe('function');
    expect(typeof m.mockReturnThis).toBe('function');
    expect(typeof m.update).toBe('function');
  });

  it('should forward mockReturnValue to browser.execute with the setter script', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    vi.mocked(browser.execute).mockClear();

    await m.mockReturnValue('hello');

    const [script] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(script).toContain('mockReturnValue');
    expect(script).toContain('greet');
    expect(script).toContain('"hello"');
  });

  it('should forward mockResolvedValue to browser.execute', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    vi.mocked(browser.execute).mockClear();

    await m.mockResolvedValue({ ok: true });

    const [script] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(script).toContain('mockResolvedValue');
  });

  it('should forward mockClear to browser.execute and clear the outer mock', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    // Simulate a call landing on the outer mock so we can verify it gets cleared.
    (m as unknown as (...a: unknown[]) => unknown)('arg');
    expect(m.mock.calls.length).toBe(1);

    vi.mocked(browser.execute).mockClear();
    await m.mockClear();

    const [script] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(script).toContain('mockClear');
    expect(m.mock.calls.length).toBe(0);
  });

  it('should remove the mock from the store on mockRestore', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    expect(mockStore.getMocks(browser)).toHaveLength(1);

    await m.mockRestore();
    expect(mockStore.getMocks(browser)).toHaveLength(0);
  });

  it('should still remove the mock from the store when the restore call fails', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    vi.mocked(browser.execute).mockRejectedValueOnce(new Error('invalid session id'));

    await expect(m.mockRestore()).rejects.toMatchObject({ message: 'invalid session id' });

    expect(mockStore.getMocks(browser)).toHaveLength(0);
  });

  it('should retry a failed unregistration, then stop once it succeeds', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    vi.mocked(browser.execute)
      .mockClear()
      .mockRejectedValueOnce(new Error('page closed'))
      .mockResolvedValueOnce(undefined);

    await expect(m.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
    await m.mockRestore();
    await m.mockRestore();

    expect(browser.execute).toHaveBeenCalledTimes(2);
  });

  it('should leave a newer mock of the command alone on repeat or post-failure retry', async () => {
    const browser = makeBrowser();
    const old = await createMock('greet', browser);
    vi.mocked(browser.execute).mockRejectedValueOnce(new Error('page closed'));
    await expect(old.mockRestore()).rejects.toMatchObject({ message: 'page closed' });
    const newer = await createMock('greet', browser);
    vi.mocked(browser.execute).mockClear();

    await old.mockRestore();

    expect(browser.execute).not.toHaveBeenCalled();
    expect(mockStore.getMocks(browser)).toEqual([['dioxus.greet', newer]]);

    await newer.mockRestore();
    const newest = await createMock('greet', browser);
    vi.mocked(browser.execute).mockClear();

    await newer.mockRestore();

    expect(browser.execute).not.toHaveBeenCalled();
    expect(mockStore.getMocks(browser)).toEqual([['dioxus.greet', newest]]);
  });

  it('should keep the outer calls and the name when the reset call fails', async () => {
    const browser = makeBrowser();
    const m = await createMock('greet', browser);
    (m as unknown as (...a: unknown[]) => unknown)('arg');
    vi.mocked(browser.execute).mockClear().mockRejectedValueOnce(new Error('invalid session id'));

    await expect(m.mockReset()).rejects.toMatchObject({ message: 'invalid session id' });

    expect(m.mock.calls).toHaveLength(1);
    expect(m.getMockName()).toBe('dioxus.greet');
    expect(browser.execute).toHaveBeenCalledOnce();
  });

  it('should append new inner-mock calls to the outer state on update()', async () => {
    const browser = makeBrowser();
    // Registration call (returns undefined). Then read-call data returns
    // one inner call.
    vi.mocked(browser.execute)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        __wdio_value__: {
          calls: [['arg1']],
          results: [{ type: 'return', value: 42 }],
          invocationCallOrder: [1],
        },
      });

    const m = await createMock('greet', browser);
    await m.update();

    expect(m.mock.calls).toEqual([['arg1']]);
    expect(m.mock.results).toEqual([{ type: 'return', value: 42 }]);
  });

  it('should reset the outer state when the inner shrinks', async () => {
    const browser = makeBrowser();
    vi.mocked(browser.execute)
      .mockResolvedValueOnce(undefined)
      // First update: two calls.
      .mockResolvedValueOnce({
        __wdio_value__: {
          calls: [['a'], ['b']],
          results: [
            { type: 'return', value: 1 },
            { type: 'return', value: 2 },
          ],
          invocationCallOrder: [1, 2],
        },
      })
      // Second update: inner cleared, only one call now.
      .mockResolvedValueOnce({
        __wdio_value__: {
          calls: [['c']],
          results: [{ type: 'return', value: 3 }],
          invocationCallOrder: [3],
        },
      });

    const m = await createMock('greet', browser);
    await m.update();
    expect(m.mock.calls).toEqual([['a'], ['b']]);

    await m.update();
    expect(m.mock.calls).toEqual([['c']]);
  });

  describe('in multiremote', () => {
    let fakes: ReturnType<typeof createFakeMultiremote>;

    beforeEach(() => {
      fakes = createFakeMultiremote();
      for (const instance of [fakes.browserA, fakes.browserB]) {
        markAsEmbedded(instance);
      }
    });

    it('should give each instance its own mock of the same command, registered in its own app', async () => {
      const mockA = await createMock('greet', fakes.browserA);
      const mockB = await createMock('greet', fakes.browserB);

      expect(mockB).not.toBe(mockA);
      expect(fakes.browserA.execute).toHaveBeenCalledOnce();
      expect(fakes.browserB.execute).toHaveBeenCalledOnce();
      expect(mockStore.getMock(fakes.browserA, 'dioxus.greet')).toBe(mockA);
      expect(mockStore.getMock(fakes.browserB, 'dioxus.greet')).toBe(mockB);
    });

    it("should leave the other instance's mock when one mock restores", async () => {
      const mockA = await createMock('greet', fakes.browserA);
      const mockB = await createMock('greet', fakes.browserB);
      vi.mocked(fakes.browserB.execute).mockClear();

      await mockA.mockRestore();

      expect(fakes.browserB.execute).not.toHaveBeenCalled();
      expect(mockStore.getAllMocks()).toEqual([['dioxus.greet', mockB]]);

      await mockB.mockRestore();

      expect(mockStore.getAllMocks()).toEqual([]);
    });

    it("should keep a mock made on the root apart from the instances'", async () => {
      const mockA = await createMock('greet', fakes.browserA);
      const rootMock = await createMock('greet', fakes.root as unknown as WebdriverIO.Browser);

      await rootMock.mockRestore();

      expect(mockStore.getAllMocks()).toEqual([['dioxus.greet', mockA]]);
    });
  });

  describe('withImplementation', () => {
    it('should use the implementation until an async callback settles, then restore it', async () => {
      const browser = makeWebviewBrowser(makeWebview());
      const m = await createMock('greet', browser);
      await m.mockReturnValue('default');

      const result = await m.withImplementation(
        () => 'temporary',
        async (dx) => {
          await Promise.resolve();
          return dx.invoke('greet');
        },
      );

      expect(result).toBe('temporary');
      await expect(execute(browser, (dx) => dx.invoke('greet'))).resolves.toBe('default');
    });

    it('should sync the calls made in the callback', async () => {
      const browser = makeWebviewBrowser(makeWebview());
      const m = await createMock('greet', browser);

      await m.withImplementation(
        () => 'temporary',
        (dx) => dx.invoke('greet', { name: 'a' }),
      );

      expect(m.mock.calls).toEqual([[{ name: 'a' }]]);
    });

    it('should reject with the callback error, restore the implementation and sync the calls', async () => {
      const browser = makeWebviewBrowser(makeWebview());
      const m = await createMock('greet', browser);
      await m.mockReturnValue('default');

      await expect(
        m.withImplementation(
          () => 'temporary',
          async (dx) => {
            await dx.invoke('greet', { name: 'a' });
            throw new Error('callback error');
          },
        ),
      ).rejects.toMatchObject({ message: 'callback error' });

      expect(m.mock.calls).toEqual([[{ name: 'a' }]]);
      await expect(execute(browser, (dx) => dx.invoke('greet'))).resolves.toBe('default');
    });

    it('should reject with the callback error when the sync fails too', async () => {
      const browser = makeWebviewBrowser(makeWebview());
      const m = await createMock('greet', browser);
      vi.spyOn(m, 'update').mockRejectedValue(new Error('page closed'));

      await expect(
        m.withImplementation(
          () => 'temporary',
          async () => {
            throw new Error('callback error');
          },
        ),
      ).rejects.toMatchObject({ message: 'callback error' });
    });

    it('should reject without running the callback when the window has no mock for the command', async () => {
      const win = makeWebview();
      const browser = makeWebviewBrowser(win);
      const m = await createMock('greet', browser);
      delete (win.__wdio_mocks__ as Record<string, unknown>).greet;

      await expect(
        m.withImplementation(
          () => 'temporary',
          () => {
            throw new Error('callback ran');
          },
        ),
      ).rejects.toMatchObject({ message: 'greet is not mocked in this window' });
    });
  });
});

describe('mock', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  afterEach(() => {
    mockStore.clear();
    vi.restoreAllMocks();
  });

  it('should create a mock when the command has none', async () => {
    const browser = makeBrowser();

    const m = await mock('greet', browser);

    expect(mockStore.getMock(browser, 'dioxus.greet')).toBe(m);
  });

  it('should reset and return the existing mock without registering it again', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const first = await mock('greet', browser);
    await first.mockReturnValue('mocked');
    (first as unknown as (...a: unknown[]) => unknown)('arg');
    const inner = (win.__wdio_mocks__ as Record<string, (...a: unknown[]) => unknown>).greet;

    const second = await mock('greet', browser);

    expect(second).toBe(first);
    expect(second.mock.calls).toHaveLength(0);
    expect((win.__wdio_mocks__ as Record<string, unknown>).greet).toBe(inner);
    expect(inner()).toBeUndefined();
  });

  it('should say the page reloaded without browser.url() when a browser-mode reload dropped the spy', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    await mock('greet', browser, true);
    delete win.__wdio_spy__;
    delete win.__wdio_mocks__;

    await expect(mock('greet', browser, true)).rejects.toMatchObject({
      message:
        'browser.dioxus.mock("greet"): the page was reloaded outside browser.url(), which removed the service\'s mock setup. ' +
        'Load the page with browser.url(), then call mock() again.',
    });
  });

  it('should keep the bridge error in native mode when the spy is missing', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    await mock('greet', browser);
    delete win.__wdio_spy__;
    delete win.__wdio_mocks__;

    await expect(mock('greet', browser)).rejects.toMatchObject({
      message: expect.stringContaining('wdio_dioxus_bridge::install'),
    });
  });

  it.each([
    ['native', false],
    ['browser', true],
  ])('should throw on the multiremote root in %s mode, naming the per-instance call', async (_mode, browserMode) => {
    const { root, browserA, browserB } = createFakeMultiremote();

    await expect(mock('greet', root as unknown as WebdriverIO.Browser, browserMode)).rejects.toMatchObject({
      message:
        "browser.dioxus.mock() can't be called on the multiremote root. " +
        "Call it on each instance instead: browser.getInstance('<name>').dioxus.mock('greet')",
    });
    expect(mockStore.getAllMocks()).toEqual([]);
    for (const instance of [root, browserA, browserB]) {
      expect(instance.execute).not.toHaveBeenCalled();
    }
  });

  it('should find an existing mock whose command contains script-breaking characters', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const command = 'a\u2028b\u2029</script>';
    const first = await mock(command, browser);
    const inner = (win.__wdio_mocks__ as Record<string, unknown>)[command];

    const second = await mock(command, browser);

    expect(second).toBe(first);
    expect((win.__wdio_mocks__ as Record<string, unknown>)[command]).toBe(inner);
  });

  it('should register the existing mock again when a navigation wiped it from the page', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const first = await mock('greet', browser);
    delete (win.__wdio_mocks__ as Record<string, unknown>).greet;

    const second = await mock('greet', browser);

    expect(second).toBe(first);
    expect(mockStore.getMocks(browser)).toEqual([['dioxus.greet', first]]);
    expect(typeof (win.__wdio_mocks__ as Record<string, unknown>).greet).toBe('function');
  });

  it('should share one re-registration and reset across concurrent mock() calls', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const first = await mock('greet', browser);
    delete (win.__wdio_mocks__ as Record<string, unknown>).greet;

    const executeMock = vi.mocked(browser.execute);
    const baseExecute = executeMock.getMockImplementation();
    executeMock.mockClear();
    let release!: () => void;
    let held = false;
    executeMock.mockImplementation(async (script: string, ...args: unknown[]) => {
      if (!held) {
        held = true;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return baseExecute?.(script, ...args);
    });
    const resetSpy = vi.spyOn(first, 'mockReset');

    const pending = Promise.all([mock('greet', browser), mock('greet', browser)]);
    release();
    const [a, b] = await pending;

    expect(a).toBe(first);
    expect(b).toBe(first);
    expect(executeMock).toHaveBeenCalledTimes(3);
    expect(resetSpy).toHaveBeenCalledOnce();
  });

  it('should clear the in-flight entry after a failure so a later call can retry', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const first = await mock('greet', browser);
    vi.mocked(browser.execute).mockRejectedValueOnce(new Error('page is loading'));

    const results = await Promise.allSettled([mock('greet', browser), mock('greet', browser)]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);

    const retried = await mock('greet', browser);
    expect(retried).toBe(first);
  });

  it('should not serialise concurrent calls for different commands', async () => {
    const win = makeWebview();
    const browser = makeWebviewBrowser(win);
    const mockA = await mock('cmd_a', browser);
    const mockB = await mock('cmd_b', browser);

    const executeMock = vi.mocked(browser.execute);
    const baseExecute = executeMock.getMockImplementation();
    let releaseA!: () => void;
    let held = false;
    executeMock.mockImplementation(async (script: string, ...args: unknown[]) => {
      if (!held && script.includes('"cmd_a"')) {
        held = true;
        await new Promise<void>((resolve) => {
          releaseA = resolve;
        });
      }
      return baseExecute?.(script, ...args);
    });

    const pendingA = mock('cmd_a', browser);
    expect(await mock('cmd_b', browser)).toBe(mockB);
    releaseA();
    expect(await pendingA).toBe(mockA);
  });
});
