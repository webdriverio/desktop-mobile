import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getLogWriter, withStandaloneLogs } from '@wdio/native-core';
import type { Browser as PuppeteerBrowser } from 'puppeteer-core';
import { assert, expect, it, onTestFinished } from 'vitest';

import type { ElectronCdpBridge } from '../src/bridge.js';
import { LogCaptureManager } from '../src/logCapture.js';

async function start(dir: string) {
  const writer = getLogWriter('electron-service');
  writer.initialize(dir);
  const file = writer.getLogFile();
  assert.isDefined(file);

  const manager = new LogCaptureManager();
  const main = Object.assign(new EventEmitter(), { send: async () => ({}) });
  const renderer = Object.assign(new EventEmitter(), { send: async () => ({}), detach: async () => {} });
  const page = { type: () => 'page', _targetId: 'tab', createCDPSession: async () => renderer };
  const browser = Object.assign(new EventEmitter(), { targets: () => [page] });
  const options = {
    captureMainProcessLogs: true,
    captureRendererLogs: true,
    mainProcessLogLevel: 'info',
    rendererLogLevel: 'info',
  } as const;
  await manager.captureMainProcessLogs(main as unknown as ElectronCdpBridge, options);
  await manager.captureRendererLogs(browser as unknown as PuppeteerBrowser, options);

  return {
    file,
    manager,
    emit(message: string) {
      const event = { type: 'info', args: [{ type: 'string', value: message }] };
      main.emit('Runtime.consoleAPICalled', event);
      renderer.emit('Runtime.consoleAPICalled', event);
    },
  };
}

it.each([
  { first: 'A', last: 'B' },
  { first: 'B', last: 'A' },
] as const)('should route CDP logs to each session file when $first closes before $last', async ({ first, last }) => {
  const root = await mkdtemp(join(tmpdir(), 'wdio-electron-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const { init, cleanup } = withStandaloneLogs(start, async ({ manager }) => {
    manager.stopCapture();
  });
  const [A, B] = await Promise.all([init(join(root, 'a')), init(join(root, 'b'))]);
  const sessions = { A, B };

  A.emit('from A');
  B.emit('from B');
  await cleanup(sessions[first]);
  sessions[last].emit('still active');
  await cleanup(sessions[last]);

  const lines = async (file: string) => (await readFile(file, 'utf8')).match(/\[Electron:\w+\] .+/g);
  const expected = (...messages: string[]) =>
    messages.flatMap((message) => [`[Electron:MainProcess] ${message}`, `[Electron:Renderer] ${message}`]);

  expect(await lines(sessions[first].file)).toEqual(expected(`from ${first}`));
  expect(await lines(sessions[last].file)).toEqual(expected(`from ${last}`, 'still active'));
});
