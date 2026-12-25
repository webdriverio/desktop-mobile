import { type MockLifecycleOp, runBulkMockOp, targetMatcher } from '@wdio/native-utils';

import type { FlutterMockStore } from '../mockStore.js';

async function forEachMock(store: FlutterMockStore, target: string | undefined, op: MockLifecycleOp): Promise<void> {
  await runBulkMockOp(store.getMocks(), op, { matches: targetMatcher(target) });
}

export async function clearAllMocks(store: FlutterMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockClear');
}

export async function resetAllMocks(store: FlutterMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockReset');
}

export async function restoreAllMocks(store: FlutterMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockRestore');
}

export function isMockFunction(candidate: unknown, store: FlutterMockStore): boolean {
  if (typeof candidate === 'string') {
    return store.getMock(candidate) !== undefined;
  }
  if (candidate == null || typeof candidate !== 'function') {
    return false;
  }
  return (candidate as { __isFlutterMock?: unknown }).__isFlutterMock === true;
}
