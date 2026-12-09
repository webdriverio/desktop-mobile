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
const SPY_CHECK_SCRIPT = `() => typeof window.__wdio_spy__?.fn === 'function'`;

async function registerIfMissing(browser: WebdriverIO.Browser, command: string, browserMode: boolean): Promise<void> {
  if (await runInterceptorScript<boolean>(browser, interceptor.buildRegistrationCheckScript(command))) {
    return;
  }
  // Only browser.url() sets the IPC layer up again, so a reload the app made itself leaves the page without it
  if (browserMode && !(await runInterceptorScript<boolean>(browser, SPY_CHECK_SCRIPT))) {
    throw new Error(
      `browser.dioxus.mock("${command}"): the page reloaded without browser.url(), so mocking isn't set up in it. ` +
        'Load the page with browser.url(), then call mock() again.',
    );
  }
  await runInterceptorScript<void>(browser, interceptor.buildRegistrationScript(command));
}

// A navigation wipes the page's mocks, so put a missing one back
async function ensureMockRegistered(
  browser: WebdriverIO.Browser,
  command: string,
  browserMode: boolean,
): Promise<void> {
  if (!isMultiremote(browser)) {
    return registerIfMissing(browser, command, browserMode);
  }
  const root = browser as unknown as WebdriverIO.MultiRemoteBrowser;
  const { failures } = await settleOnEach(
    root.instances.map((name) => ({ name })),
    ({ name }) => registerIfMissing(requireInstance(root, name), command, browserMode),
  );
  if (failures.length > 0) {
    throw instanceFailuresError('mock', failures);
  }
}

export async function mock(
  command: string,
  browserContext?: WebdriverIO.Browser,
  browserMode = false,
): Promise<DioxusMock> {
  const owner = (browserContext ?? browser) as WebdriverIO.Browser;
  const existing = mockStore.getMocks(owner).find(([id]) => id === `dioxus.${command}`)?.[1];
  if (!existing) {
    return createMock(command, browserContext);
  }
  try {
    await ensureMockRegistered(owner, command, browserMode);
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
