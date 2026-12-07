// browser.dioxus.mock(command) — public entry point.

import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { DioxusMock } from '@wdio/native-types';

import { createMock } from '../mock.js';
import mockStore from '../mockStore.js';
import { runInterceptorScript } from './execute.js';

const interceptor = createIpcInterceptor('dioxus');

export async function mock(command: string, browserContext?: WebdriverIO.Browser): Promise<DioxusMock> {
  const owner = (browserContext ?? browser) as WebdriverIO.Browser;
  const existing = mockStore.getMocks(owner).find(([id]) => id === `dioxus.${command}`)?.[1];
  if (!existing) {
    return createMock(command, browserContext);
  }
  // Registering again gives the page a fresh inner mock, which also restores one a navigation wiped
  await runInterceptorScript<void>(owner, interceptor.buildRegistrationScript(command));
  await existing.mockReset();
  return existing;
}
