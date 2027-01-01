import { expect, multiRemoteBrowser } from '@wdio/globals';
import '@wdio/native-types';

const getOs = async (browser: WebdriverIO.Browser) =>
  (await browser.tauri.execute(({ core }) => core.invoke<{ os: string }>('get_platform_info'))).os;

describe('reloadSession() using Multiremote', () => {
  it("should remove only the reloaded instance's mocks", async function () {
    this.timeout(120_000);
    const root = multiRemoteBrowser as unknown as WebdriverIO.MultiRemoteBrowser;
    const browserA = root.getInstance('browserA');
    const browserB = root.getInstance('browserB');
    const realOs = await getOs(browserA);
    const mockA = await browserA.tauri.mock('get_platform_info');
    await mockA.mockReturnValue({ os: 'mock-a' });
    const mockB = await browserB.tauri.mock('get_platform_info');
    await mockB.mockReturnValue({ os: 'mock-b' });

    await browserA.reloadSession();

    expect(await getOs(browserA)).toBe(realOs);
    expect(await getOs(browserB)).toBe('mock-b');
    await root.tauri.restoreAllMocks();
  });
});
