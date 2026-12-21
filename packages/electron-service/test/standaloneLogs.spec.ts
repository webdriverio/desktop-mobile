import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { closeLogWriter, getLogWriter, withStandaloneLogs } from '@wdio/native-core';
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

it.each([0, 1])('routes CDP events to their own files when standalone session %i closes first', async (first) => {
  const root = await mkdtemp(join(tmpdir(), 'wdio-electron-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const { init, cleanup } = withStandaloneLogs(start, async ({ manager }) => {
    manager.stopCapture();
    await closeLogWriter('electron-service');
  });
  const sessions = await Promise.all([init(join(root, 'a')), init(join(root, 'b'))]);

  sessions[0].emit('from A');
  sessions[1].emit('from B');
  await cleanup(sessions[first]);
  sessions[1 - first].emit('still active');
  await cleanup(sessions[1 - first]);

  for (const [index, session] of sessions.entries()) {
    const log = await readFile(session.file, 'utf8');
    for (const source of ['MainProcess', 'Renderer']) {
      expect(log).toContain(`[Electron:${source}] from ${index === 0 ? 'A' : 'B'}`);
      expect(log.includes(`[Electron:${source}] still active`)).toBe(index !== first);
    }
    expect(log).not.toContain(index === 0 ? 'from B' : 'from A');
  }
});
