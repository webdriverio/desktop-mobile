// Mock-lifecycle helpers — clear/reset/restore across every mock the
// service has created, or only those of a target.

import { forEachInstance } from '@wdio/native-core';
import { errorMessage, isMultiremote, type MockLifecycleOp, runBulkMockOp, targetMatcher } from '@wdio/native-utils';

import mockStore, { type MockOwner } from '../mockStore.js';

export interface MockOwnerTarget {
  name?: string;
  owner: MockOwner;
  caps?: WebdriverIO.Capabilities;
}

// A multiremote root covers every instance's mocks, then the mocks created on the root itself.
export async function getMockOwners(browser: MockOwner, capabilities?: unknown): Promise<MockOwnerTarget[]> {
  if (!isMultiremote(browser)) {
    return [{ owner: browser }];
  }
  const targets: MockOwnerTarget[] = [];
  await forEachInstance(
    browser,
    (instance, { name, caps }) => {
      targets.push({ name, owner: instance, caps });
    },
    capabilities,
  );
  return [...targets, { name: 'the multiremote root', owner: browser }];
}

export async function runOnMockOwners(
  commandName: string,
  targets: Array<MockOwnerTarget & { target?: string }>,
  op: MockLifecycleOp,
): Promise<void> {
  const failures: Array<{ name?: string; error: unknown }> = [];
  for (const { name, owner, target } of targets) {
    try {
      await runBulkMockOp(mockStore.getMocks(owner), op, { matches: targetMatcher(target, 'dioxus') });
    } catch (error) {
      failures.push({ name, error });
    }
  }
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

async function runOnMocks(
  commandName: string,
  browser: MockOwner,
  op: MockLifecycleOp,
  target: string | undefined,
): Promise<void> {
  const targets = await getMockOwners(browser);
  await runOnMockOwners(
    commandName,
    targets.map((owner) => ({ ...owner, target })),
    op,
  );
}

export async function clearAllMocks(browser: MockOwner, target?: string): Promise<void> {
  await runOnMocks('clearAllMocks', browser, 'mockClear', target);
}

export async function resetAllMocks(browser: MockOwner, target?: string): Promise<void> {
  await runOnMocks('resetAllMocks', browser, 'mockReset', target);
}

export async function restoreAllMocks(browser: MockOwner, target?: string): Promise<void> {
  await runOnMocks('restoreAllMocks', browser, 'mockRestore', target);
}

/**
 * True iff `candidate` is a DioxusMock — checked structurally via the
 * `__isDioxusMock: true` flag created in mock.ts.
 */
export function isMockFunction(candidate: unknown): boolean {
  if (candidate == null || typeof candidate !== 'function') {
    return false;
  }
  const flag = (candidate as { __isDioxusMock?: unknown }).__isDioxusMock;
  return flag === true;
}
