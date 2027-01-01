import { expect, multiRemoteBrowser } from '@wdio/globals';
import '@wdio/native-types';

type Page = { getReloadValue?: () => string };

const mockTarget = async (browser: WebdriverIO.Browser, value: string) => {
  await browser.electrobun.execute(() => {
    (globalThis as unknown as Page).getReloadValue = () => 'real';
  });
  const mock = await browser.electrobun.mock('getReloadValue');
  await mock.mockReturnValue(value);
};
const callTarget = (browser: WebdriverIO.Browser) =>
  browser.electrobun.execute(() => (globalThis as unknown as Page).getReloadValue?.());

describe('reloadSession() using Multiremote', () => {
  it("should remove only the reloaded instance's mocks", async () => {
    const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;
    const instanceA = multi.getInstance('instanceA');
    const instanceB = multi.getInstance('instanceB');
    await mockTarget(instanceA, 'mock-a');
    await mockTarget(instanceB, 'mock-b');

    await instanceA.reloadSession();

    expect(await callTarget(instanceA)).not.toBe('mock-a');
    expect(await callTarget(instanceB)).toBe('mock-b');
    await instanceB.electrobun.restoreAllMocks();
  });
});
