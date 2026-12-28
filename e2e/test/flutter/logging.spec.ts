import path from 'node:path';
import url from 'node:url';

import { browser, expect } from '@wdio/globals';

import { getLogDirName, readWdioLogs } from '../../lib/utils.js';

const dirname = path.dirname(url.fileURLToPath(import.meta.url));
const logDir = path.join(dirname, '..', '..', 'logs', getLogDirName(process.env.TEST_TYPE || 'standard', 'flutter'));

describe('Flutter device logs', () => {
  const marker = `wdio-device-log-${Date.now()}`;

  // The service reads the device's logs after each test, so the next test checks for the line
  it('should print a line in the app', async () => {
    await browser.flutter.execute('print', marker);
  });

  it('should write the line to the WebdriverIO log', async () => {
    const line = new RegExp(`\\[DEVICE:[^\\]]*\\].*${marker}`);
    await browser.waitUntil(async () => line.test(await readWdioLogs(logDir)), {
      timeout: 10_000,
      timeoutMsg: `"${marker}" is not in the WebdriverIO log`,
    });
  });

  it('should still be in the FLUTTER context', async () => {
    expect(await browser.getContext()).toBe('FLUTTER');
  });
});
