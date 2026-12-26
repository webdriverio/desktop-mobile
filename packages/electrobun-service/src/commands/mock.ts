// browser.electrobun.mock(target) — public entry point.

import type { ElectrobunMock } from '@wdio/native-types';

import { createMock } from '../mock.js';
import type { ElectrobunMockStore } from '../mockStore.js';
import type { ActiveMockWindow } from '../mockWindow.js';

export function mock(
  target: string,
  activeWindow: ActiveMockWindow,
  store: ElectrobunMockStore,
): Promise<ElectrobunMock> {
  return createMock(target, activeWindow, store);
}
