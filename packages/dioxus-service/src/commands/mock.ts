// browser.dioxus.mock(command) — public entry point.

import { instanceFailuresError, requireInstance, settleOnEach } from '@wdio/native-core';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusMock } from '@wdio/native-types';
import { isMultiremote } from '@wdio/native-utils';

import { createMock } from '../mock.js';
import mockStore from '../mockStore.js';
import { runInterceptorScript } from './execute.js';

const interceptor = createIpcInterceptor('dioxus');

// JSON.stringify leaves U+2028, U+2029 and `<` raw, which can break out of a script
function toScriptLiteral(value: string): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/</g, '\\x3C');
}

async function registerIfMissing(browser: WebdriverIO.Browser, command: string): Promise<void> {
  const isRegistered = await runInterceptorScript<boolean>(
    browser,
    `(_dx) => typeof window.__wdio_mocks__?.[${toScriptLiteral(command)}] === 'function'`,
  );
  if (!isRegistered) {
    await runInterceptorScript<void>(browser, interceptor.buildRegistrationScript(command));
  }
}

// A navigation wipes the page's mocks, so put a missing one back
async function ensureMockRegistered(browser: WebdriverIO.Browser, command: string): Promise<void> {
  if (!isMultiremote(browser)) {
    return registerIfMissing(browser, command);
  }
  const root = browser as unknown as WebdriverIO.MultiRemoteBrowser;
  const { failures } = await settleOnEach(
    root.instances.map((name) => ({ name })),
    ({ name }) => registerIfMissing(requireInstance(root, name), command),
  );
  if (failures.length > 0) {
    throw instanceFailuresError('mock', failures);
  }
}

export async function mock(command: string, browserContext?: WebdriverIO.Browser): Promise<DioxusMock> {
  const owner = (browserContext ?? browser) as WebdriverIO.Browser;
  const existing = mockStore.getMocks(owner).find(([id]) => id === `dioxus.${command}`)?.[1];
  if (!existing) {
    return createMock(command, browserContext);
  }
  await ensureMockRegistered(owner, command);
  await existing.mockReset();
  return existing;
}
