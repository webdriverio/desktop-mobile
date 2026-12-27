// browser.dioxus.mock(command) — public entry point.

import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusMock } from '@wdio/native-types';
import { createLogger, isMultiremote } from '@wdio/native-utils';

import { createMock } from '../mock.js';
import mockStore from '../mockStore.js';
import { runInterceptorScript } from './execute.js';

const log = createLogger('dioxus-service', 'mock');
const interceptor = createIpcInterceptor('dioxus');
const SPY_CHECK_SCRIPT = `() => typeof window.__wdio_spy__?.fn === 'function'`;
const pendingRegistrations = new WeakMap<WebdriverIO.Browser, Map<string, Promise<void>>>();

async function registerIfMissing(browser: WebdriverIO.Browser, command: string, browserMode: boolean): Promise<void> {
  if (await runInterceptorScript<boolean>(browser, interceptor.buildRegistrationCheckScript(command))) {
    return;
  }
  if (browserMode && !(await runInterceptorScript<boolean>(browser, SPY_CHECK_SCRIPT))) {
    throw new Error(
      `browser.dioxus.mock("${command}"): the page was reloaded outside browser.url(), which removed the service's mock setup. ` +
        'Load the page with browser.url(), then call mock() again.',
    );
  }
  await runInterceptorScript<void>(browser, interceptor.buildRegistrationScript(command));
}

async function registerAgainAndReset(
  owner: WebdriverIO.Browser,
  existing: DioxusMock,
  command: string,
  browserMode: boolean,
): Promise<void> {
  try {
    // A navigation empties the page's mocks, so put a missing one back
    await registerIfMissing(owner, command, browserMode);
  } catch (error) {
    // The script may have registered before failing, so reset the outer mock to match
    try {
      await existing.mockReset();
    } catch (resetError) {
      log.debug(`[${command}] Reset after a failed registration also failed:`, resetError);
    }
    throw error;
  }
  await existing.mockReset();
}

export async function mock(
  command: string,
  browserContext?: WebdriverIO.Browser,
  browserMode = false,
): Promise<DioxusMock> {
  const owner = (browserContext ?? browser) as WebdriverIO.Browser;
  // A root mock gets no calls from the apps, so not.toHaveBeenCalled() would always pass
  if (isMultiremote(owner)) {
    throw new Error(
      "browser.dioxus.mock() can't be called on the multiremote root. " +
        `Call it on each instance instead: browser.getInstance('<name>').dioxus.mock('${command}')`,
    );
  }
  const existing = mockStore.getMocks(owner).find(([id]) => id === `dioxus.${command}`)?.[1];
  if (!existing) {
    return createMock(command, browserContext);
  }
  let inflight = pendingRegistrations.get(owner);
  if (!inflight) {
    inflight = new Map();
    pendingRegistrations.set(owner, inflight);
  }
  let registration = inflight.get(command);
  if (!registration) {
    const run = registerAgainAndReset(owner, existing, command, browserMode);
    registration = run.finally(() => {
      if (inflight.get(command) === registration) {
        inflight.delete(command);
      }
    });
    inflight.set(command, registration);
  }
  await registration;
  return existing;
}
