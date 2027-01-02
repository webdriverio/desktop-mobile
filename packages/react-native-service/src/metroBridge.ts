import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { type CdpBridge, TargetSelectionError } from '@wdio/native-cdp-bridge';
import { createLogger } from '@wdio/native-utils';

import { DEFAULT_METRO_HOST, DEFAULT_METRO_PORT, SERVICE_NAME } from './constants.js';
import { createHermesBridge, type HermesBridgeOptions } from './hermesBridge.js';

const log = createLogger(SERVICE_NAME, 'bridge');
const execFileAsync = promisify(execFile);

/** Forwards the device's Metro port to the host so the app↔Metro link (and thus the
 *  Hermes inspector target) exists. Injectable for tests / a custom adb path. */
export type AdbReverse = (port: number, udid?: string) => Promise<void>;

const defaultAdbReverse: AdbReverse = async (port, udid) => {
  // Without -s, adb fails when several devices are connected
  await execFileAsync('adb', [...(udid ? ['-s', udid] : []), 'reverse', `tcp:${port}`, `tcp:${port}`]);
};

export interface MetroBridgeOptions extends Omit<HermesBridgeOptions, 'deviceNames' | 'failOnNameClash'> {
  /** Reads the names React Native may give the worker's device. Called on each connect until it returns some. */
  getDeviceNames?: () => Promise<string[]>;
  /** Target platform; `android` triggers the best-effort `adb reverse` step. */
  platform?: 'android' | 'ios';
  /** The Android device to run `adb reverse` on. */
  udid?: string;
  /** Override the adb-reverse runner (tests / custom adb path). */
  adbReverse?: AdbReverse;
}

/**
 * Lifecycle wrapper around the single-target Hermes {@link CdpBridge}.
 *
 * Establishes the Android `adb reverse` link and connects lazily; {@link connect}
 * re-attaches after the Hermes inspector drops (e.g. when the app is backgrounded — the
 * spike showed backgrounding suspends the inspector and the target disappears) by closing
 * the dead bridge first. The `execute`/`mock` commands drive the underlying bridge via
 * {@link bridge}.
 */
export class MetroBridge {
  #bridge: CdpBridge | undefined;
  #connecting: Promise<void> | undefined;
  #deviceNames: string[] = [];
  #nameClash = false;
  readonly #options: MetroBridgeOptions;
  readonly #port: number;
  readonly #adbReverse: AdbReverse;

  constructor(options: MetroBridgeOptions = {}) {
    const port = options.port ?? DEFAULT_METRO_PORT;
    this.#options = { ...options, host: options.host ?? DEFAULT_METRO_HOST, port };
    this.#port = port;
    this.#adbReverse = options.adbReverse ?? defaultAdbReverse;
  }

  get connected(): boolean {
    // Liveness, not mere allocation: a dropped WebSocket (app backgrounded → Hermes inspector
    // suspends) leaves a non-null but dead bridge, so the next connect()/ensureHermes() must
    // re-attach. `isOpen` reports OPEN directly rather than inferring it from `state`.
    return this.#bridge?.isOpen ?? false;
  }

  /** The live Hermes bridge. Throws if {@link connect} hasn't run. */
  get bridge(): CdpBridge {
    if (!this.#bridge) {
      throw new Error('Metro bridge is not connected — call connect() first.');
    }
    return this.#bridge;
  }

  /**
   * Connect to the Hermes inspector — idempotent AND concurrency-safe. Android runs
   * `adb reverse` first. Concurrent first-use callers (e.g. `execute` and `mock` awaited
   * together) share one in-flight connect via {@link #connecting}, so we never open two
   * sockets and orphan one (the loser's WebSocket would leak and Metro may drop it).
   */
  async connect(): Promise<void> {
    if (this.connected) {
      return;
    }
    this.#connecting ??= this.#doConnect().finally(() => {
      this.#connecting = undefined;
    });
    return this.#connecting;
  }

  async #doConnect(): Promise<void> {
    // Close a dead (dropped-socket) bridge directly rather than through this.close() —
    // close() awaits #connecting to prevent the zombie-bridge race, and #connecting IS
    // this very #doConnect promise, so calling this.close() here would deadlock.
    if (this.#bridge) {
      await this.#bridge.close();
      this.#bridge = undefined;
    }
    if (this.#options.platform === 'android') {
      try {
        await this.#adbReverse(this.#port, this.#options.udid);
      } catch (error) {
        log.warn(
          `adb reverse tcp:${this.#port} failed (continuing — Metro may already be reachable): ${(error as Error).message}`,
        );
      }
    }
    if (this.#deviceNames.length === 0) {
      this.#deviceNames = (await this.#options.getDeviceNames?.()) ?? [];
    }
    const bridge = createHermesBridge({
      ...this.#options,
      deviceNames: this.#deviceNames,
      // A clash that outlasted the retries once is real, so report it before the test times out
      failOnNameClash: this.#nameClash,
    });
    try {
      await bridge.connect();
      this.#nameClash = false;
    } catch (error) {
      this.#nameClash = error instanceof TargetSelectionError && this.#deviceNames.length > 0;
      throw error;
    }
    this.#bridge = bridge;
  }

  async close(): Promise<void> {
    // Await any in-flight connect before tearing down: #doConnect sets #bridge AFTER
    // its internal bridge.connect() resolves. Without this wait, an external close()
    // (e.g. service.after() on test timeout) can return while #doConnect is still
    // suspended — #doConnect then assigns a live bridge that is never closed.
    if (this.#connecting) {
      try {
        await this.#connecting;
      } catch {
        // connect failure: #bridge was never assigned, fall through to the cleanup below
      }
    }
    await this.#bridge?.close();
    this.#bridge = undefined;
  }
}
