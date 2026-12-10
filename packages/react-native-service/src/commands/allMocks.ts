// Mock-lifecycle helpers — clear/reset/restore across every mock created against
// one bridge's store, and isMockFunction structural check. Each takes an optional target.

import { type MockLifecycleOp, runBulkMockOp, targetMatcher } from '@wdio/native-utils';

import type { ReactNativeMockStore } from '../mockStore.js';

async function forEachMock(
  store: ReactNativeMockStore,
  target: string | undefined,
  op: MockLifecycleOp,
): Promise<void> {
  await runBulkMockOp(store.getMocks(), op, { matches: targetMatcher(target) });
}

export async function clearAllMocks(store: ReactNativeMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockClear');
}

export async function resetAllMocks(store: ReactNativeMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockReset');
}

export async function restoreAllMocks(store: ReactNativeMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockRestore');
}

export function isMockFunction(candidate: unknown, store: ReactNativeMockStore): boolean {
  if (typeof candidate === 'string') {
    return store.getMock(candidate) !== undefined;
  }
  if (candidate == null || typeof candidate !== 'function') {
    return false;
  }
  return (candidate as { __isReactNativeMock?: unknown }).__isReactNativeMock === true;
}
