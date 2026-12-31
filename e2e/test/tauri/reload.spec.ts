import path from 'node:path';
import url from 'node:url';
import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';
import { getLogDirName, waitForLog } from '../../lib/utils.js';

type Marked = { beforeReload?: boolean };
type DriverProvider = 'external' | 'crabnebula' | 'embedded' | undefined;

const logDir = path.join(
  path.dirname(url.fileURLToPath(import.meta.url)),
  '..',
  '..',
  'logs',
  getLogDirName('standard', 'tauri', process.env.DRIVER_PROVIDER as DriverProvider),
);

const getPlatformInfo = () => browser.tauri.execute(({ core }) => core.invoke<{ os: string }>('get_platform_info'));

describe('reloadSession()', () => {
  before(async function () {
    this.timeout(300_000);
    await browser.execute(() => {
      (globalThis as Marked).beforeReload = true;
    });
    const oldMock = await browser.tauri.mock('get_platform_info');
    await oldMock.mockReturnValue({ os: 'before the reload' });
    expect((await getPlatformInfo()).os).toBe('before the reload');

    await browser.reloadSession();
  });

  after(async () => {
    await browser.tauri.restoreAllMocks();
  });

  it('should run browser.execute()', async () => {
    const samePage = await browser.execute(() => (globalThis as Marked).beforeReload === true);

    console.log(`[reload] the app ${samePage ? 'kept running' : 'restarted'}`);
    expect(typeof samePage).toBe('boolean');
  });

  it('should run browser.tauri.execute()', async () => {
    expect(await browser.tauri.execute(() => 6 * 7)).toBe(42);
  });

  it('should run scripts in the window element commands use', async () => {
    expect(await browser.tauri.execute(() => document.title)).toBe(await browser.getTitle());
  });

  it('should leave no mock from before the reload active', async () => {
    expect((await getPlatformInfo()).os).not.toBe('before the reload');
  });

  it("should mock the app's own calls, then restore them", async () => {
    const newMock = await browser.tauri.mock('get_platform_info');
    await newMock.mockReturnValue({ os: 'after the reload' });

    await browser.$('#invoke-api-button').click();

    await expect(browser.$('#app-call-result')).toHaveText(JSON.stringify({ os: 'after the reload' }));
    await newMock.update();
    expect(newMock).toHaveBeenCalledTimes(1);

    await browser.tauri.restoreAllMocks();
    expect((await getPlatformInfo()).os).not.toBe('after the reload');
  });

  it('should keep capturing logs', async () => {
    const id = `reload ${Date.now()}`;

    await browser.execute((id) => console.info(id), id);

    expect(await waitForLog(logDir, new RegExp(`\\[Tauri:Frontend[^\\]]*\\].*${id}`))).toBe(true);
  });
});
