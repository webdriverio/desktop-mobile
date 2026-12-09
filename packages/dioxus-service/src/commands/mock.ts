// browser.dioxus.mock(command) — public entry point.

import { instanceFailuresError, requireInstance, settleOnEach } from '@wdio/native-core';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusMock } from '@wdio/native-types';
import { createLogger, isMultiremote } from '@wdio/native-utils';

import { createMock } from '../mock.js';
import mockStore from '../mockStore.js';
import { runInterceptorScript } from './execute.js';

const log = createLogger('dioxus-service', 'mock');
const interceptor = createIpcInterceptor('dioxus');

async function registerIfMissing(browser: WebdriverIO.Browser, command: string): Promise<void> {
  if (!(await runInterceptorScript<boolean>(browser, interceptor.buildRegistrationCheckScript(command)))) {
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
  try {
    await ensureMockRegistered(owner, command);
  } catch (error) {
    // Instances that did register hold a fresh in-page mock, so reset the test side to match
    try {
      await existing.mockReset();
    } catch (resetError) {
      log.debug(`[${command}] Reset after a failed registration also failed:`, resetError);
    }
    throw error;
  }
  await existing.mockReset();
  return existing;
}
