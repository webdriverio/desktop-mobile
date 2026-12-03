import { isMultiremote } from '@wdio/native-utils';

/** The capabilities shapes WebdriverIO hands a launcher hook. */
export type LauncherCapabilities<C> = C | C[] | Record<string, { capabilities: C }>;

/** The object WebdriverIO reads an instance's connection params from. */
export interface ConnectionTarget {
  hostname?: string;
  port?: number;
}

/** One instance's capabilities, as flattened by {@link normaliseInstanceCaps}. */
export interface InstanceCaps<C> {
  /** The multiremote instance name; undefined outside multiremote. */
  name?: string;
  /** The instance's capabilities. */
  caps: C;
  /** Where to set `hostname` and `port` so WebdriverIO connects this instance to a server the launcher started. */
  connectionTarget: ConnectionTarget;
}

/**
 * Flatten the capabilities a launcher hook receives (an array, one capabilities object, or a
 * multiremote record) into one entry per instance, holding the caller's objects by reference.
 *
 * A single session's `connectionTarget` is its caps object, which WebdriverIO hoists `hostname` and
 * `port` out of. A multiremote instance's is its outer `{ capabilities }` entry, because WebdriverIO
 * reads multiremote connection params only from there and ignores them inside the caps.
 */
export function normaliseInstanceCaps<C extends object>(capabilities: LauncherCapabilities<C>): InstanceCaps<C>[] {
  if (Array.isArray(capabilities)) {
    return capabilities.map((caps) => ({ caps, connectionTarget: caps as ConnectionTarget }));
  }
  const entries = Object.entries(capabilities);
  if (entries.length > 0 && entries.every(([, entry]) => isCapabilitiesEntry(entry))) {
    return (entries as Array<[string, { capabilities: C }]>).map(([name, entry]) => ({
      name,
      caps: entry.capabilities,
      connectionTarget: entry as ConnectionTarget,
    }));
  }
  const caps = capabilities as C;
  return [{ caps, connectionTarget: caps as ConnectionTarget }];
}

function isCapabilitiesEntry(value: unknown): value is { capabilities: object } {
  return value !== null && typeof value === 'object' && 'capabilities' in value;
}

/** What {@link forEachInstance} passes its callback besides the instance. */
export interface InstanceContext {
  /** The multiremote instance name; undefined outside multiremote. */
  name?: string;
  /** The capabilities the instance's session was requested with. */
  caps: WebdriverIO.Capabilities | undefined;
}

/**
 * Run `callback` on each session in turn: every instance of a multiremote browser, or the browser
 * itself.
 *
 * Pass the worker `before` hook's `capabilities` for the callback to get each instance's caps. A
 * single session gets `capabilities` as is. A multiremote instance gets the caps its session was
 * requested with, with a W3C `alwaysMatch` unwrapped, or else its entry in `capabilities`.
 */
export async function forEachInstance(
  browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  callback: (instance: WebdriverIO.Browser, context: InstanceContext) => unknown,
  capabilities?: unknown,
): Promise<void> {
  if (!isMultiremote(browser)) {
    await callback(browser, { caps: capabilities as WebdriverIO.Capabilities | undefined });
    return;
  }
  for (const name of browser.instances) {
    const instance = requireInstance(browser, name);
    await callback(instance, { name, caps: requestedCapabilities(instance) ?? capabilitiesEntry(capabilities, name) });
  }
}

/** Get the multiremote instance named `name`, throwing if the browser has none by that name. */
export function requireInstance(browser: WebdriverIO.MultiRemoteBrowser, name: string): WebdriverIO.Browser {
  const instance = browser.getInstance(name);
  if (!instance) {
    throw new Error(`Multiremote browser has no instance named "${name}"`);
  }
  return instance;
}

function requestedCapabilities(instance: WebdriverIO.Browser): WebdriverIO.Capabilities | undefined {
  const requested = (instance as { requestedCapabilities?: unknown }).requestedCapabilities;
  if (requested === null || typeof requested !== 'object') {
    return undefined;
  }
  if ('alwaysMatch' in requested) {
    return (requested as { alwaysMatch?: WebdriverIO.Capabilities }).alwaysMatch;
  }
  return requested as WebdriverIO.Capabilities;
}

function capabilitiesEntry(capabilities: unknown, name: string): WebdriverIO.Capabilities | undefined {
  const entry = (capabilities as Record<string, unknown> | undefined)?.[name];
  return isCapabilitiesEntry(entry) ? (entry.capabilities as WebdriverIO.Capabilities) : undefined;
}

/**
 * An error message if two instances of one multiremote group share the capabilities object a
 * launcher writes to, or undefined if none do. A launcher that sets an instance's debugging port on
 * its capabilities would set every sharing instance's port to the last one, so they would all drive
 * one app.
 *
 * `target` returns the object the launcher writes to for an instance, or undefined for an instance
 * it leaves alone; by default, the instance's capabilities.
 */
export function sharedInstanceCapsError<C extends object>(
  capabilities: LauncherCapabilities<C> | Array<Record<string, { capabilities: C }>>,
  target: (caps: C) => object | undefined = (caps) => caps,
): string | undefined {
  // A parallel multiremote array holds one multiremote group per entry; each runs in its own worker.
  const groups = (Array.isArray(capabilities) ? capabilities : [capabilities]) as LauncherCapabilities<C>[];
  for (const group of groups) {
    const names = new Map<object, string>();
    for (const { name, caps } of normaliseInstanceCaps(group)) {
      if (name === undefined) {
        continue;
      }
      const written = target(caps);
      if (written === undefined) {
        continue;
      }
      const sharedWith = names.get(written);
      if (sharedWith !== undefined) {
        return (
          `Multiremote instances "${sharedWith}" and "${name}" share one capabilities object. ` +
          'Give each instance its own, for example `capabilities: { ...appCaps }`.'
        );
      }
      names.set(written, name);
    }
  }
  return undefined;
}
