// Reconciled from packages/tauri-service/src/logWriter.ts and
// packages/electron-service/src/logWriter.ts.
//
// Divergences resolved by taking the superset:
//   - Tauri's LogWriterContext (workerId, specName) is preserved as optional.
//   - Electron's async close() with stream-flush callback is the canonical
//     signature — Tauri's previous void-returning close() callers should be
//     awaited where possible (no caller currently relies on synchronous
//     completion).
//   - Tauri's write(message, prefixedMessage?) signature is preserved;
//     Electron callers pass a single arg unchanged.
//   - The service-name prefix in the formatted log line (previously hardcoded
//     to 'tauri-service:service:' or 'electron-service:service:') is now a
//     constructor arg, so each service tags its own lines.
//

import { AsyncLocalStorage } from 'node:async_hooks';
import { createWriteStream, existsSync, mkdirSync, type WriteStream } from 'node:fs';
import { join, resolve } from 'node:path';

import { createLogger } from '@wdio/native-utils';

const log = createLogger('native-core');
const openFiles = new Set<string>();

/**
 * Context for log file naming.
 */
export interface LogWriterContext {
  /** Worker ID for multi-worker mode. Suffixed onto the filename when present. */
  workerId?: string;
  /** Spec name for identification. Currently informational; not used in the filename. */
  specName?: string;
}

/**
 * Captures service logs to a timestamped file under a directory.
 *
 * Used in both WDIO test-runner mode and standalone mode by every native
 * desktop service (Tauri, Electron, Dioxus).
 */
export class LogWriter {
  private logStream?: WriteStream;
  private logDir?: string;
  private logFile?: string;
  private readonly serviceName: string;

  /**
   * @param serviceName - Short service identifier emitted in each log line
   *                      (e.g. 'tauri-service', 'electron-service'). Surfaces
   *                      in formatted output as `<iso> INFO <serviceName>:service: <message>`.
   */
  constructor(serviceName: string) {
    this.serviceName = serviceName;
  }

  /**
   * Initialise the log writer. Creates the directory if it doesn't exist and
   * opens an append-mode write stream to a timestamped file.
   */
  initialize(logDir: string, context?: LogWriterContext): void {
    this.logDir = logDir;

    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const contextSuffix = context?.workerId ? `-${context.workerId}` : '';
    // createWriteStream opens asynchronously, so a second session can pick the same path before it exists.
    const stem = join(this.logDir, `wdio${contextSuffix}-${timestamp}`);
    let file = `${stem}.log`;
    for (let n = 2; openFiles.has(resolve(file)); n++) {
      file = `${stem}-${n}.log`;
    }
    this.logFile = file;
    this.logStream = createWriteStream(file, { flags: 'a' });
    const path = resolve(file);
    openFiles.add(path);
    this.logStream.once('close', () => openFiles.delete(path));
  }

  /**
   * Write a log message. If `prefixedMessage` is supplied, it's used instead
   * of `message` (callers use this to embed an already-decorated line). If
   * the writer hasn't been initialised, falls back to stdout.
   */
  write(message: string, prefixedMessage?: string): void {
    if (!this.logStream) {
      // biome-ignore lint/suspicious/noConsole: stdout fallback before the log file is open
      console.log(message);
      return;
    }

    const timestamp = new Date().toISOString();
    const logMessage = prefixedMessage ?? message;
    const formattedMessage = `${timestamp} INFO ${this.serviceName}:service: ${logMessage}\n`;
    this.logStream.write(formattedMessage);
  }

  /**
   * Close the underlying write stream. Resolves once the stream has flushed.
   */
  close(): Promise<void> {
    return new Promise((resolve) => {
      if (this.logStream) {
        this.logStream.end(() => {
          this.logStream = undefined;
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  getLogDir(): string | undefined {
    return this.logDir;
  }

  getLogFile(): string | undefined {
    return this.logFile;
  }
}

type Writers = Map<string, LogWriter>;
const runnerWriters: Writers = new Map();
const standalone = new AsyncLocalStorage<Writers>();

function currentWriters(): Writers {
  return standalone.getStore() ?? runnerWriters;
}

// Stream and CDP callbacks can run in the emitter's context, outside the session that registered them.
export function bindLogContext<Args extends unknown[]>(forward: (...args: Args) => void): (...args: Args) => void {
  const writers = currentWriters();
  return (...args) => standalone.run(writers, forward, ...args);
}

/** Keep a standalone session's log writers together from startup through its last shutdown message. */
export function withStandaloneLogs<Args extends unknown[], Browser extends object>(
  start: (...args: Args) => Promise<Browser>,
  stop: (browser: Browser) => Promise<void>,
) {
  const sessions = new WeakMap<Browser, Writers>();

  async function closeRemaining(writers: Writers) {
    for (const name of writers.keys()) {
      await closeLogWriter(name).catch((error: unknown) =>
        log.warn(`Failed to close log writer for ${name}: ${error}`),
      );
    }
  }

  return {
    init(...args: Args) {
      const writers: Writers = new Map();
      return standalone.run(writers, async () => {
        try {
          const browser = await start(...args);
          sessions.set(browser, writers);
          return browser;
        } catch (error) {
          await closeRemaining(writers);
          throw error;
        }
      });
    },
    cleanup(browser: Browser) {
      const writers = sessions.get(browser);
      if (!writers) {
        return stop(browser);
      }
      return standalone.run(writers, async () => {
        try {
          await stop(browser);
        } finally {
          sessions.delete(browser);
          await closeRemaining(writers);
        }
      });
    },
  };
}

/**
 * Get or create a service's writer in the current standalone session or test runner.
 */
export function getLogWriter(serviceName: string): LogWriter {
  const writers = currentWriters();
  let instance = writers.get(serviceName);
  if (!instance) {
    instance = new LogWriter(serviceName);
    writers.set(serviceName, instance);
  }
  return instance;
}

/**
 * True when a LogWriter for `serviceName` exists and has been initialised
 * (i.e. `initialize()` has been called and a log file path is set).
 */
export function isLogWriterInitialized(serviceName: string): boolean {
  return !!currentWriters().get(serviceName)?.getLogFile();
}

/**
 * Close and release the current writer for a given service name.
 */
export async function closeLogWriter(serviceName: string): Promise<void> {
  const writers = currentWriters();
  const instance = writers.get(serviceName);
  if (instance) {
    writers.delete(serviceName);
    await instance.close();
    log.debug(`Log writer closed for ${serviceName}`);
  }
}
