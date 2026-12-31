import path from 'node:path';
import url from 'node:url';
import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';
import { getLogDirName, waitForLog } from '../../lib/utils.js';
import { el } from './helpers.js';

type Realm = { greet(name: string): string; beforeReload?: boolean };

const logDir = path.join(
  path.dirname(url.fileURLToPath(import.meta.url)),
  '..',
  '..',
  'logs',
  getLogDirName('standard', 'react-native'),
);

const callGreet = (name: string) =>
  browser.reactNative.execute((_rn, name: string) => (globalThis as unknown as Realm).greet(name), name);

describe('reloadSession()', () => {
  before(async function () {
    this.timeout(600_000);
    await browser.reactNative.execute(() => {
      (globalThis as unknown as Realm).beforeReload = true;
    });
    const oldMock = await browser.reactNative.mock('greet');
    await oldMock.mockReturnValue('before the reload');
    expect(await callGreet('x')).toBe('before the reload');

    await browser.reloadSession();
    await el('counter').waitForDisplayed({ timeout: 90_000 });
  });

  after(async () => {
    await browser.reactNative.restoreAllMocks();
  });

  it('should run browser.reactNative.execute()', async () => {
    const sameApp = await browser.reactNative.execute(() => (globalThis as unknown as Realm).beforeReload === true);

    console.log(`[reload] the app ${sameApp ? 'kept running' : 'restarted'}`);
    expect(typeof sameApp).toBe('boolean');
  });

  it('should leave no mock from before the reload active', async () => {
    expect(await callGreet('RN')).toBe('Hello, RN!');
  });

  it('should mock a function, then restore it', async () => {
    const newMock = await browser.reactNative.mock('greet');
    await newMock.mockReturnValue('after the reload');

    expect(await callGreet('RN')).toBe('after the reload');
    await newMock.update();
    expect(newMock.mock.calls).toEqual([['RN']]);

    await browser.reactNative.restoreAllMocks();
    expect(await callGreet('RN')).toBe('Hello, RN!');
  });

  it('should keep capturing logs', async () => {
    const id = `reload ${Date.now()}`;

    await browser.reactNative.execute((_rn, id) => console.info(id), id);

    expect(await waitForLog(logDir, id, 15_000)).toBe(true);
  });
});
