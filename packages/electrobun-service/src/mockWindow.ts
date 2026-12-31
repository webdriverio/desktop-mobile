import type { MultiTargetCdpBridge as CdpBridge } from '@wdio/native-cdp-bridge';

import type { EvaluateBridge } from './commands/execute.js';

/** The window a mock was created in, which holds the mock's in-app half. */
export interface MockWindow {
  bridge: EvaluateBridge;
  isOpen(): Promise<boolean>;
}

/** Gets the window that's active when it's called. */
export type ActiveMockWindow = () => Promise<MockWindow>;

export function cdpMockWindow(bridge: CdpBridge): ActiveMockWindow {
  return async () => {
    const target = bridge.listTargets().find(({ label }) => label === bridge.activeLabel);
    if (!target) {
      // Its send() throws the error that says why there's no active window
      return { bridge, isOpen: async () => true };
    }
    return {
      bridge: { send: (method, params) => bridge.sendTo(target.label, method, params) },
      isOpen: () => bridge.isTargetOpen(target.id),
    };
  };
}

export function w3cMockWindow(browser: WebdriverIO.Browser, bridge: EvaluateBridge): ActiveMockWindow {
  // WebDriver runs scripts only in the session's window, so calls that move it take turns
  let queue: Promise<unknown> = Promise.resolve();
  const takeTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const turn = queue.then(run);
    queue = turn.catch(() => {});
    return turn;
  };

  return async () => {
    const handle = await takeTurn(() => browser.getWindowHandle());
    const sendInWindow: EvaluateBridge['send'] = async (method, params) => {
      const current = await browser.getWindowHandle().catch(() => undefined);
      if (current === handle) {
        return bridge.send(method, params);
      }
      await browser.switchToWindow(handle);
      try {
        return await bridge.send(method, params);
      } finally {
        if (current !== undefined) {
          await browser.switchToWindow(current);
        }
      }
    };
    return {
      bridge: { send: (method, params) => takeTurn(() => sendInWindow(method, params)) },
      isOpen: async () => (await browser.getWindowHandles()).includes(handle),
    };
  };
}
