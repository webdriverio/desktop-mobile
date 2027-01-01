import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, expect } from '@wdio/globals';
import { getLogDirName, waitForLog } from '../../lib/utils.js';

const logProvider = process.env.DRIVER_PROVIDER === 'embedded' ? ('embedded' as const) : undefined;
const logDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../logs',
  getLogDirName('standard', 'dioxus', logProvider),
);

const getOs = async () =>
  (await browser.dioxus.execute(({ invoke }) => invoke<{ os: string }>('get_platform_info'))).os;

describe('reloadSession()', () => {
  before(async () => {
    const oldMock = await browser.dioxus.mock('get_platform_info');
    await oldMock.mockReturnValue({ os: 'before the reload' });
    expect(await getOs()).toBe('before the reload');

    await browser.reloadSession();
  });

  after(async () => {
    await browser.dioxus.restoreAllMocks();
  });

  it('should run browser.dioxus.execute()', async () => {
    expect(await browser.dioxus.execute(() => 6 * 7)).toBe(42);
  });

  it('should leave no mock from before the reload active', async () => {
    expect(await getOs()).not.toBe('before the reload');
  });

  it('should mock a command, then restore it', async () => {
    const newMock = await browser.dioxus.mock('get_platform_info');
    await newMock.mockReturnValue({ os: 'after the reload' });

    expect(await getOs()).toBe('after the reload');
    await newMock.update();
    expect(newMock).toHaveBeenCalledTimes(1);

    await browser.dioxus.restoreAllMocks();
    expect(await getOs()).not.toBe('after the reload');
  });

  it('should keep capturing logs', async () => {
    const id = `reload ${Date.now()}`;

    await browser.execute((id) => console.info(id), id);

    expect(await waitForLog(logDir, new RegExp(`\\[Dioxus:Frontend[^\\]]*\\].*${id}`))).toBe(true);
  });
});
