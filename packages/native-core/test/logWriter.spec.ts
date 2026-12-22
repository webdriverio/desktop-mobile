import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogCapture } from '../src/logCapture.js';
import {
  bindLogContext,
  closeLogWriter,
  getLogWriter,
  isLogWriterInitialized,
  withStandaloneLogs,
} from '../src/logWriter.js';

const service = 'test-service';
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'wdio-logs-'));
});

afterEach(async () => {
  await closeLogWriter(service);
  await rm(root, { recursive: true, force: true });
});

function readLog(file: string | undefined) {
  assert.isDefined(file);
  return readFile(file, 'utf8');
}

async function start(dir: string) {
  const writer = getLogWriter(service);
  writer.initialize(dir);
  const stream = new PassThrough();
  const capture = createLogCapture({
    stream,
    identifier: service,
    onLine: (line) => getLogWriter(service).write(line),
  });
  return { stream, capture, file: writer.getLogFile() };
}

async function stop(session: Awaited<ReturnType<typeof start>>) {
  session.capture?.close();
  session.stream.end();
  await closeLogWriter(service);
}

describe('standalone log writers', () => {
  it('should route stream lines to the session that registered them and leave the other session and runner open', async () => {
    const runner = getLogWriter(service);
    runner.initialize(join(root, 'runner'));
    const { init, cleanup } = withStandaloneLogs(start, stop);
    const [a, b] = await Promise.all([init(join(root, 'a')), init(join(root, 'b'))]);
    a.stream.write('only A\n');
    b.stream.write('only B\n');
    await cleanup(a);
    b.stream.write('after A closed\n');
    await cleanup(b);

    expect(getLogWriter(service)).toBe(runner);
    expect(isLogWriterInitialized(service)).toBe(true);
    const logA = await readLog(a.file);
    expect(logA).toContain('only A');
    expect(logA).not.toContain('only B');
    const logB = await readLog(b.file);
    expect(logB).toContain('only B');
    expect(logB).toContain('after A closed');
    expect(logB).not.toContain('only A');
  });

  it('should give sessions started in the same millisecond separate files', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { init, cleanup } = withStandaloneLogs(start, stop);
      const a = await init(root);
      const b = await init(root);
      await Promise.all([cleanup(b), cleanup(a)]);
      expect(a.file).not.toBe(b.file);
    } finally {
      vi.useRealTimers();
    }
  });

  it("should flush a failed startup's log without closing the live session or masking the error", async () => {
    const error = new Error('failed to prepare');
    const { init, cleanup } = withStandaloneLogs(start, stop);
    const live = await init(join(root, 'live'));
    let file: string | undefined;
    const failed = withStandaloneLogs(async () => {
      const writer = getLogWriter(service);
      writer.initialize(join(root, 'failed'));
      file = writer.getLogFile();
      writer.write('startup');
      throw error;
    }, stop);

    await expect(failed.init()).rejects.toBe(error);
    live.stream.write('still open\n');
    await cleanup(live);
    expect(await readLog(file)).toContain('startup');
    expect(await readLog(live.file)).toContain('still open');
  });

  it("should keep a runner callback on the runner's writer inside a standalone session", async () => {
    const runner = getLogWriter(service);
    let observed: unknown;
    const callback = bindLogContext(() => {
      observed = getLogWriter(service);
    });
    const { init, cleanup } = withStandaloneLogs(
      async () => {
        callback();
        return {};
      },
      async () => {},
    );
    await cleanup(await init());
    expect(observed).toBe(runner);
  });
});
