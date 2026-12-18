import type { TauriMock } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { mock } from '../../src/commands/mock.js';
import { createMock, registerNativeMockAgain } from '../../src/mock.js';
import mockStore from '../../src/mockStore.js';
import { createFakeMultiremote } from './multiremoteFakes.js';

vi.mock('../../src/mock.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/mock.js')>();
  return {
    ...actual,
    createMock: vi.fn(),
    registerNativeMockAgain: vi.fn(),
  };
});

afterEach(() => {
  mockStore.clear();
  vi.clearAllMocks();
  delete (globalThis as any).browser;
});

function createMockedCommand(): any {
  return {
    getMockName: () => 'tauri.get_platform_info',
    mockReset: vi.fn(),
  };
}

describe('mock Command', () => {
  let mockedCommand: any;
  let browserWithTauri: WebdriverIO.Browser;

  beforeEach(async () => {
    mockedCommand = createMockedCommand();
    browserWithTauri = {
      isMultiremote: false,
      tauri: { execute: vi.fn() },
    } as unknown as WebdriverIO.Browser;
  });

  it('should return an existing mock', async () => {
    mockStore.setMock(browserWithTauri, mockedCommand);

    const retrievedMock = await mock.call({ browser: browserWithTauri }, 'get_platform_info');
    expect(retrievedMock).toBe(mockedCommand);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('should reset an existing mock', async () => {
    mockStore.setMock(browserWithTauri, mockedCommand);

    const retrievedMock = await mock.call({ browser: browserWithTauri }, 'get_platform_info');
    expect(retrievedMock.mockReset).toHaveBeenCalled();
  });

  it('should register an existing native mock again before resetting it, as a navigation may have wiped it', async () => {
    mockStore.setMock(browserWithTauri, mockedCommand);

    await mock.call({ browser: browserWithTauri }, 'get_platform_info');

    expect(registerNativeMockAgain).toHaveBeenCalledWith(mockedCommand);
    expect((registerNativeMockAgain as Mock).mock.invocationCallOrder[0]).toBeLessThan(
      mockedCommand.mockReset.mock.invocationCallOrder[0],
    );
  });

  it('should say the page reloaded without browser.url() when the browser-mode spy is gone', async () => {
    const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    const browserModeBrowser = {
      isMultiremote: false,
      __wdioBrowserMode__: true,
      execute,
      tauri: { execute: vi.fn() },
    } as unknown as WebdriverIO.Browser;
    mockStore.setMock(browserModeBrowser, mockedCommand);

    await expect(mock.call({ browser: browserModeBrowser }, 'get_platform_info')).rejects.toMatchObject({
      message:
        'browser.tauri.mock("get_platform_info"): the page was reloaded outside browser.url(), which removed the service\'s mock setup. ' +
        'Load the page with browser.url(), then call mock() again.',
    });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('should reject with the registration error, still try the reset and keep the native mock', async () => {
    (registerNativeMockAgain as Mock).mockRejectedValueOnce(new Error('invalid session id'));
    mockedCommand.mockReset = vi.fn().mockRejectedValue(new Error('reset failed too'));
    mockStore.setMock(browserWithTauri, mockedCommand);

    await expect(mock.call({ browser: browserWithTauri }, 'get_platform_info')).rejects.toMatchObject({
      message: 'invalid session id',
    });

    expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    expect(createMock).not.toHaveBeenCalled();
    expect(mockStore.getMock(browserWithTauri, 'tauri.get_platform_info')).toBe(mockedCommand);
  });

  it('should re-register an existing browser-mode mock when navigation wiped window.__wdio_mocks__', async () => {
    const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true).mockResolvedValueOnce(undefined);
    const browserModeBrowser = {
      isMultiremote: false,
      __wdioBrowserMode__: true,
      execute,
      tauri: { execute: vi.fn() },
    } as unknown as WebdriverIO.Browser;
    mockStore.setMock(browserModeBrowser, mockedCommand);

    const retrievedMock = await mock.call({ browser: browserModeBrowser }, 'get_platform_info');

    expect(retrievedMock).toBe(mockedCommand);
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute.mock.calls[2][0]).toContain('window.__wdio_mocks__["get_platform_info"]');
    expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    expect(registerNativeMockAgain).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('should reject and keep the existing browser-mode mock when re-registering it fails', async () => {
    const execute = vi.fn().mockRejectedValueOnce(new Error('page is loading'));
    const browserModeBrowser = {
      isMultiremote: false,
      __wdioBrowserMode__: true,
      execute,
      tauri: { execute: vi.fn() },
    } as unknown as WebdriverIO.Browser;
    mockStore.setMock(browserModeBrowser, mockedCommand);

    await expect(mock.call({ browser: browserModeBrowser }, 'get_platform_info')).rejects.toMatchObject({
      message: 'page is loading',
    });

    expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    expect(createMock).not.toHaveBeenCalled();
    expect(mockStore.getMock(browserModeBrowser, 'tauri.get_platform_info')).toBe(mockedCommand);
  });

  it('should reject and keep the existing mock when resetting it fails', async () => {
    mockedCommand.mockReset = vi.fn().mockRejectedValue(new Error('invalid session id'));
    mockStore.setMock(browserWithTauri, mockedCommand);

    await expect(mock.call({ browser: browserWithTauri }, 'get_platform_info')).rejects.toMatchObject({
      message: 'invalid session id',
    });

    expect(createMock).not.toHaveBeenCalled();
    expect(mockStore.getMock(browserWithTauri, 'tauri.get_platform_info')).toBe(mockedCommand);
  });

  it('should make a fresh mock when the existing mock is dropped as its window has closed', async () => {
    mockedCommand.mockReset = vi.fn(async () => mockStore.deleteMock(browserWithTauri, 'tauri.get_platform_info'));
    mockStore.setMock(browserWithTauri, mockedCommand);
    const freshMock = createMockedCommand();
    (createMock as Mock).mockReturnValue(freshMock);

    const retrievedMock = await mock.call({ browser: browserWithTauri }, 'get_platform_info');
    expect(retrievedMock).toBe(freshMock);
    expect(mockStore.getMock(browserWithTauri, 'tauri.get_platform_info')).toBe(freshMock);
  });

  it('should throw when no browser context is available', async () => {
    await expect(mock.call({}, 'get_platform_info')).rejects.toThrow('mock requires a valid browser context');
    expect(createMock).not.toHaveBeenCalled();
  });

  describe('when there is no existing mock', () => {
    it('should create a new mock', async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      const createdMock = await mock.call({ browser: browserWithTauri }, 'get_platform_info');
      expect(createdMock.getMockName()).toBe('tauri.get_platform_info');
    });

    it("should put newly created mocks in the browser's store", async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      await mock.call({ browser: browserWithTauri }, 'get_platform_info');
      expect(mockStore.getMock(browserWithTauri, 'tauri.get_platform_info')).toBe(mockedCommand);
    });

    it('should use this.browser when it has tauri capabilities', async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      const context = { browser: browserWithTauri };
      await mock.call(context, 'get_platform_info');

      expect(createMock).toHaveBeenCalledWith('get_platform_info', browserWithTauri);
    });

    it('should fall back to globalThis.browser with tauri capabilities', async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      const globalBrowser = {
        isMultiremote: false,
        tauri: { execute: vi.fn() },
      } as unknown as WebdriverIO.Browser;
      globalThis.browser = globalBrowser as any;

      await mock.call({}, 'get_platform_info');

      expect(createMock).toHaveBeenCalledWith('get_platform_info', globalBrowser);
    });

    it('should fall back to globalThis.browser without tauri when not multiremote', async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      const globalBrowser = {
        isMultiremote: false,
      } as unknown as WebdriverIO.Browser;
      globalThis.browser = globalBrowser as any;

      await mock.call({}, 'get_platform_info');

      expect(createMock).toHaveBeenCalledWith('get_platform_info', globalBrowser);
    });

    it('should skip multiremote browser on this.browser and use globalThis.browser', async () => {
      (createMock as Mock).mockReturnValue(mockedCommand);

      const multiremoteBrowser = {
        isMultiremote: true,
        tauri: { execute: vi.fn() },
      } as unknown as WebdriverIO.MultiRemoteBrowser;

      const globalBrowser = {
        isMultiremote: false,
        tauri: { execute: vi.fn() },
      } as unknown as WebdriverIO.Browser;
      globalThis.browser = globalBrowser as any;

      const context = { browser: multiremoteBrowser };
      await mock.call(context, 'get_platform_info');

      expect(createMock).toHaveBeenCalledWith('get_platform_info', globalBrowser);
    });

    it('should propagate errors from createMock', async () => {
      (createMock as Mock).mockRejectedValue(new Error('browser.execute failed'));

      await expect(mock.call({ browser: browserWithTauri }, 'get_platform_info')).rejects.toThrow(
        'browser.execute failed',
      );
    });
  });

  describe('in multiremote', () => {
    let fakes: ReturnType<typeof createFakeMultiremote>;

    beforeEach(() => {
      fakes = createFakeMultiremote();
      for (const instance of [fakes.browserA, fakes.browserB]) {
        (instance as any).tauri = { execute: vi.fn() };
      }
      (fakes.root as any).tauri = { execute: vi.fn() };
      globalThis.browser = fakes.root as any;
      (createMock as Mock).mockImplementation(async () => createMockedCommand());
    });

    it('should give each instance its own mock of the same command, created in its own app', async () => {
      const mockA = await mock.call({ browser: fakes.browserA }, 'get_platform_info');
      const mockB = await mock.call({ browser: fakes.browserB }, 'get_platform_info');

      expect(mockB).not.toBe(mockA);
      expect(createMock).toHaveBeenNthCalledWith(1, 'get_platform_info', fakes.browserA);
      expect(createMock).toHaveBeenNthCalledWith(2, 'get_platform_info', fakes.browserB);
      expect(mockA.mockReset).not.toHaveBeenCalled();
    });

    it("should return and reset the instance's existing mock", async () => {
      const mockA = await mock.call({ browser: fakes.browserA }, 'get_platform_info');
      await mock.call({ browser: fakes.browserB }, 'get_platform_info');

      const again = await mock.call({ browser: fakes.browserA }, 'get_platform_info');

      expect(again).toBe(mockA);
      expect(mockA.mockReset).toHaveBeenCalledOnce();
      expect(createMock).toHaveBeenCalledTimes(2);
    });

    it("should keep the root's mock apart from the instances'", async () => {
      const mockA = await mock.call({ browser: fakes.browserA }, 'get_platform_info');
      const rootMock = await mock.call({ browser: fakes.root }, 'get_platform_info');

      expect(rootMock).not.toBe(mockA);
      expect(createMock).toHaveBeenLastCalledWith('get_platform_info', fakes.root);
    });

    it('should re-register missing browser-mode mocks on each multiremote instance from the root', async () => {
      (fakes.root as unknown as Record<string, boolean>).__wdioBrowserMode__ = true;
      for (const instance of [fakes.browserA, fakes.browserB]) {
        (instance.execute as Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      }
      mockStore.setMock(fakes.root as unknown as WebdriverIO.Browser, mockedCommand);

      const retrieved = await mock.call({ browser: fakes.root }, 'get_platform_info');

      expect(retrieved).toBe(mockedCommand);
      for (const instance of [fakes.browserA, fakes.browserB]) {
        expect(instance.execute).toHaveBeenCalledTimes(3);
        expect((instance.execute as Mock).mock.calls[2][0]).toContain('window.__wdio_mocks__["get_platform_info"]');
      }
      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
      expect(createMock).not.toHaveBeenCalled();
    });

    it('should never run the browser-mode check on the root itself, whose result is one entry per instance', async () => {
      (fakes.root as unknown as Record<string, boolean>).__wdioBrowserMode__ = true;
      (fakes.root as unknown as { instances: string[] }).instances = [];
      mockStore.setMock(fakes.root as unknown as WebdriverIO.Browser, mockedCommand);

      await mock.call({ browser: fakes.root }, 'get_platform_info');

      expect(fakes.root.execute).not.toHaveBeenCalled();
      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    });

    it('should re-register only on the multiremote instance whose browser-mode mock was wiped', async () => {
      (fakes.root as unknown as Record<string, boolean>).__wdioBrowserMode__ = true;
      (fakes.browserA.execute as Mock).mockResolvedValueOnce(true);
      (fakes.browserB.execute as Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      mockStore.setMock(fakes.root as unknown as WebdriverIO.Browser, mockedCommand);

      const retrieved = await mock.call({ browser: fakes.root }, 'get_platform_info');

      expect(retrieved).toBe(mockedCommand);
      expect(fakes.browserA.execute).toHaveBeenCalledTimes(1);
      expect(fakes.browserB.execute).toHaveBeenCalledTimes(3);
      expect((fakes.browserB.execute as Mock).mock.calls[2][0]).toContain('window.__wdio_mocks__["get_platform_info"]');
      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
      expect(createMock).not.toHaveBeenCalled();
    });

    it('should name the instance whose browser-mode mock could not be registered again, and still try the reset', async () => {
      (fakes.root as unknown as Record<string, boolean>).__wdioBrowserMode__ = true;
      (fakes.browserA.execute as Mock).mockResolvedValueOnce(true);
      (fakes.browserB.execute as Mock).mockRejectedValueOnce(new Error('page is loading'));
      mockStore.setMock(fakes.root as unknown as WebdriverIO.Browser, mockedCommand);

      await expect(mock.call({ browser: fakes.root }, 'get_platform_info')).rejects.toMatchObject({
        message: 'mock failed on browserB: page is loading',
      });

      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
      expect(createMock).not.toHaveBeenCalled();
    });
  });

  describe('concurrent re-registration', () => {
    it('should share one re-registration and reset across concurrent native calls', async () => {
      let release!: () => void;
      (registerNativeMockAgain as Mock).mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            release = resolve;
          }),
      );
      mockStore.setMock(browserWithTauri, mockedCommand);

      const pending = Promise.all([
        mock.call({ browser: browserWithTauri }, 'get_platform_info'),
        mock.call({ browser: browserWithTauri }, 'get_platform_info'),
      ]);
      release();
      const [first, second] = await pending;

      expect(first).toBe(mockedCommand);
      expect(second).toBe(mockedCommand);
      expect(registerNativeMockAgain).toHaveBeenCalledOnce();
      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    });

    it('should share one re-registration and reset across concurrent browser-mode calls', async () => {
      let release!: (v: boolean) => void;
      const execute = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise<boolean>((resolve) => {
              release = resolve;
            }),
        )
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(undefined);
      const browserModeBrowser = {
        isMultiremote: false,
        __wdioBrowserMode__: true,
        execute,
        tauri: { execute: vi.fn() },
      } as unknown as WebdriverIO.Browser;
      mockStore.setMock(browserModeBrowser, mockedCommand);

      const pending = Promise.all([
        mock.call({ browser: browserModeBrowser }, 'get_platform_info'),
        mock.call({ browser: browserModeBrowser }, 'get_platform_info'),
      ]);
      release(false);
      const [first, second] = await pending;

      expect(first).toBe(mockedCommand);
      expect(second).toBe(mockedCommand);
      expect(execute).toHaveBeenCalledTimes(3);
      expect(mockedCommand.mockReset).toHaveBeenCalledOnce();
    });

    it('should clear the in-flight entry after a failure so a later call can retry', async () => {
      (registerNativeMockAgain as Mock).mockRejectedValueOnce(new Error('transient'));
      mockStore.setMock(browserWithTauri, mockedCommand);

      const results = await Promise.allSettled([
        mock.call({ browser: browserWithTauri }, 'get_platform_info'),
        mock.call({ browser: browserWithTauri }, 'get_platform_info'),
      ]);
      expect(results.every((r) => r.status === 'rejected')).toBe(true);
      expect(registerNativeMockAgain).toHaveBeenCalledOnce();

      const retried = await mock.call({ browser: browserWithTauri }, 'get_platform_info');
      expect(retried).toBe(mockedCommand);
      expect(registerNativeMockAgain).toHaveBeenCalledTimes(2);
    });

    it('should not serialise concurrent calls for different commands', async () => {
      let releaseA!: () => void;
      const mockA = { getMockName: () => 'tauri.cmd_a', mockReset: vi.fn() };
      const mockB = { getMockName: () => 'tauri.cmd_b', mockReset: vi.fn() };
      mockStore.setMock(browserWithTauri, mockA as unknown as TauriMock);
      mockStore.setMock(browserWithTauri, mockB as unknown as TauriMock);
      (registerNativeMockAgain as Mock).mockImplementation((m: unknown) => {
        if (m === mockA) {
          return new Promise<void>((resolve) => {
            releaseA = resolve;
          });
        }
        return Promise.resolve();
      });

      const pendingA = mock.call({ browser: browserWithTauri }, 'cmd_a');
      const resultB = await mock.call({ browser: browserWithTauri }, 'cmd_b');
      expect(resultB).toBe(mockB);

      releaseA();
      expect(await pendingA).toBe(mockA);
    });

    it('should create one fresh mock when a concurrent call arrives during closed-window replacement', async () => {
      let markCreateStarted!: () => void;
      const createStarted = new Promise<void>((resolve) => {
        markCreateStarted = resolve;
      });
      let releaseCreate!: (m: TauriMock) => void;
      mockedCommand.mockReset = vi.fn(async () => mockStore.deleteMock(browserWithTauri, 'tauri.get_platform_info'));
      mockStore.setMock(browserWithTauri, mockedCommand);
      const freshMock = createMockedCommand();
      (createMock as Mock).mockImplementationOnce(
        () =>
          new Promise<TauriMock>((resolve) => {
            releaseCreate = resolve;
            markCreateStarted();
          }),
      );

      const firstPromise = mock.call({ browser: browserWithTauri }, 'get_platform_info');
      await createStarted;
      const secondPromise = mock.call({ browser: browserWithTauri }, 'get_platform_info');
      releaseCreate(freshMock);
      const [first, second] = await Promise.all([firstPromise, secondPromise]);

      expect(first).toBe(freshMock);
      expect(second).toBe(freshMock);
      expect(createMock).toHaveBeenCalledOnce();
    });
  });
});
