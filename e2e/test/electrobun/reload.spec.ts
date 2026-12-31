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
  before(async function () {
    this.timeout(300_000);
    await defineTarget();
    const oldMock = await browser.electrobun.mock('getReloadValue');
    await oldMock.mockReturnValue('before the reload');
    expect(await callTarget()).toBe('before the reload');

    const start = Date.now();
    await browser.reloadSession();
    console.log(`[reload] took ${Date.now() - start} ms`);
  });

  after(async () => {
    await browser.electrobun.restoreAllMocks();
  });

  it('should run browser.electrobun.execute()', async () => {
    expect(await browser.electrobun.execute(() => 6 * 7)).toBe(42);
  });

  it('should leave no mock from before the reload active', async () => {
    const value = await callTarget();

    console.log(`[reload] the app ${value == null ? 'restarted' : 'kept running'}`);
    expect(value).not.toBe('before the reload');
  });

  it('should mock a function, then restore it', async () => {
    await browser.electrobun.restoreAllMocks();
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
  it('should run scripts in the window element commands use', async function () {
    this.timeout(300_000);
    const windows: { label: string; scripts: string; elements: string }[] = [];
    for (const label of await browser.electrobun.listWindows()) {
      await browser.electrobun.switchWindow(label);
      await browser.reloadSession();
      windows.push({
        label,
        scripts: await browser.electrobun.execute(() => (globalThis as unknown as Page).document.title),
        elements: await browser.getTitle(),
      });
    }

    console.log(`[reload] windows: ${JSON.stringify(windows)}`);
    expect(windows.filter(({ scripts, elements }) => scripts !== elements)).toEqual([]);
  });
});
