import { type Debugger, type DebuggerList, type SelectTarget, TargetSelectionError } from '@wdio/native-cdp-bridge';
import { createLogger } from '@wdio/native-utils';

import { SERVICE_NAME } from './constants.js';

const log = createLogger(SERVICE_NAME, 'bridge');

/** The fields Metro adds to a target. Older React Native versions leave them out. */
type MetroTarget = Debugger & {
  deviceName?: string;
  reactNative?: { logicalDeviceId?: string };
};

export interface HermesTargetOptions {
  /** The names React Native may give the worker's device. */
  deviceNames?: string[];
  /** Other workers' devices use the same Metro, so never fall back to an app on another device. */
  sharedMetro?: boolean;
}

/**
 * Title/description hint that a discovered target is the React Native / Hermes
 * page (rather than, say, a leftover devtools entry). Metro's inspector-proxy
 * labels RN targets with strings like "React Native Experimental …" / the app
 * name; the discriminator stays loose (but not so loose as a bare `experimental`,
 * which could match unrelated devtools pages) because it drifts across RN versions.
 */
const HERMES_HINT = /hermes|react native/i;

/** A discovered target is connectable only if it exposes a debugger socket. */
const isConnectable = (target: Debugger): boolean => Boolean(target.webSocketDebuggerUrl);

const looksLikeHermes = (target: Debugger): boolean =>
  HERMES_HINT.test(target.title) || HERMES_HINT.test(target.description);

const deviceCount = (targets: MetroTarget[]): number =>
  new Set(targets.map((target) => target.reactNative?.logicalDeviceId).filter(Boolean)).size;

/**
 * Build the function that picks the app to attach to from Metro's `/json/list`.
 *
 * Metro lists the apps on every device connected to it, and briefly keeps stale entries after a
 * reload. So this keeps the connectable React Native entries on the worker's device, and takes the
 * last, which is the newest.
 */
export const createHermesSelector =
  ({ deviceNames = [], sharedMetro = false }: HermesTargetOptions = {}): SelectTarget =>
  (targets: DebuggerList): Debugger | undefined => {
    const connectable: MetroTarget[] = targets.filter(isConnectable);
    const hinted = connectable.filter(looksLikeHermes);
    const pool = hinted.length > 0 ? hinted : connectable;
    const onDevice = pool.filter(({ deviceName }) => deviceName !== undefined && deviceNames.includes(deviceName));
    const listsDevices = pool.some(({ deviceName }) => deviceName !== undefined);

    if (onDevice.length === 0 && deviceNames.length > 0 && listsDevices) {
      if (sharedMetro) {
        return undefined;
      }
      log.warn(`Metro lists no app on ${deviceNames[0]}, so using the newest app, on ${pool.at(-1)?.deviceName}`);
    }

    const candidates = onDevice.length > 0 ? onDevice : pool;
    if ((onDevice.length > 0 || sharedMetro) && deviceCount(candidates) > 1) {
      throw new TargetSelectionError(
        "Metro lists apps on several devices, and their names don't show which one this worker uses. " +
          'Use simulators with different names, or emulators with different Android versions.',
      );
    }
    return candidates.at(-1);
  };
