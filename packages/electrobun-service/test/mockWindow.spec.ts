import type { MultiTargetCdpBridge as CdpBridge } from '@wdio/native-cdp-bridge';
import { describe, expect, it, vi } from 'vitest';

import { createMock } from '../src/mock.js';
import { ElectrobunMockStore } from '../src/mockStore.js';
import { cdpMockWindow, w3cMockWindow } from '../src/mockWindow.js';

const EVALUATE = 'Runtime.evaluate' as const;
const script = { expression: '1' };

// An app with two windows, each recording the scripts that run in it
function makeApp() {
  const open = new Set(['main', 'window-1']);
  const ran: string[] = [];
  const evaluate = async (label: string) => {
    if (!open.has(label)) {
      throw new Error('connect ECONNREFUSED');
    }
    ran.push(label);
    return { result: { value: { calls: [['a']], results: [], invocationCallOrder: [] } } };
  };
  return { open, ran, evaluate };
}

function makeCdp() {
  const app = makeApp();
  const bridge = {
    activeLabel: 'main',
    listTargets: () => ['main', 'window-1'].map((label) => ({ label, id: `id-${label}` })),
    sendTo: (label: string) => app.evaluate(label),
    isTargetOpen: async (id: string) => app.open.has(id.replace('id-', '')),
  };
  return { ...app, bridge, activeWindow: cdpMockWindow(bridge as unknown as CdpBridge) };
}

function makeW3C() {
  const app = makeApp();
  let current = 'main';
  const browser = {
    getWindowHandle: async () => {
      if (!app.open.has(current)) {
        throw new Error('no such window');
      }
      return current;
    },
    getWindowHandles: async () => [...app.open],
    switchToWindow: vi.fn(async (handle: string) => {
      if (!app.open.has(handle)) {
        throw new Error('no such window');
      }
      current = handle;
    }),
  };
  const send = async () => {
    const label = current;
    await Promise.resolve();
    return app.evaluate(label);
  };
  return {
    ...app,
    browser,
    current: () => current,
    activeWindow: w3cMockWindow(browser as unknown as WebdriverIO.Browser, { send }),
  };
}

describe('cdpMockWindow', () => {
  it('should run scripts in the window that was active, after the active window changes', async () => {
    const { bridge, activeWindow, ran } = makeCdp();
    const mockWindow = await activeWindow();
    bridge.activeLabel = 'window-1';

    await mockWindow.bridge.send(EVALUATE, script);

    expect(ran).toEqual(['main']);
  });
});

describe('w3cMockWindow', () => {
  it('should run scripts in the window that was active, and move the session back', async () => {
    const { browser, activeWindow, ran, current } = makeW3C();
    const mockWindow = await activeWindow();
    await browser.switchToWindow('window-1');

    await mockWindow.bridge.send(EVALUATE, script);

    expect(ran).toEqual(['main']);
    expect(current()).toBe('window-1');
  });

  it('should not switch windows when the session is already in the mock window', async () => {
    const { browser, activeWindow } = makeW3C();
    const mockWindow = await activeWindow();

    await mockWindow.bridge.send(EVALUATE, script);

    expect(browser.switchToWindow).not.toHaveBeenCalled();
  });

  it('should keep calls made together in their own windows', async () => {
    const { browser, activeWindow, ran, current } = makeW3C();
    const first = await activeWindow();
    await browser.switchToWindow('window-1');
    const second = await activeWindow();

    await Promise.all([first.bridge.send(EVALUATE, script), second.bridge.send(EVALUATE, script)]);

    expect(ran).toEqual(['main', 'window-1']);
    expect(current()).toBe('window-1');
  });
});

describe('w3cMockWindow during a call in another window', () => {
  it('should get the window the test switched to, not the one the call moved to', async () => {
    const { browser, activeWindow, ran, current } = makeW3C();
    const first = await activeWindow();
    await browser.switchToWindow('window-1');

    const call = first.bridge.send(EVALUATE, script);
    for (let tick = 0; tick < 20 && current() !== 'main'; tick++) {
      await Promise.resolve();
    }
    expect(current()).toBe('main');
    const second = await activeWindow();
    await call;
    await second.bridge.send(EVALUATE, script);

    expect(ran).toEqual(['main', 'window-1']);
  });
});

describe('a mock whose window has closed', () => {
  it.each([
    ['CDP', makeCdp],
    ['W3C', makeW3C],
  ])('should keep the calls already synced over %s, and still clear and restore', async (_name, makeWindows) => {
    const { activeWindow, open } = makeWindows();
    const store = new ElectrobunMockStore();
    const mock = await createMock('api.fetchData', activeWindow, store);
    await mock.update();
    open.delete('main');

    await mock.update();
    expect(mock.mock.calls).toEqual([['a']]);
    await expect(mock.mockReturnValue(1)).rejects.toThrow(/window has closed/);
    await mock.mockClear();
    expect(mock.mock.calls).toEqual([]);
    await mock.mockRestore();
  });

  it('should be replaced by the next mock() for the same target', async () => {
    const { bridge, activeWindow, open, ran } = makeCdp();
    const store = new ElectrobunMockStore();
    const closed = await createMock('api.fetchData', activeWindow, store);
    open.delete('main');
    bridge.activeLabel = 'window-1';

    const next = await createMock('api.fetchData', activeWindow, store);
    await closed.mockRestore();

    expect(next).not.toBe(closed);
    expect(ran.at(-1)).toBe('window-1');
    expect(store.getMock('api.fetchData')).toBe(next);
  });

  it('should fail when a script fails in a window that is still open', async () => {
    const { bridge, activeWindow } = makeCdp();
    const mock = await createMock('api.fetchData', activeWindow, new ElectrobunMockStore());
    bridge.sendTo = async () => {
      throw new Error('boom');
    };

    await expect(mock.update()).rejects.toThrow(/boom/);
  });
});
