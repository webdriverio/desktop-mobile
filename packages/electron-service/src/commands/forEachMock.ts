import { forEachInstance, instanceFailuresError, settleOnEach } from '@wdio/native-core';
import { isMultiremote, type MockLifecycleOp, runBulkMockOp } from '@wdio/native-utils';

import mockStore, { type MockOwner } from '../mockStore.js';

export interface ElectronServiceContext {
  browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
}

export interface MockOwnerTarget {
  name?: string;
  owner: MockOwner;
  caps?: WebdriverIO.Capabilities;
}

// A multiremote root covers every instance's mocks, then the mocks created on the root itself
export async function getMockOwners(browser: MockOwner): Promise<MockOwnerTarget[]> {
  if (!isMultiremote(browser)) {
    return [{ owner: browser }];
  }
  const targets: MockOwnerTarget[] = [];
  await forEachInstance(browser, (instance, { name, caps }) => {
    targets.push({ name, owner: instance, caps });
  });
  return [...targets, { name: 'the multiremote root', owner: browser }];
}

export async function runOnMockOwners(
  commandName: string,
  targets: MockOwnerTarget[],
  run: (owner: MockOwner) => Promise<unknown>,
): Promise<void> {
  const { failures } = await settleOnEach(targets, ({ owner }) => run(owner));
  if (failures.length === 0) {
    return;
  }
  // A single session has no instance name to add
  if (failures.length === 1 && failures[0].name === undefined) {
    throw failures[0].error;
  }
  throw instanceFailuresError(commandName, failures);
}

function targetMatcher(target: string): (name: string) => boolean {
  const targetName = `electron.${target}`;
  if (target.includes('*')) {
    const pattern = new RegExp(`^${targetName.split('*').map(escapeRegExp).join('.*')}$`);
    return (name) => pattern.test(name);
  }
  return (name) => name === targetName || name.startsWith(`${targetName}.`);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function runMockOp(owner: MockOwner, op: MockLifecycleOp, target?: string): Promise<void> {
  await runBulkMockOp(mockStore.getMocks(owner), op, { matches: target ? targetMatcher(target) : undefined });
}

export async function forEachMock(
  commandName: string,
  context: ElectronServiceContext | undefined,
  op: MockLifecycleOp,
  target?: string,
): Promise<void> {
  const browser = context?.browser ?? globalThis.browser;
  if (!browser) {
    throw new Error(`${commandName} requires a valid browser context`);
  }
  await runOnMockOwners(commandName, await getMockOwners(browser), (owner) => runMockOp(owner, op, target));
}
