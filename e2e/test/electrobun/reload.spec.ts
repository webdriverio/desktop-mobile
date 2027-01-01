import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';

type Page = {
  document: { title: string };
  getReloadValue?: () => string;
  __WDIO_ELECTROBUN_LOGS__?: { args: string[] }[];
};

const defineTarget = () =>
  browser.electrobun.execute(() => {
    (globalThis as unknown as Page).getReloadValue = () => 'real';
  });
const callTarget = () => browser.electrobun.execute(() => (globalThis as unknown as Page).getReloadValue?.());

describe('reloadSession()', () => {
  before(async () => {
    await defineTarget();
    const oldMock = await browser.electrobun.mock('getReloadValue');
    await oldMock.mockReturnValue('before the reload');
    expect(await callTarget()).toBe('before the reload');

    await browser.reloadSession();
  });

  after(async () => {
    await browser.electrobun.restoreAllMocks();
  });

  it('should run browser.electrobun.execute()', async () => {
    expect(await browser.electrobun.execute(() => 6 * 7)).toBe(42);
  });

  it('should leave no mock from before the reload active', async () => {
    expect(await callTarget()).not.toBe('before the reload');
    expect(browser.electrobun.isMockFunction('getReloadValue')).toBe(false);
  });

  it('should mock a function, then restore it', async () => {
    await defineTarget();
    const newMock = await browser.electrobun.mock('getReloadValue');
    await newMock.mockReturnValue('after the reload');

    expect(await callTarget()).toBe('after the reload');
    await newMock.update();
    expect(newMock).toHaveBeenCalledTimes(1);

    await browser.electrobun.restoreAllMocks();
    expect(await callTarget()).toBe('real');
  });

  it('should keep capturing the webview console on Linux', async function () {
    if (process.platform !== 'linux') {
      this.skip();
    }
    const id = `reload ${Date.now()}`;

    await browser.electrobun.execute((_eb, id) => console.info(id), id);

    const logs = await browser.electrobun.execute(() => (globalThis as unknown as Page).__WDIO_ELECTROBUN_LOGS__ ?? []);
    expect(logs.flatMap(({ args }) => args).some((arg) => arg.includes(id))).toBe(true);
  });

  // Last, because it reloads again
  it('should run scripts in the window element commands use', async () => {
    for (const label of await browser.electrobun.listWindows()) {
      await browser.electrobun.switchWindow(label);
      await browser.reloadSession();

      expect(await browser.getTitle()).toBe(
        await browser.electrobun.execute(() => (globalThis as unknown as Page).document.title),
      );
    }
  });
});
