// Mock-lifecycle helpers — clear/reset/restore across every mock created against
// one bridge's store, or only those of a target. isMockFunction is a
// structural check used by callers to branch on mock-vs-plain functions.

import { errorMessage, type MockLifecycleOp, runBulkMockOp, targetMatcher } from '@wdio/native-utils';

import type { ElectrobunMockStore } from '../mockStore.js';

export interface MockStoreTarget {
  name?: string;
  store: ElectrobunMockStore;
  target?: string;
}

async function forEachMock(store: ElectrobunMockStore, target: string | undefined, op: MockLifecycleOp): Promise<void> {
  await runBulkMockOp(store.getMocks(), op, { matches: targetMatcher(target) });
}

export async function clearAllMocks(store: ElectrobunMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockClear');
}

export async function resetAllMocks(store: ElectrobunMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockReset');
}

export async function restoreAllMocks(store: ElectrobunMockStore, target?: string): Promise<void> {
  await forEachMock(store, target, 'mockRestore');
}

export async function runOnMockStores(
  commandName: string,
  targets: MockStoreTarget[],
  op: MockLifecycleOp,
): Promise<void> {
  const results = await Promise.allSettled(targets.map(({ store, target }) => forEachMock(store, target, op)));
  const failures = results.flatMap((result, i) =>
    result.status === 'rejected' ? [{ name: targets[i].name, error: result.reason as unknown }] : [],
  );
  if (failures.length === 0) {
    return;
  }
  // A single session has no instance name to add
  if (failures.length === 1 && failures[0].name === undefined) {
    throw failures[0].error;
  }
  const message = `${commandName} failed on ${failures
    .map(({ name, error }) => `${name}: ${errorMessage(error)}`)
    .join('; ')}`;
  throw failures.length === 1
    ? new Error(message, { cause: failures[0].error })
    : new AggregateError(
        failures.map(({ error }) => error),
        message,
      );
}

/**
 * True iff `candidate` is an ElectrobunMock — checked structurally via the
 * `__isElectrobunMock: true` flag set in mock.ts. A bare target-path string is
 * resolved against the store so `isMockFunction('api.fetchData')` works too.
 */
export function isMockFunction(candidate: unknown, store: ElectrobunMockStore): boolean {
  if (typeof candidate === 'string') {
    return store.getMock(candidate) !== undefined;
  }
  if (candidate == null || typeof candidate !== 'function') {
    return false;
  }
  return (candidate as { __isElectrobunMock?: unknown }).__isElectrobunMock === true;
}
