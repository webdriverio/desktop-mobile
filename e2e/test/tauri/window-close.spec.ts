import { browser, expect } from '@wdio/globals';
import { withExecuteOptions } from '@wdio/tauri-service';

describe('closing the window the session is in', () => {
  it('should move the session and its scripts to a window still open', async () => {
    await browser.tauri.execute(({ core }) => core.invoke('open_transient_window'));
    // Focus recovery takes the session to the only window shown
    await expect(browser).toHaveTitle('Transient Window');

    const windowCount = (await browser.getWindowHandles()).length;
    // The script runs in the window it closes, so it has to return first
    await browser.tauri.execute(
      ({ core }) => {
        setTimeout(() => core.invoke('close_transient_window'), 100);
      },
      withExecuteOptions({ windowLabel: 'transient' }),
    );
    await browser.waitUntil(async () => (await browser.getWindowHandles()).length < windowCount);

    await expect(browser).toHaveTitle('Tauri E2E Test App');
    await expect(browser.$('#counter')).toExist();
    expect(await browser.tauri.execute(() => document.title)).toBe('Tauri E2E Test App');

    const mock = await browser.tauri.mock('get_platform_info');
    await browser.tauri.execute(async ({ core }) => {
      await core.invoke('get_platform_info');
    });
    await mock.update();
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('should run scripts in a window that closed and opened again with the same label', async () => {
    const inMain = withExecuteOptions({ windowLabel: 'main' });
    const inTransient = withExecuteOptions({ windowLabel: 'transient' });

    for (let opened = 0; opened < 2; opened++) {
      await browser.tauri.execute(({ core }) => core.invoke('open_transient_window'), inMain);
      await browser.waitUntil(
        async () => (await browser.tauri.execute(() => document.title, inTransient)) === 'Transient Window',
      );
      await browser.tauri.execute(({ core }) => core.invoke('close_transient_window'), inMain);
      await browser.waitUntil(async () => !(await browser.tauri.listWindows()).includes('transient'));
    }
  });
});
