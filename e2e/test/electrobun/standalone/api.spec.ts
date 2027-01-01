import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import url from 'node:url';
import { cleanupWdioSession, createElectrobunCapabilities, startWdioSession } from '@wdio/electrobun-service';
import { cefBrowserVersion, resolveElectrobunAppPath } from '../../../lib/electrobunApp.js';
import type { PageWindow } from '../../../lib/pageGlobals.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, '../../../../fixtures/e2e-apps/electrobun');

type Page = { getValue?: () => string };
const callTarget = () => browser.electrobun.execute(() => (globalThis as unknown as Page).getValue?.());

// A new session sometimes hangs on Linux until the driver restarts, so start again with a new one
async function startSession(retries = 2): Promise<WebdriverIO.Browser> {
  try {
    return await startWdioSession(
      { ...createElectrobunCapabilities({ appBinaryPath: resolveElectrobunAppPath(appDir) }), ...cefBrowserVersion },
      { connectionRetryTimeout: 20_000 },
    );
  } catch (error) {
    if (retries === 0) {
      throw error;
    }
    console.error('Starting the session again:', error);
    return startSession(retries - 1);
  }
}

const browser = await startSession();

try {
  await browser.$('#increment-button').click();
  const counter = await browser.electrobun.execute(
    () => (globalThis as unknown as PageWindow).document.getElementById('counter')?.textContent,
  );
  assert.equal(counter, '1');

  await browser.electrobun.execute(() => {
    (globalThis as unknown as Page).getValue = () => 'real';
  });
  const mock = await browser.electrobun.mock('getValue');
  await mock.mockReturnValue('mocked');
  assert.equal(await callTarget(), 'mocked');

  await browser.reloadSession();
  assert.notEqual(await callTarget(), 'mocked');
} finally {
  await cleanupWdioSession(browser);
}

console.log('✅ Cleanup complete');

// WebdriverIO can leave handles open that stop the process from exiting
process.exit(0);
