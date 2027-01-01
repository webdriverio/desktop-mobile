import { mockPlatform, restorePlatform } from '@repo/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execute } from '../src/commands/execute.js';
import * as pluginCacheModule from '../src/pluginCache.js';
import {
  clearWindowState,
  ensureActiveWindowFocus,
  followSessionWindow,
  followSwitchToWindow,
  getActiveWindowLabel,
  getCurrentDevtoolsPort,
  getLastCommand,
  isInternalWindowSwitch,
  listWindowLabels,
  startSessionInLabelWindow,
  suppressActiveWindowFocus,
  switchWindowByLabel,
  updateLastCommand,
  withInternalWindowSwitch,
} from '../src/window.js';
import {
  getCurrentWindowLabel,
  getDefaultWindowLabel,
  setCurrentWindowLabel,
  setSessionProvider,
} from '../src/windowState.js';

// The window queries run through the service's own execute; each fake browser answers them with its tauri.execute stub
vi.mock('../src/commands/execute.js', () => ({
  execute: vi.fn((browser: WebdriverIO.Browser, script: () => unknown) => browser.tauri.execute(script)),
}));

describe('window management', () => {
  beforeEach(() => {
    clearWindowState();
  });

  afterEach(() => {
    clearWindowState();
  });

  describe('getActiveWindowLabel', () => {
    it('should return active window label from tauri API', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValue('main'),
        },
      } as unknown as WebdriverIO.Browser;

      const result = await getActiveWindowLabel(mockBrowser);
      expect(result).toBe('main');
      expect(mockBrowser.tauri.execute).toHaveBeenCalledWith(expect.any(Function));
    });

    it("should query through the service's own execute, which sends no session", async () => {
      const mockBrowser = { tauri: { execute: vi.fn().mockResolvedValue('main') } } as unknown as WebdriverIO.Browser;

      await getActiveWindowLabel(mockBrowser);

      expect(execute).toHaveBeenCalledWith(mockBrowser, expect.any(Function));
    });

    it('should return "main" as fallback on error', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockRejectedValue(new Error('API error')),
        },
      } as unknown as WebdriverIO.Browser;

      const result = await getActiveWindowLabel(mockBrowser);
      expect(result).toBe('main');
    });
  });

  describe('listWindowLabels', () => {
    it('should return list of window labels', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValue(['main', 'splash']),
        },
      } as unknown as WebdriverIO.Browser;

      const result = await listWindowLabels(mockBrowser);
      expect(result).toEqual(['main', 'splash']);
    });

    it('should propagate errors', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockRejectedValue(new Error('API error')),
        },
      } as unknown as WebdriverIO.Browser;

      await expect(listWindowLabels(mockBrowser)).rejects.toThrow('API error');
    });

    it('should throw when result is not an array', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValue('not-an-array'),
        },
      } as unknown as WebdriverIO.Browser;

      await expect(listWindowLabels(mockBrowser)).rejects.toThrow('Expected array but got string');
    });
  });

  describe('getDefaultWindowLabel', () => {
    it('should return "main" as the default window label', () => {
      expect(getDefaultWindowLabel()).toBe('main');
    });
  });

  describe('getCurrentWindowLabel and setCurrentWindowLabel', () => {
    it('should return default label when no label is set', () => {
      const mockBrowser = {
        sessionId: 'test-session',
      } as unknown as WebdriverIO.Browser;

      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    it('should return set label after calling setCurrentWindowLabel', () => {
      const mockBrowser = {
        sessionId: 'test-session',
      } as unknown as WebdriverIO.Browser;

      setCurrentWindowLabel(mockBrowser, 'settings');
      expect(getCurrentWindowLabel(mockBrowser)).toBe('settings');
    });

    it('should track different labels for different sessions', () => {
      const browser1 = { sessionId: 'session-1' } as unknown as WebdriverIO.Browser;
      const browser2 = { sessionId: 'session-2' } as unknown as WebdriverIO.Browser;

      setCurrentWindowLabel(browser1, 'popup');
      setCurrentWindowLabel(browser2, 'settings');

      expect(getCurrentWindowLabel(browser1)).toBe('popup');
      expect(getCurrentWindowLabel(browser2)).toBe('settings');
    });
  });

  describe('switchWindowByLabel', () => {
    it('should throw when window label is not found', async () => {
      const mockBrowser = {
        sessionId: 'test-session',
        tauri: {
          execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
        },
        getWindowHandle: vi.fn().mockReturnValue('original-handle'),
      } as unknown as WebdriverIO.Browser;

      await expect(switchWindowByLabel(mockBrowser, 'nonexistent')).rejects.toThrow(
        'Window label "nonexistent" not found',
      );
    });

    describe('embedded provider (default)', () => {
      it('should switch directly using the label as the window handle', async () => {
        const mockBrowser = {
          sessionId: 'embedded-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        // No setSessionProvider call — default is 'embedded'
        await switchWindowByLabel(mockBrowser, 'splash');

        expect(mockBrowser.switchToWindow).toHaveBeenCalledWith('splash');
        expect(mockBrowser.switchToWindow).toHaveBeenCalledTimes(1);
      });

      it('should not call getWindowHandles for embedded provider', async () => {
        const mockBrowser = {
          sessionId: 'embedded-session-2',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main']),
          },
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          getWindowHandles: vi.fn(),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await switchWindowByLabel(mockBrowser, 'main');

        expect(mockBrowser.getWindowHandles).not.toHaveBeenCalled();
      });

      it('should throw a descriptive error when embedded direct switch fails', async () => {
        const mockBrowser = {
          sessionId: 'embedded-err-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          switchToWindow: vi.fn().mockRejectedValueOnce(new Error('no such window')).mockResolvedValue(undefined),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await expect(switchWindowByLabel(mockBrowser, 'splash')).rejects.toThrow(
          'Failed to switch to window with label "splash": no such window',
        );

        // Should have restored focus to original window
        expect(mockBrowser.switchToWindow).toHaveBeenCalledWith('original-handle');
      });
    });

    describe('external provider', () => {
      it('should iterate handles and resolve label via IPC', async () => {
        const mockBrowser = {
          sessionId: 'external-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          getWindowHandles: vi.fn().mockResolvedValue(['uuid-aaa', 'uuid-bbb']),
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          executeAsyncScript: vi.fn().mockResolvedValueOnce('main').mockResolvedValueOnce('splash'),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        setSessionProvider(mockBrowser, 'external');
        await switchWindowByLabel(mockBrowser, 'splash');

        expect(mockBrowser.getWindowHandles).toHaveBeenCalled();
        expect(mockBrowser.switchToWindow).toHaveBeenCalledWith('uuid-bbb');
      });

      it('should stop iterating handles once the target label is found', async () => {
        const mockBrowser = {
          sessionId: 'external-stop-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          getWindowHandles: vi.fn().mockResolvedValue(['uuid-1', 'uuid-2', 'uuid-3']),
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          executeAsyncScript: vi.fn().mockResolvedValueOnce('main'),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        setSessionProvider(mockBrowser, 'external');
        await switchWindowByLabel(mockBrowser, 'main');

        expect(mockBrowser.executeAsyncScript).toHaveBeenCalledTimes(1);
        expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('uuid-1');
      });

      it('should skip stale handles and continue', async () => {
        const mockBrowser = {
          sessionId: 'external-stale-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          getWindowHandles: vi.fn().mockResolvedValue(['stale-uuid', 'uuid-splash']),
          switchToWindow: vi.fn().mockRejectedValueOnce(new Error('no such window')).mockResolvedValue(undefined),
          executeAsyncScript: vi.fn().mockResolvedValueOnce('splash'),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        setSessionProvider(mockBrowser, 'external');
        await switchWindowByLabel(mockBrowser, 'splash');

        expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('uuid-splash');
      });

      it('should throw with discovered labels when no handle matches', async () => {
        const mockBrowser = {
          sessionId: 'external-nomatch-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'ghost']),
          },
          getWindowHandles: vi.fn().mockResolvedValue(['uuid-1']),
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          executeAsyncScript: vi.fn().mockResolvedValueOnce('main'),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        setSessionProvider(mockBrowser, 'external');
        await expect(switchWindowByLabel(mockBrowser, 'ghost')).rejects.toThrow('ghost');
      });
    });

    describe('crabnebula provider', () => {
      it('should use handle iteration (same path as external)', async () => {
        const mockBrowser = {
          sessionId: 'cn-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          getWindowHandles: vi.fn().mockResolvedValue(['cn-uuid-main', 'cn-uuid-splash']),
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          executeAsyncScript: vi.fn().mockResolvedValueOnce('main').mockResolvedValueOnce('splash'),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        setSessionProvider(mockBrowser, 'crabnebula');
        await switchWindowByLabel(mockBrowser, 'splash');

        expect(mockBrowser.getWindowHandles).toHaveBeenCalled();
        expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('cn-uuid-splash');
      });
    });

    describe('IPC validation failure handling', () => {
      it('should attempt switch directly when listWindowLabels throws a transient IPC error', async () => {
        const mockBrowser = {
          sessionId: 'ipc-fail-session',
          tauri: {
            execute: vi.fn().mockRejectedValueOnce(new Error('Tauri plugin not available')),
          },
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await expect(switchWindowByLabel(mockBrowser, 'settings')).resolves.not.toThrow();
        expect(mockBrowser.switchToWindow).toHaveBeenCalledWith('settings');
      });

      it('should still reject with a clear error when label is genuinely absent', async () => {
        const mockBrowser = {
          sessionId: 'absent-label-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'splash']),
          },
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await expect(switchWindowByLabel(mockBrowser, 'ghost')).rejects.toThrow(
          'Window label "ghost" not found. Available windows: main, splash',
        );
      });

      it('should clear pluginAvailabilityCache after a successful switch', async () => {
        const spy = vi.spyOn(pluginCacheModule, 'clearPluginAvailabilityCache');
        const mockBrowser = {
          sessionId: 'cache-clear-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main', 'settings']),
          },
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await switchWindowByLabel(mockBrowser, 'settings');

        expect(spy).toHaveBeenCalledWith(mockBrowser);
        spy.mockRestore();
      });
    });

    describe('auto-focus suppression', () => {
      it('should suppress ensureActiveWindowFocus after switchWindowByLabel', async () => {
        const mockBrowser = {
          sessionId: 'autofocus-session',
          tauri: {
            execute: vi.fn().mockResolvedValueOnce(['main']),
          },
          switchToWindow: vi.fn().mockResolvedValue(undefined),
          getWindowHandle: vi.fn().mockReturnValue('original-handle'),
        } as unknown as WebdriverIO.Browser;

        await switchWindowByLabel(mockBrowser, 'main');

        // After an explicit switchWindow, ensureActiveWindowFocus should skip IPC
        vi.clearAllMocks();
        const focusBrowser = { ...mockBrowser, tauri: { execute: vi.fn() } } as unknown as WebdriverIO.Browser;
        // Re-use same sessionId so the cache check applies
        Object.defineProperty(focusBrowser, 'sessionId', { value: 'autofocus-session' });
        await ensureActiveWindowFocus(focusBrowser, 'getTitle');
        expect(focusBrowser.tauri.execute).not.toHaveBeenCalled();
      });
    });
  });

  describe('updateLastCommand and getLastCommand', () => {
    it('should store and retrieve last command', () => {
      const mockBrowser = {
        sessionId: 'test-session-123',
      } as unknown as WebdriverIO.Browser;

      updateLastCommand(mockBrowser, 'click');
      const result = getLastCommand(mockBrowser);
      expect(result).toBe('click');
    });

    it('should return undefined for unknown session', () => {
      const mockBrowser = {
        sessionId: 'unknown-session',
      } as unknown as WebdriverIO.Browser;

      const result = getLastCommand(mockBrowser);
      expect(result).toBeUndefined();
    });
  });

  describe('clearWindowState', () => {
    it('should clear all cached window state', () => {
      const mockBrowser = {
        sessionId: 'test-session',
      } as unknown as WebdriverIO.Browser;

      updateLastCommand(mockBrowser, 'click');
      clearWindowState();
      const result = getLastCommand(mockBrowser);
      expect(result).toBeUndefined();
    });

    it('should clear a specific session state', () => {
      const browser1 = { sessionId: 'session-1' } as unknown as WebdriverIO.Browser;
      const browser2 = { sessionId: 'session-2' } as unknown as WebdriverIO.Browser;

      updateLastCommand(browser1, 'click');
      updateLastCommand(browser2, 'setValue');

      clearWindowState('session-1');

      expect(getLastCommand(browser1)).toBeUndefined();
      expect(getLastCommand(browser2)).toBe('setValue');
    });

    it('should clear all state when no argument is provided', () => {
      const browser1 = { sessionId: 'session-a' } as unknown as WebdriverIO.Browser;
      const browser2 = { sessionId: 'session-b' } as unknown as WebdriverIO.Browser;

      updateLastCommand(browser1, 'click');
      updateLastCommand(browser2, 'setValue');

      clearWindowState();

      expect(getLastCommand(browser1)).toBeUndefined();
      expect(getLastCommand(browser2)).toBeUndefined();
    });
  });

  describe('getCurrentDevtoolsPort', () => {
    it('should extract port from debuggerAddress capability', async () => {
      const mockBrowser = {
        capabilities: {
          'goog:chromeOptions': {
            debuggerAddress: 'localhost:12345',
          },
        },
      } as unknown as WebdriverIO.Browser;

      const port = await getCurrentDevtoolsPort(mockBrowser);
      expect(port).toBe(12345);
    });

    it('should return undefined when no debuggerAddress exists', async () => {
      const mockBrowser = {
        capabilities: {
          'goog:chromeOptions': {},
        },
      } as unknown as WebdriverIO.Browser;

      const port = await getCurrentDevtoolsPort(mockBrowser);
      expect(port).toBeUndefined();
    });

    it('should return undefined when no goog:chromeOptions exists', async () => {
      const mockBrowser = {
        capabilities: {},
      } as unknown as WebdriverIO.Browser;

      const port = await getCurrentDevtoolsPort(mockBrowser);
      expect(port).toBeUndefined();
    });

    it('should return undefined when debuggerAddress has no port', async () => {
      const mockBrowser = {
        capabilities: {
          'goog:chromeOptions': {
            debuggerAddress: 'no-port-here',
          },
        },
      } as unknown as WebdriverIO.Browser;

      const port = await getCurrentDevtoolsPort(mockBrowser);
      expect(port).toBeUndefined();
    });
  });

  describe('ensureActiveWindowFocus', () => {
    it('should not check focus for non-DOM commands', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn(),
        },
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'url');
      expect(mockBrowser.tauri.execute).not.toHaveBeenCalled();
    });

    it('should check focus for DOM commands', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'main', title: 'main window', is_visible: true, is_focused: true }]),
        },
        getWindowHandles: vi.fn().mockResolvedValue(['handle1', 'handle2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
        getTitle: vi.fn().mockResolvedValue('main window'),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'getTitle');
      expect(mockBrowser.tauri.execute).toHaveBeenCalled();
    });

    it('should handle when no window states are available', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockRejectedValue(new Error('API error')),
        },
        getWindowHandles: vi.fn().mockResolvedValue(['handle1', 'handle2']),
        getTitle: vi.fn().mockResolvedValue('main window'),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'getTitle');
      expect(mockBrowser.tauri.execute).toHaveBeenCalled();
    });

    it('should not switch when already on the active window', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'main', title: 'My App', is_visible: true, is_focused: true }]),
        },
        getTitle: vi.fn().mockResolvedValue('My App'),
        getWindowHandles: vi.fn(),
        switchToWindow: vi.fn(),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.getWindowHandles).not.toHaveBeenCalled();
      expect(mockBrowser.switchToWindow).not.toHaveBeenCalled();
    });

    it('should switch to a different active window when title does not match', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'settings', title: 'Settings', is_visible: true, is_focused: true }]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Main Window')
          .mockResolvedValueOnce('Main Window')
          .mockResolvedValueOnce('Settings'),
        getWindowHandles: vi.fn().mockResolvedValue(['handle1', 'handle2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.getWindowHandles).toHaveBeenCalled();
    });

    it('should point the window label at the window it switched to', async () => {
      const mockBrowser = {
        sessionId: 'focus-label',
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'settings', title: 'Settings', is_visible: true, is_focused: true }]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Main Window')
          .mockResolvedValueOnce('Main Window')
          .mockResolvedValueOnce('Settings')
          .mockResolvedValue('Settings'),
        getWindowHandles: vi.fn().mockResolvedValue(['main', 'settings']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;
      const clearCacheSpy = vi.spyOn(pluginCacheModule, 'clearPluginAvailabilityCache');

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('settings');
      expect(getCurrentWindowLabel(mockBrowser)).toBe('settings');
      expect(clearCacheSpy).toHaveBeenCalledWith(mockBrowser);
      clearCacheSpy.mockRestore();
    });

    it('should take the label from the window it switched to when windows share a title', async () => {
      const mockBrowser = {
        sessionId: 'focus-shared-title',
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([
            { label: 'settings-a', title: 'Settings', is_visible: true, is_focused: true },
            { label: 'settings-b', title: 'Settings', is_visible: true, is_focused: false },
          ]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Main Window')
          .mockResolvedValueOnce('Settings')
          .mockResolvedValue('Settings'),
        getWindowHandles: vi.fn().mockResolvedValue(['uuid-a', 'uuid-b']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
        executeAsyncScript: vi.fn().mockResolvedValue('settings-b'),
      } as unknown as WebdriverIO.Browser;
      setSessionProvider(mockBrowser, 'external');

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('uuid-b');
      expect(getCurrentWindowLabel(mockBrowser)).toBe('settings-b');
    });

    it('should go back to its window, and keep the label, when no window has the active title', async () => {
      const mockBrowser = {
        sessionId: 'focus-no-match',
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'settings', title: 'Settings', is_visible: true, is_focused: true }]),
        },
        getTitle: vi.fn().mockResolvedValue('Main Window'),
        getWindowHandle: vi.fn().mockResolvedValue('main'),
        getWindowHandles: vi.fn().mockResolvedValue(['main', 'splash']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;
      setCurrentWindowLabel(mockBrowser, 'main');

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('main');
      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    it('should follow the window it ends up in when no window has the active title and its own has closed', async () => {
      const mockBrowser = {
        sessionId: 'focus-no-match-closed',
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'settings', title: 'Settings', is_visible: true, is_focused: true }]),
        },
        getTitle: vi.fn().mockRejectedValueOnce(new Error('no such window')).mockResolvedValue('Main Window'),
        getWindowHandle: vi.fn().mockResolvedValue('splash'),
        getWindowHandles: vi.fn().mockResolvedValue(['main']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;
      setCurrentWindowLabel(mockBrowser, 'splash');

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('main');
      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    it('should not switch windows when getTitle fails in a window that is still open', async () => {
      const mockBrowser = {
        sessionId: 'focus-alert',
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'settings', title: 'Settings', is_visible: true, is_focused: true }]),
        },
        getTitle: vi.fn().mockRejectedValue(new Error('unexpected alert open')),
        getWindowHandle: vi.fn().mockResolvedValue('main'),
        getWindowHandles: vi.fn().mockResolvedValue(['main', 'settings']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;
      setCurrentWindowLabel(mockBrowser, 'main');

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      expect(mockBrowser.switchToWindow).not.toHaveBeenCalled();
      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    describe("when the label's window can't answer", () => {
      beforeEach(() => {
        vi.mocked(execute).mockClear();
        mockPlatform('linux');
      });

      afterEach(() => {
        restorePlatform();
      });

      function createClosedWindowBrowser(sessionId: string) {
        return {
          sessionId,
          tauri: {
            execute: vi
              .fn()
              .mockRejectedValueOnce(new Error("Window 'splash' not found. Available: [main]"))
              .mockResolvedValue([{ label: 'main', title: 'Main Window', is_visible: true, is_focused: true }]),
          },
          getTitle: vi.fn().mockRejectedValueOnce(new Error('no such window')).mockResolvedValue('Main Window'),
          getWindowHandles: vi.fn().mockResolvedValue(['main']),
          switchToWindow: vi.fn().mockResolvedValue(undefined),
        } as unknown as WebdriverIO.Browser;
      }

      it.each(['external', 'crabnebula'] as const)('should recover a closed session window on %s', async (provider) => {
        const browser = createClosedWindowBrowser(provider);
        setSessionProvider(browser, provider);
        setCurrentWindowLabel(browser, 'splash');
        browser.getWindowHandle = vi.fn().mockRejectedValue(new Error('no such window'));
        browser.executeAsyncScript = vi.fn().mockResolvedValue('editor');
        vi.mocked(browser.getWindowHandles).mockResolvedValue(['uuid-stale', 'uuid-editor']);
        vi.mocked(browser.switchToWindow).mockRejectedValueOnce(new Error('no such window'));
        vi.mocked(browser.getTitle).mockReset().mockResolvedValue('Main Window');

        await ensureActiveWindowFocus(browser, 'getTitle');

        expect(browser.switchToWindow).toHaveBeenLastCalledWith('uuid-editor');
        expect(getCurrentWindowLabel(browser)).toBe('editor');
        expect(browser.tauri.execute).toHaveBeenCalledTimes(2);
      });

      it.each(['external', 'crabnebula'] as const)(
        'should keep trying handles when a window on %s cannot answer',
        async (provider) => {
          const browser = createClosedWindowBrowser(provider);
          setSessionProvider(browser, provider);
          setCurrentWindowLabel(browser, 'splash');
          browser.getWindowHandle = vi.fn().mockRejectedValue(new Error('no such window'));
          browser.executeAsyncScript = vi.fn().mockResolvedValue('editor');
          vi.mocked(browser.getWindowHandles).mockResolvedValue(['uuid-denied', 'uuid-editor']);
          vi.mocked(browser.switchToWindow).mockResolvedValue(undefined);
          vi.mocked(browser.getTitle).mockReset().mockResolvedValue('Main Window');
          vi.mocked(browser.tauri.execute)
            .mockReset()
            .mockRejectedValueOnce(new Error("Window 'splash' not found. Available: [main]"))
            .mockRejectedValueOnce(new Error('wdio.get_window_states not allowed on this window'))
            .mockResolvedValue([{ label: 'editor', title: 'Main Window', is_visible: true, is_focused: true }]);

          await ensureActiveWindowFocus(browser, 'getTitle');

          expect(browser.switchToWindow).toHaveBeenNthCalledWith(1, 'uuid-denied');
          expect(browser.switchToWindow).toHaveBeenLastCalledWith('uuid-editor');
          expect(getCurrentWindowLabel(browser)).toBe('editor');
        },
      );

      it('should leave a closed window before sending it a script with CrabNebula on macOS', async () => {
        mockPlatform('darwin');
        const browser = createClosedWindowBrowser('crabnebula-macos');
        setSessionProvider(browser, 'crabnebula');
        setCurrentWindowLabel(browser, 'splash');
        browser.getWindowHandle = vi.fn().mockResolvedValue('splash');
        browser.executeAsyncScript = vi.fn().mockResolvedValue('main');
        vi.mocked(browser.tauri.execute)
          .mockReset()
          .mockResolvedValue([{ label: 'main', title: 'Main Window', is_visible: true, is_focused: true }]);
        vi.mocked(browser.getTitle).mockReset().mockResolvedValue('Main Window');

        await ensureActiveWindowFocus(browser, 'getTitle');

        expect(browser.switchToWindow).toHaveBeenCalledExactlyOnceWith('main');
        expect(execute).toHaveBeenCalledTimes(1);
        expect(browser.switchToWindow).toHaveBeenCalledBefore(vi.mocked(execute));
        expect(getCurrentWindowLabel(browser)).toBe('main');
      });

      it('should not count the recovery as a window the user chose', async () => {
        const browser = createClosedWindowBrowser('external-internal-switch');
        setSessionProvider(browser, 'external');
        browser.getWindowHandle = vi.fn().mockRejectedValue(new Error('no such window'));
        browser.executeAsyncScript = vi.fn().mockResolvedValue('main');
        const internalSwitches: boolean[] = [];
        vi.mocked(browser.switchToWindow).mockImplementation(async () => {
          internalSwitches.push(isInternalWindowSwitch(browser));
        });
        vi.mocked(browser.getTitle).mockReset().mockResolvedValue('Main Window');

        await ensureActiveWindowFocus(browser, 'getTitle');

        expect(internalSwitches).toEqual([true]);
      });

      it('should leave an external session in a window that is open but cannot answer', async () => {
        const browser = createClosedWindowBrowser('external-open-but-denied');
        setSessionProvider(browser, 'external');
        setCurrentWindowLabel(browser, 'about');
        browser.getWindowHandle = vi.fn().mockResolvedValue('uuid-about');
        vi.mocked(browser.getWindowHandles).mockResolvedValue(['uuid-main', 'uuid-about']);

        await ensureActiveWindowFocus(browser, 'getTitle');

        expect(browser.switchToWindow).not.toHaveBeenCalled();
        expect(getCurrentWindowLabel(browser)).toBe('about');
      });

      it('should read the window states from a window that is still open', async () => {
        const mockBrowser = createClosedWindowBrowser('closed-states');
        setCurrentWindowLabel(mockBrowser, 'splash');

        await ensureActiveWindowFocus(mockBrowser, 'findElement');

        expect(execute).toHaveBeenNthCalledWith(
          2,
          mockBrowser,
          expect.any(Function),
          expect.objectContaining({ windowLabel: 'main' }),
        );
      });

      it('should try the next open window when one cannot answer', async () => {
        const mockBrowser = createClosedWindowBrowser('closed-next-window');
        vi.mocked(mockBrowser.tauri.execute)
          .mockReset()
          .mockRejectedValueOnce(new Error("Window 'splash' not found. Available: [tray, main]"))
          .mockRejectedValueOnce(new Error('wdio.get_window_states not allowed on window "tray"'))
          .mockResolvedValue([{ label: 'main', title: 'Main Window', is_visible: true, is_focused: true }]);
        vi.mocked(mockBrowser.getWindowHandles).mockResolvedValue(['tray', 'main']);
        setCurrentWindowLabel(mockBrowser, 'splash');

        await ensureActiveWindowFocus(mockBrowser, 'findElement');

        expect(execute).toHaveBeenNthCalledWith(
          3,
          mockBrowser,
          expect.any(Function),
          expect.objectContaining({ windowLabel: 'main' }),
        );
        expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
      });

      it("should try the other windows when the label's window is open but cannot answer", async () => {
        const mockBrowser = createClosedWindowBrowser('open-but-denied');
        vi.mocked(mockBrowser.tauri.execute)
          .mockReset()
          .mockRejectedValueOnce(new Error('wdio.get_window_states not allowed on window "about"'))
          .mockResolvedValue([{ label: 'main', title: 'Main Window', is_visible: true, is_focused: true }]);
        vi.mocked(mockBrowser.getWindowHandles).mockResolvedValue(['about', 'main']);
        setCurrentWindowLabel(mockBrowser, 'about');

        await ensureActiveWindowFocus(mockBrowser, 'findElement');

        expect(execute).toHaveBeenNthCalledWith(
          2,
          mockBrowser,
          expect.any(Function),
          expect.objectContaining({ windowLabel: 'main' }),
        );
      });

      it('should move the session and the window label to the active window', async () => {
        const mockBrowser = createClosedWindowBrowser('closed-switch');
        setCurrentWindowLabel(mockBrowser, 'splash');

        await ensureActiveWindowFocus(mockBrowser, 'findElement');

        expect(mockBrowser.switchToWindow).toHaveBeenLastCalledWith('main');
        expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
      });
    });
  });

  describe('followSwitchToWindow', () => {
    function createSwitchingBrowser(switchToWindow = vi.fn().mockResolvedValue(undefined)) {
      return {
        sessionId: 'follow-switch',
        switchToWindow,
        executeAsyncScript: vi.fn(),
      } as unknown as WebdriverIO.Browser;
    }

    it('should point the window label at the window a user switch moved to', async () => {
      const mockBrowser = createSwitchingBrowser();
      followSwitchToWindow(mockBrowser);

      await mockBrowser.switchToWindow('splash');

      expect(getCurrentWindowLabel(mockBrowser)).toBe('splash');
    });

    it("should leave the window label to the service's own switches", async () => {
      const mockBrowser = createSwitchingBrowser();
      setCurrentWindowLabel(mockBrowser, 'main');
      followSwitchToWindow(mockBrowser);

      await withInternalWindowSwitch(mockBrowser, () => mockBrowser.switchToWindow('splash'));

      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    it('should keep the window label when the switch fails', async () => {
      const mockBrowser = createSwitchingBrowser(vi.fn().mockRejectedValue(new Error('no such window')));
      setCurrentWindowLabel(mockBrowser, 'main');
      followSwitchToWindow(mockBrowser);

      await expect(mockBrowser.switchToWindow('missing')).rejects.toMatchObject({ message: 'no such window' });
      expect(getCurrentWindowLabel(mockBrowser)).toBe('main');
    });

    it('should not fail the switch when the window label cannot be read', async () => {
      const mockBrowser = createSwitchingBrowser();
      vi.mocked(mockBrowser.executeAsyncScript).mockRejectedValue(new Error('session gone'));
      setSessionProvider(mockBrowser, 'external');
      followSwitchToWindow(mockBrowser);

      await expect(mockBrowser.switchToWindow('uuid-aaa')).resolves.toBeUndefined();
    });
  });

  describe('startSessionInLabelWindow', () => {
    // Each poll of waitUntil reads the next list of handles; the last one repeats
    function createSessionIn(handle: string, ...handlesPerPoll: string[][]) {
      const internalSwitches: boolean[] = [];
      const getWindowHandles = vi.fn();
      for (const handles of handlesPerPoll) {
        getWindowHandles.mockResolvedValueOnce(handles);
      }
      getWindowHandles.mockResolvedValue(handlesPerPoll.at(-1));
      const browser = {
        sessionId: `start-in-${handle}`,
        getWindowHandle: vi.fn().mockResolvedValue(handle),
        getWindowHandles,
        waitUntil: vi.fn(async (condition: () => Promise<boolean>) => {
          for (let poll = 0; poll < handlesPerPoll.length; poll++) {
            if (await condition()) {
              return true;
            }
          }
          throw new Error('waitUntil timed out');
        }),
        switchToWindow: vi.fn(async () => {
          internalSwitches.push(isInternalWindowSwitch(browser));
        }),
      } as unknown as WebdriverIO.Browser;
      return { browser, internalSwitches };
    }

    it("should move a session that starts in another window to the label's window", async () => {
      const { browser, internalSwitches } = createSessionIn('splash', ['splash', 'main']);

      await startSessionInLabelWindow(browser);

      expect(browser.switchToWindow).toHaveBeenCalledWith('main');
      expect(internalSwitches).toEqual([true]);
      expect(getCurrentWindowLabel(browser)).toBe('main');
    });

    it("should wait for the label's window when it opens after the session starts", async () => {
      const { browser } = createSessionIn('splash', ['splash'], ['splash'], ['splash', 'main']);

      await startSessionInLabelWindow(browser);

      expect(browser.switchToWindow).toHaveBeenCalledWith('main');
      expect(getCurrentWindowLabel(browser)).toBe('main');
    });

    it("should point the label at the session's window when no window gets the label", async () => {
      const { browser } = createSessionIn('app', ['app', 'settings']);

      await startSessionInLabelWindow(browser);

      expect(browser.waitUntil).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ timeout: 10_000 }),
      );
      expect(browser.switchToWindow).not.toHaveBeenCalled();
      expect(getCurrentWindowLabel(browser)).toBe('app');
    });

    it("should leave a session that starts in the label's window where it is", async () => {
      const { browser } = createSessionIn('settings', ['main', 'settings']);
      setCurrentWindowLabel(browser, 'settings');

      await startSessionInLabelWindow(browser);

      expect(browser.switchToWindow).not.toHaveBeenCalled();
      expect(getCurrentWindowLabel(browser)).toBe('settings');
    });

    it('should leave the session where it is on the external providers', async () => {
      const { browser } = createSessionIn('uuid-aaa', ['uuid-aaa', 'uuid-bbb']);
      setSessionProvider(browser, 'external');

      await startSessionInLabelWindow(browser);

      expect(browser.getWindowHandle).not.toHaveBeenCalled();
      expect(browser.switchToWindow).not.toHaveBeenCalled();
    });
  });

  describe('followSessionWindow', () => {
    it('should take the label from the handle on the embedded provider', async () => {
      const mockBrowser = {
        sessionId: 'follow-embedded',
        executeAsyncScript: vi.fn(),
      } as unknown as WebdriverIO.Browser;

      await followSessionWindow(mockBrowser, 'splash');

      expect(getCurrentWindowLabel(mockBrowser)).toBe('splash');
      expect(mockBrowser.executeAsyncScript).not.toHaveBeenCalled();
    });

    it("should read the label in the session's window on the external providers", async () => {
      const mockBrowser = {
        sessionId: 'follow-external',
        executeAsyncScript: vi.fn().mockResolvedValue('splash'),
      } as unknown as WebdriverIO.Browser;
      setSessionProvider(mockBrowser, 'external');
      const clearCacheSpy = vi.spyOn(pluginCacheModule, 'clearPluginAvailabilityCache');

      await followSessionWindow(mockBrowser, 'uuid-bbb');

      expect(getCurrentWindowLabel(mockBrowser)).toBe('splash');
      expect(clearCacheSpy).toHaveBeenCalledWith(mockBrowser);
      clearCacheSpy.mockRestore();
    });

    it("should fall back to the session's own window when the window has no label to report", async () => {
      const mockBrowser = {
        sessionId: 'follow-unknown',
        executeAsyncScript: vi.fn().mockResolvedValue(null),
      } as unknown as WebdriverIO.Browser;
      setSessionProvider(mockBrowser, 'external');
      setCurrentWindowLabel(mockBrowser, 'settings');

      await followSessionWindow(mockBrowser, 'uuid-ccc');

      expect(getCurrentWindowLabel(mockBrowser)).toBe(getDefaultWindowLabel());
    });

    it("should fall back to the session's own window when the label read fails", async () => {
      const mockBrowser = {
        sessionId: 'follow-read-fails',
        executeAsyncScript: vi.fn().mockRejectedValue(new Error('script timeout')),
      } as unknown as WebdriverIO.Browser;
      setSessionProvider(mockBrowser, 'external');
      setCurrentWindowLabel(mockBrowser, 'settings');

      await followSessionWindow(mockBrowser, 'uuid-ddd');

      expect(getCurrentWindowLabel(mockBrowser)).toBe(getDefaultWindowLabel());
    });
  });

  describe('findActiveWindow (via ensureActiveWindowFocus)', () => {
    it('should prefer visible AND focused window', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([
            { label: 'bg', title: 'Background', is_visible: false, is_focused: false },
            { label: 'main', title: 'Main', is_visible: true, is_focused: true },
            { label: 'other', title: 'Other', is_visible: true, is_focused: false },
          ]),
        },
        getTitle: vi.fn().mockResolvedValue('Background'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2', 'h3']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      (mockBrowser.getTitle as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce('Background')
        .mockResolvedValueOnce('Background')
        .mockResolvedValueOnce('Main')
        .mockResolvedValueOnce('Other')
        .mockResolvedValueOnce('Main');

      await ensureActiveWindowFocus(mockBrowser, '$');

      const switchCalls = (mockBrowser.switchToWindow as ReturnType<typeof vi.fn>).mock.calls;
      const lastHandle = switchCalls[switchCalls.length - 1]?.[0];
      expect(lastHandle).toBe('h2');
    });

    it('should fall back to visible-only window when none are focused', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([
            { label: 'hidden', title: 'Hidden', is_visible: false, is_focused: false },
            { label: 'visible', title: 'Visible', is_visible: true, is_focused: false },
          ]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Hidden')
          .mockResolvedValueOnce('Hidden')
          .mockResolvedValueOnce('Visible')
          .mockResolvedValueOnce('Visible'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'findElement');

      const switchCalls = (mockBrowser.switchToWindow as ReturnType<typeof vi.fn>).mock.calls;
      const lastHandle = switchCalls[switchCalls.length - 1]?.[0];
      expect(lastHandle).toBe('h2');
    });

    it('should fall back to focused-only window when none are visible', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([
            { label: 'hidden1', title: 'Hidden1', is_visible: false, is_focused: false },
            { label: 'focused', title: 'Focused', is_visible: false, is_focused: true },
          ]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Hidden1')
          .mockResolvedValueOnce('Hidden1')
          .mockResolvedValueOnce('Focused')
          .mockResolvedValueOnce('Focused'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'findElements');

      const switchCalls = (mockBrowser.switchToWindow as ReturnType<typeof vi.fn>).mock.calls;
      const lastHandle = switchCalls[switchCalls.length - 1]?.[0];
      expect(lastHandle).toBe('h2');
    });

    it('should fall back to first available window when none are visible or focused', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([
            { label: 'first', title: 'First', is_visible: false, is_focused: false },
            { label: 'second', title: 'Second', is_visible: false, is_focused: false },
          ]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Something Else')
          .mockResolvedValueOnce('First')
          .mockResolvedValueOnce('Second')
          .mockResolvedValueOnce('First'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, '$$');

      const switchCalls = (mockBrowser.switchToWindow as ReturnType<typeof vi.fn>).mock.calls;
      const lastHandle = switchCalls[switchCalls.length - 1]?.[0];
      expect(lastHandle).toBe('h1');
    });

    it('should return early when window states list is empty', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi.fn().mockResolvedValueOnce([]),
        },
        getTitle: vi.fn(),
        getWindowHandles: vi.fn(),
        switchToWindow: vi.fn(),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'getTitle');

      expect(mockBrowser.getTitle).not.toHaveBeenCalled();
      expect(mockBrowser.getWindowHandles).not.toHaveBeenCalled();
    });
  });

  describe('switchToWindowByTitle (via ensureActiveWindowFocus)', () => {
    it('should successfully switch to window matching title', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'target', title: 'Target Window', is_visible: true, is_focused: true }]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Other Window')
          .mockResolvedValueOnce('Other Window')
          .mockResolvedValueOnce('Target Window')
          .mockResolvedValueOnce('Target Window'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await ensureActiveWindowFocus(mockBrowser, 'elementClick');

      expect(mockBrowser.switchToWindow).toHaveBeenCalled();
    });

    it('should handle when no window matches the target title', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'ghost', title: 'Ghost Window', is_visible: true, is_focused: true }]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Current')
          .mockResolvedValueOnce('Window A')
          .mockResolvedValueOnce('Window B'),
        getWindowHandles: vi.fn().mockResolvedValue(['h1', 'h2']),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await expect(ensureActiveWindowFocus(mockBrowser, 'findElement')).resolves.not.toThrow();
    });

    it('should handle stale window handle gracefully', async () => {
      const mockBrowser = {
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'target', title: 'Target', is_visible: true, is_focused: true }]),
        },
        getTitle: vi
          .fn()
          .mockResolvedValueOnce('Current')
          .mockResolvedValueOnce('Target')
          .mockResolvedValueOnce('Target'),
        getWindowHandles: vi.fn().mockResolvedValue(['stale-handle', 'good-handle']),
        switchToWindow: vi.fn().mockRejectedValueOnce(new Error('no such window')).mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      await expect(ensureActiveWindowFocus(mockBrowser, 'getTitle')).resolves.not.toThrow();
    });
  });

  describe('suppressActiveWindowFocus', () => {
    it('should stop focus recovery after an explicit switch', async () => {
      const mockBrowser = {
        sessionId: 'raw-switch-session',
        tauri: { execute: vi.fn() },
      } as unknown as WebdriverIO.Browser;

      suppressActiveWindowFocus(mockBrowser);
      await ensureActiveWindowFocus(mockBrowser, 'getTitle');

      expect(mockBrowser.tauri.execute).not.toHaveBeenCalled();
    });
  });

  describe('internal window switches', () => {
    it('should report internal only while the callback runs', async () => {
      const mockBrowser = { sessionId: 'internal-success' } as unknown as WebdriverIO.Browser;

      expect(isInternalWindowSwitch(mockBrowser)).toBe(false);
      await withInternalWindowSwitch(mockBrowser, async () => {
        expect(isInternalWindowSwitch(mockBrowser)).toBe(true);
      });
      expect(isInternalWindowSwitch(mockBrowser)).toBe(false);
    });

    it('should clear the marker when the callback rejects', async () => {
      const mockBrowser = { sessionId: 'internal-failure' } as unknown as WebdriverIO.Browser;

      await expect(
        withInternalWindowSwitch(mockBrowser, async () => {
          throw new Error('switch failed');
        }),
      ).rejects.toThrow('switch failed');
      expect(isInternalWindowSwitch(mockBrowser)).toBe(false);
    });

    it('should not leak the marker across sessions', async () => {
      const first = { sessionId: 'session-one' } as unknown as WebdriverIO.Browser;
      const second = { sessionId: 'session-two' } as unknown as WebdriverIO.Browser;

      await withInternalWindowSwitch(first, async () => {
        expect(isInternalWindowSwitch(first)).toBe(true);
        expect(isInternalWindowSwitch(second)).toBe(false);
      });
    });

    it('should leave focus recovery working once the switch completes', async () => {
      const mockBrowser = {
        sessionId: 'internal-focus-recovery',
        tauri: {
          execute: vi
            .fn()
            .mockResolvedValueOnce([{ label: 'main', title: 'Main Window', is_visible: true, is_focused: true }]),
        },
        getTitle: vi.fn().mockResolvedValue('Main Window'),
      } as unknown as WebdriverIO.Browser;

      await withInternalWindowSwitch(mockBrowser, async () => undefined);
      await ensureActiveWindowFocus(mockBrowser, 'getTitle');

      expect(mockBrowser.tauri.execute).toHaveBeenCalled();
    });
  });
});

describe('DOM command filtering', () => {
  beforeEach(() => {
    clearWindowState();
  });

  afterEach(() => {
    clearWindowState();
  });

  it('should only switch on specific DOM commands', async () => {
    const mockBrowser = {
      tauri: {
        execute: vi.fn(),
      },
      getWindowHandles: vi.fn().mockResolvedValue(['handle1', 'handle2']),
      switchToWindow: vi.fn().mockResolvedValue(undefined),
      getTitle: vi.fn().mockResolvedValue('main window'),
    } as unknown as WebdriverIO.Browser;

    const domCommands = ['getTitle', 'findElement', 'findElements', '$', '$$', 'elementClick'];

    for (const cmd of domCommands) {
      await ensureActiveWindowFocus(mockBrowser, cmd);
      expect(mockBrowser.tauri.execute).toHaveBeenCalledWith(expect.any(Function));
      vi.clearAllMocks();
    }
  });
});
