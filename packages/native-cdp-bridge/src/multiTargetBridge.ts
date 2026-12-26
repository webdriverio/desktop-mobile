import EventEmitter from 'node:events';
import { createLogger } from '@wdio/native-utils';

import type { ProtocolMapping } from 'devtools-protocol/types/protocol-mapping.js';

import { Connection } from './connection.js';
import {
  CDP_DISCONNECT_EVENT,
  DEFAULT_HOSTNAME,
  DEFAULT_MAX_RETRY_COUNT,
  DEFAULT_PORT,
  DEFAULT_RETRY_INTERVAL,
  ERROR_MESSAGE,
  REQUEST_TIMEOUT,
} from './constants.js';
import { DevTool, type DevToolOptions } from './devTool.js';
import { TargetRegistry } from './targetRegistry.js';
import type { ClassifyTarget, TargetRegistryEntry } from './types.js';

const log = createLogger('cdp-bridge', 'bridge');

type Methods = keyof ProtocolMapping.Commands;
type Events = keyof ProtocolMapping.Events;
type MethodParams<T extends Methods> = ProtocolMapping.Commands[T]['paramsType'];
type MethodReturn<T extends Methods> = ProtocolMapping.Commands[T]['returnType'];
type SendParams<T extends Methods> = MethodParams<T> extends [] ? [] : [MethodParams<T>[number]];

export type MultiTargetCdpBridgeOptions = DevToolOptions & {
  /** Interval in ms between target discovery retries once the debugger port is open. */
  waitInterval?: number;
  /** Number of target discovery retries once the debugger port is open. */
  connectionRetryCount?: number;
  /** WebSocket `Origin` header / extra headers passed to each per-target Connection. */
  origin?: string;
  headers?: Record<string, string>;
  /**
   * Decides which discovered targets are user-facing `content` windows. Injected by
   * the consuming service (renderer-specific — e.g. CEF keys off the `views://` scheme).
   */
  classifyTarget: ClassifyTarget;
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Multi-target CDP client. Discovers every content target from `/json`, labels
 * them via {@link TargetRegistry}, and routes commands to the active target —
 * backing a service's `switchWindow`/`listWindows`. Holds one {@link Connection}
 * per attached target.
 *
 * **Invariant: never issues `Page.navigate`.** Attaching/switching only enables
 * the Runtime domain on the live target; reloading would destroy app state.
 */
export class MultiTargetCdpBridge extends EventEmitter {
  #options: Required<Omit<MultiTargetCdpBridgeOptions, 'origin' | 'headers' | 'classifyTarget'>>;
  #origin: string | undefined;
  #headers: Record<string, string> | undefined;
  #devTool: DevTool;
  #registry: TargetRegistry;
  #connections = new Map<string, Connection>();
  #targets: TargetRegistryEntry[] = [];
  #activeLabel: string | undefined;
  #closed = false;
  // Per-target CDP method listener registry.
  // Outer key: webSocketDebuggerUrl. Inner key: event name. Value: listener set.
  // Keyed by URL so #ensureConnection can detect reconnects (same URL, previously
  // had listeners) vs first-time connects (URL absent => nothing to replay).
  // Entries for permanently-closed targets are removed in refresh() to prevent
  // unbounded accumulation; unexpected disconnects keep their entry so replay works.
  #cdpListeners = new Map<string, Map<string, Set<(...args: unknown[]) => void>>>();

  constructor(options: MultiTargetCdpBridgeOptions) {
    super();
    // Per-field `??` rather than Object.assign: a caller passing an explicit
    // `undefined` (e.g. an unset service option) must fall back to the default, not
    // overwrite it. Object.assign copies undefined values, which left `timeout`
    // undefined (so waitPort never actually waited => immediate-fail hammering) and
    // `connectionRetryCount` undefined (so `retries >= undefined` never capped =>
    // effectively unbounded retries).
    this.#options = {
      host: options.host ?? DEFAULT_HOSTNAME,
      port: options.port ?? DEFAULT_PORT,
      timeout: options.timeout ?? REQUEST_TIMEOUT,
      waitInterval: options.waitInterval ?? DEFAULT_RETRY_INTERVAL,
      connectionRetryCount: options.connectionRetryCount ?? DEFAULT_MAX_RETRY_COUNT,
    };
    this.#origin = options.origin;
    this.#headers = options.headers;
    this.#devTool = new DevTool(this.#options);
    this.#registry = new TargetRegistry(options.classifyTarget);
  }

  /** Discover content targets, then attach to the primary (`main`) target. */
  async connect(): Promise<void> {
    // A closed bridge must stay closed: a late connect() (e.g. a retry hook
    // overlapping teardown) would open sockets nobody will ever close again.
    if (this.#closed) {
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    await this.#discover();
    // A close() may have landed on discovery's final await; bail before committing
    // #activeLabel so a stale active target can't outlive close() (it would otherwise
    // surface NOT_CONNECTED instead of BRIDGE_CLOSED on the next send()).
    if (this.#closed) {
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    if (this.#targets.length === 0) {
      throw new Error(ERROR_MESSAGE.NO_PAGE_TARGETS);
    }
    this.#activeLabel = this.#targets[0].label;
    await this.#ensureConnection(this.#activeLabel);
  }

  /** Re-enumerate targets (e.g. after a new window opens) and prune dead connections. */
  async refresh(): Promise<TargetRegistryEntry[]> {
    // Entry guard mirrors connect(): a closed bridge must not re-enumerate or
    // re-open sockets. Downstream #ensureConnection is already guarded, so this is
    // defensive symmetry rather than a leak fix.
    if (this.#closed) {
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    const list = await this.#devTool.list();
    // close() may have landed during the await; don't return a populated list on a
    // torn-down bridge (caller would otherwise see NOT_CONNECTED, not BRIDGE_CLOSED) —
    // mirrors the post-await guard in #discover()/#ensureConnection().
    if (this.#closed) {
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    this.#targets = this.#registry.reconcile(list);
    const live = new Set(this.#targets.map((target) => target.label));
    // Await the closes so in-flight requests on pruned connections are rejected before
    // refresh() returns — makes teardown deterministic rather than fire-and-forget.
    const closePromises: Promise<void>[] = [];
    for (const [label, connection] of this.#connections) {
      if (!live.has(label)) {
        closePromises.push(connection.close());
        this.#connections.delete(label);
      }
    }
    await Promise.allSettled(closePromises);
    // Prune the listener registry for every target that's gone, keyed by URL against the
    // live target list -- NOT by #connections. A target that dropped *before* this refresh()
    // was already removed from #connections (its #cdpListeners entry is deliberately kept
    // across a disconnect so it replays on reconnect), so a connection-keyed sweep would leak
    // it once the window is gone for good. Reconciling against live URLs also covers targets
    // pruned while still connected, so it subsumes the per-connection cleanup.
    const liveUrls = new Set(this.#targets.map((target) => target.webSocketDebuggerUrl));
    for (const url of [...this.#cdpListeners.keys()]) {
      if (!liveUrls.has(url)) {
        this.#cdpListeners.delete(url);
      }
    }
    // If the active target was pruned (its window closed), auto-advance to the
    // first surviving target so subsequent send()/on() don't throw an opaque
    // NOT_CONNECTED — callers can still switchTarget() explicitly. The survivor
    // may never have been connected (discovered by an earlier refresh, never
    // switched to), so open its connection too; best-effort — a transient
    // connect failure surfaces on the next send(), not here.
    if (this.#activeLabel && !live.has(this.#activeLabel)) {
      this.#activeLabel = this.#targets[0]?.label;
      if (this.#activeLabel) {
        await this.#ensureConnection(this.#activeLabel).catch((error: Error) => {
          log.warn(`Failed to connect auto-advanced target '${this.#activeLabel}': ${error.message}`);
        });
      }
    }
    return [...this.#targets];
  }

  /** Whether the target with this DevTools ID is still open, asked of the runtime without changing the bridge. */
  async isTargetOpen(id: string): Promise<boolean> {
    return (await this.#devTool.list()).some((target) => target.id === id);
  }

  /** Live content targets (registration/label order). */
  listTargets(): TargetRegistryEntry[] {
    return [...this.#targets];
  }

  /** Live content target labels — backs a service's `listWindows()`. */
  listWindows(): string[] {
    return this.#targets.map((target) => target.label);
  }

  get activeLabel(): string | undefined {
    return this.#activeLabel;
  }

  /** CDP `/json/version` for the instance (browser/Chromium version, for driver matching). */
  version() {
    return this.#devTool.version();
  }

  /** Make `label` the active target — backs a service's `switchWindow()`. */
  async switchTarget(label: string): Promise<void> {
    if (!this.#targets.some((target) => target.label === label)) {
      throw new Error(`${ERROR_MESSAGE.TARGET_NOT_FOUND} ${label}`);
    }
    await this.#ensureConnection(label);
    this.#activeLabel = label;
  }

  /** Send a CDP command to the active target. */
  send<T extends Methods>(method: T, ...params: SendParams<T>): Promise<MethodReturn<T>> {
    return this.#active().send(method, ...params);
  }

  /** Send a CDP command to a specific target (e.g. log capture attaching everywhere). */
  async sendTo<T extends Methods>(label: string, method: T, ...params: SendParams<T>): Promise<MethodReturn<T>> {
    const connection = await this.#ensureConnection(label);
    return connection.send(method, ...params);
  }

  /** Subscribe to a CDP event on the active target. */
  on(event: typeof CDP_DISCONNECT_EVENT, listener: () => void): this;
  on<T extends Events>(event: T, listener: (param: ProtocolMapping.Events[T][number]) => void): this;
  on(event: string, listener: (...args: unknown[]) => void): this {
    if (event === CDP_DISCONNECT_EVENT) {
      return super.on(event, listener);
    }
    // Resolve the active connection FIRST: #active() throws NOT_CONNECTED when the active
    // target has no live connection (e.g. after a failed auto-advance, where #activeLabel is
    // set but #connections has no entry). Mutating the registry before that check would leave
    // a listener that silently replays on the next reconnect, behind a caller who saw the
    // throw and believed the subscription never happened.
    const connection = this.#active();
    // Store under the active target's URL so #ensureConnection replays only this target's
    // listeners on reconnect — not spill them onto other targets.
    const url = this.#activeUrl();
    let targetListeners = this.#cdpListeners.get(url);
    if (!targetListeners) {
      targetListeners = new Map();
      this.#cdpListeners.set(url, targetListeners);
    }
    let set = targetListeners.get(event);
    if (!set) {
      set = new Set();
      targetListeners.set(event, set);
    }
    set.add(listener);
    connection.on(event as Events, listener as (param: unknown) => void);
    return this;
  }

  /** Unsubscribe from a CDP event or the disconnect lifecycle event. */
  off(event: typeof CDP_DISCONNECT_EVENT, listener: () => void): this;
  off<T extends Events>(event: T, listener: (param: ProtocolMapping.Events[T][number]) => void): this;
  off(event: string, listener: (...args: unknown[]) => void): this {
    if (event === CDP_DISCONNECT_EVENT) {
      return super.off(event, listener);
    }
    // Removal is keyed by the URL the listener was registered under -- never #activeLabel.
    // on() stores the listener on whichever target was active at the time, so it may live
    // on a now-inactive (but still open) connection, and an unexpected disconnect clears
    // #activeLabel while deliberately keeping the #cdpListeners entry for replay. Gating on
    // #activeLabel therefore both let an off()'d listener resurrect on reconnect *and* left
    // it firing on its owning connection when off() ran while a different target was active.
    // So scan the registry and, for each matching URL, detach from that URL's own
    // connection (a no-op while that target is disconnected -- nothing live to detach).
    for (const [url, targetListeners] of this.#cdpListeners) {
      const set = targetListeners.get(event);
      if (!set?.delete(listener)) {
        continue;
      }
      if (set.size === 0) {
        targetListeners.delete(event);
      }
      if (targetListeners.size === 0) {
        this.#cdpListeners.delete(url);
      }
      const ownerLabel = this.#targets.find((target) => target.webSocketDebuggerUrl === url)?.label;
      if (ownerLabel) {
        this.#connections.get(ownerLabel)?.off(event, listener);
      }
    }
    return this;
  }

  async close(): Promise<void> {
    this.#closed = true;
    await Promise.all([...this.#connections.values()].map((connection) => connection.close()));
    this.#connections.clear();
    this.#activeLabel = undefined;
  }

  async #discover(): Promise<void> {
    let retries = 0;
    while (true) {
      if (this.#closed) {
        throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
      }
      try {
        const list = await this.#devTool.list();
        this.#targets = this.#registry.reconcile(list);
        if (this.#targets.length > 0 || retries >= this.#options.connectionRetryCount) {
          return;
        }
      } catch (error) {
        // A port that didn't open isn't retried: its wait used the whole `timeout`, or hit an error retrying won't fix.
        if (this.#closed || !this.#devTool.isPortOpened || retries >= this.#options.connectionRetryCount) {
          throw error;
        }
        log.warn(`Target discovery attempt ${retries + 1} failed: ${(error as Error).message}`);
      }
      retries++;
      await delay(this.#options.waitInterval);
    }
  }

  async #ensureConnection(label: string): Promise<Connection> {
    // Every lazy-connect path funnels through here — after close() a late
    // switchTarget()/sendTo() must not re-open a socket nobody will close.
    if (this.#closed) {
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    const existing = this.#connections.get(label);
    if (existing) {
      return existing;
    }
    const target = this.#targets.find((entry) => entry.label === label);
    if (!target) {
      throw new Error(`${ERROR_MESSAGE.TARGET_NOT_FOUND} ${label}`);
    }
    const connection = new Connection(target.webSocketDebuggerUrl, {
      timeout: this.#options.timeout,
      origin: this.#origin,
      headers: this.#headers,
    });
    await connection.connect();
    try {
      // Attach is observation-only — enable Runtime, never Page.navigate.
      await connection.send('Runtime.enable');
    } catch (error) {
      // Not yet tracked in #connections, so close() would never reach it — shut the
      // live socket here or it leaks past bridge.close().
      await connection.close().catch(() => {});
      throw error;
    }
    // A close() may have landed on either await above; the socket isn't tracked yet,
    // so close() skipped it. Don't store it into an already-cleared map — mirrors the
    // post-await guard in CdpBridge.connect().
    if (this.#closed) {
      await connection.close().catch(() => {});
      throw new Error(ERROR_MESSAGE.BRIDGE_CLOSED);
    }
    // A concurrent #ensureConnection(label) may have stored a socket while we awaited
    // connect()/Runtime.enable — both passed the early `existing` check seeing nothing.
    // Discard ours and use the winner so the loser isn't orphaned (mirrors the
    // post-await double-connect guard in CdpBridge.connect()).
    const winner = this.#connections.get(label);
    if (winner) {
      await connection.close().catch(() => {});
      return winner;
    }
    connection.on(CDP_DISCONNECT_EVENT, () => {
      // The WebSocket for this target dropped unexpectedly. Remove it from the map
      // so #ensureConnection re-opens it on the next access, clear #activeLabel if
      // it was the active target, then forward the event so consumers can react.
      // #cdpListeners entry is kept intentionally so listeners are replayed on reconnect.
      this.#connections.delete(label);
      if (this.#activeLabel === label) {
        this.#activeLabel = undefined;
      }
      this.emit(CDP_DISCONNECT_EVENT);
    });
    // Replay CDP method listeners registered via on() for this specific target URL.
    // Only fires on a reconnect (when #cdpListeners already has an entry for this URL).
    // First-time connects have no entry yet, so nothing is replayed — preventing
    // listeners registered on one target from spilling onto a freshly connected one.
    const savedListeners = this.#cdpListeners.get(target.webSocketDebuggerUrl);
    if (savedListeners) {
      for (const [event, listeners] of savedListeners) {
        for (const listener of listeners) {
          connection.on(event as Events, listener as (param: unknown) => void);
        }
      }
    }
    this.#connections.set(label, connection);
    return connection;
  }

  #active(): Connection {
    if (!this.#activeLabel) {
      throw new Error(ERROR_MESSAGE.NOT_CONNECTED);
    }
    const connection = this.#connections.get(this.#activeLabel);
    if (!connection) {
      throw new Error(ERROR_MESSAGE.NOT_CONNECTED);
    }
    return connection;
  }

  #activeUrl(): string {
    if (!this.#activeLabel) {
      throw new Error(ERROR_MESSAGE.NOT_CONNECTED);
    }
    const target = this.#targets.find((entry) => entry.label === this.#activeLabel);
    if (!target) {
      throw new Error(ERROR_MESSAGE.NOT_CONNECTED);
    }
    return target.webSocketDebuggerUrl;
  }
}
