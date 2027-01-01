import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';

const isEmbedded = process.env.DRIVER_PROVIDER === 'embedded';
// The driver picks the window a session starts in, so one reload can land in the right window by chance
const RELOADS = isEmbedded ? 8 : 3;

// getTitle() would first move the session to the focused window
const getSessionTitle = () => browser.execute(() => document.title);

describe('reloadSession() with a splash window open', () => {
  it("should start each session in the label's window", async function () {
    this.timeout(300_000);
    const titles = [await getSessionTitle()];
    for (let i = 0; i < RELOADS; i++) {
      await browser.reloadSession();
      titles.push(await getSessionTitle());
    }

    console.log(`[reload] session windows: ${titles.join(', ')}`);
    if (!isEmbedded) {
      // The service moves only embedded sessions to the label's window
      this.skip();
    }
    expect(new Set(titles)).toEqual(new Set(['Tauri E2E Test App']));
  });

  it('should run browser.tauri.execute() in the session window', async function () {
    this.timeout(300_000);
    for (let i = 0; i < RELOADS; i++) {
      await browser.reloadSession();
      expect(await browser.tauri.execute(() => document.title)).toBe(await getSessionTitle());
    }
  });

  it("should mock the main window's calls after switching to it", async () => {
    await browser.tauri.switchWindow('main');
    const mock = await browser.tauri.mock('get_platform_info');
    await mock.mockReturnValue({ os: 'after the reload' });

    await browser.$('#invoke-api-button').click();

    await expect(browser.$('#app-call-result')).toHaveText(JSON.stringify({ os: 'after the reload' }));
    await browser.tauri.restoreAllMocks();
  });
});
