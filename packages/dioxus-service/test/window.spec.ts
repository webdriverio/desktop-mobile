import { describe, expect, it, vi } from 'vitest';

import { listWindowLabels, switchWindowByLabel } from '../src/window.js';

function makeBrowser(opts: { sessionId?: string; executeReturns?: unknown[]; handles?: string[] } = {}): {
  browser: WebdriverIO.Browser;
  executeCalls: string[];
} {
  const executeCalls: string[] = [];
  const executeReturns = opts.executeReturns ?? [];
  let executeIdx = 0;

  const browser = {
    sessionId: opts.sessionId ?? 'session-A',
    execute: vi.fn((script: string) => {
      executeCalls.push(script);
      const ret = executeReturns[executeIdx++];
      return Promise.resolve(ret);
    }),
    getWindowHandles: vi.fn().mockResolvedValue(opts.handles ?? ['h-main', 'h-window-1']),
    getWindowHandle: vi.fn().mockResolvedValue('h-main'),
    switchToWindow: vi.fn().mockResolvedValue(undefined),
  } as unknown as WebdriverIO.Browser;

  return { browser, executeCalls };
}

describe('window helpers', () => {
  describe('listWindowLabels', () => {
    it('should invoke __list_windows and return the array', async () => {
      const { browser, executeCalls } = makeBrowser({ executeReturns: [['main', 'window-1']] });
      const labels = await listWindowLabels(browser);
      expect(labels).toEqual(['main', 'window-1']);
      expect(executeCalls[0]).toContain('__list_windows');
    });

    it('should throw when the bridge returns a non-array', async () => {
      const { browser } = makeBrowser({ executeReturns: ['not-an-array'] });
      await expect(listWindowLabels(browser)).rejects.toThrow(/expected __list_windows to return an array/);
    });

    it('should throw when the array contains non-string items', async () => {
      const { browser } = makeBrowser({ executeReturns: [['main', null, 42]] });
      await expect(listWindowLabels(browser)).rejects.toThrow(
        /__list_windows returned non-string items: \[string, null, number\]/,
      );
    });
  });

  describe('switchWindowByLabel', () => {
    it('should switch to the matching handle', async () => {
      // execute calls in order:
      // 1. listWindowLabels — returns ['main', 'window-1']
      // 2. (inside resolveLabelToHandle) per-handle __active_window queries
      //    For handle h-main: 'main'
      //    For handle h-window-1: 'window-1' -> match, return early
      const { browser } = makeBrowser({
        executeReturns: [['main', 'window-1'], 'main', 'window-1'],
        handles: ['h-main', 'h-window-1'],
      });

      await switchWindowByLabel(browser, 'window-1');

      // resolveLabelToHandle iterates handles ('h-main' then 'h-window-1')
      // and the driver is already on the matching handle when it returns,
      // so switchWindowByLabel no longer issues a redundant final switch.
      expect(vi.mocked(browser.switchToWindow).mock.calls.map((c) => c[0])).toEqual(['h-main', 'h-window-1']);
    });

    it("should stay in the embedded driver's current window when switching to it", async () => {
      const { browser } = makeBrowser({ executeReturns: [['main', 'window-1']], handles: ['main', 'window-1'] });
      vi.mocked(browser.getWindowHandle).mockResolvedValue('main');

      await switchWindowByLabel(browser, 'main');

      expect(browser.switchToWindow).not.toHaveBeenCalled();
    });

    it('should throw when switching the embedded driver to another window', async () => {
      const { browser } = makeBrowser({ executeReturns: [['main', 'window-1']], handles: ['main', 'window-1'] });
      vi.mocked(browser.getWindowHandle).mockResolvedValue('main');

      await expect(switchWindowByLabel(browser, 'window-1')).rejects.toMatchObject({
        message: `[@wdio/dioxus-service] the embedded driver can't switch windows, so the session stays in window "main"`,
      });
      expect(browser.switchToWindow).not.toHaveBeenCalled();
    });

    it("should throw that the embedded driver can't switch windows after the session's window closes", async () => {
      const { browser } = makeBrowser({ executeReturns: [['window-1']], handles: ['window-1'] });
      vi.mocked(browser.getWindowHandle).mockResolvedValue('main');

      await expect(switchWindowByLabel(browser, 'window-1')).rejects.toMatchObject({
        message: `[@wdio/dioxus-service] the embedded driver can't switch windows, so the session stays in window "main"`,
      });
      expect(browser.switchToWindow).not.toHaveBeenCalled();
    });

    it('should throw with a discoverable message when the label is not in the bridge list', async () => {
      const { browser } = makeBrowser({ executeReturns: [['main']] });
      await expect(switchWindowByLabel(browser, 'nope')).rejects.toThrow(
        /window label "nope" not found. Available: main/,
      );
    });

    it('should restore the original handle when the switch fails', async () => {
      const browser = {
        sessionId: 'restore',
        execute: vi
          .fn()
          .mockResolvedValueOnce(['main', 'window-1']) // listWindowLabels
          .mockResolvedValue('main'), // every per-handle query returns the wrong label
        getWindowHandles: vi.fn().mockResolvedValue(['h-main']),
        getWindowHandle: vi.fn().mockResolvedValue('h-main'),
        switchToWindow: vi.fn().mockResolvedValue(undefined),
      } as unknown as WebdriverIO.Browser;

      // resolveLabelToHandle throws with the package-prefixed error; the
      // outer catch restores the original handle and re-throws the inner
      // error unmodified (no double prefix).
      await expect(switchWindowByLabel(browser, 'window-1')).rejects.toThrow(
        /no window with label "window-1" found after checking all handles/,
      );
      const restoreCalls = vi.mocked(browser.switchToWindow).mock.calls.map((c) => c[0]);
      expect(restoreCalls).toContain('h-main');
    });
  });
});
