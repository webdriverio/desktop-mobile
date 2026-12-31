import { type Debugger, type DebuggerList, type SelectTarget, TargetSelectionError } from '@wdio/native-cdp-bridge';
import { createLogger } from '@wdio/native-utils';

import { SERVICE_NAME } from './constants.js';

const log = createLogger(SERVICE_NAME, 'bridge');

/** The fields Metro adds to a target. Older React Native versions leave them out. */
type MetroTarget = Debugger & {
  appId?: string;
  deviceName?: string;
  reactNative?: { logicalDeviceId?: string };
};

export interface HermesTargetOptions {
  /** The names React Native may give the worker's device. */
  deviceNames?: string[];
  /** Other workers' devices use the same Metro, so never fall back to an app on another device. */
  sharedMetro?: boolean;
  /** Throw as soon as two devices have the same name, instead of on the last attempt. */
  failOnNameClash?: boolean;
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

/** React Native versions that leave out `appId` give the app's ID as the description. */
const appOf = (target: MetroTarget): string => target.appId ?? target.description;

/** React Native makes a different device ID for each app on a device, so only IDs from the same app can be compared. */
const onSeveralDevices = (targets: MetroTarget[]): boolean => {
  const deviceByApp = new Map<string, string>();
  return targets.some((target) => {
    const device = target.reactNative?.logicalDeviceId;
    if (!device) {
      return false;
    }
    const known = deviceByApp.get(appOf(target));
    deviceByApp.set(appOf(target), device);
    return known !== undefined && known !== device;
  });
};

/**
 * Build the function that picks the app to attach to from Metro's `/json/list`.
 *
 * Metro lists the apps on every device connected to it, and briefly keeps stale entries after a
 * reload. So this keeps the connectable React Native entries on the worker's device, and takes the
 * last, which is the newest. The worker's app can register late, so an app on another device is
 * only used on the last attempt.
 */
export const createHermesSelector =
  ({ deviceNames = [], sharedMetro = false, failOnNameClash = false }: HermesTargetOptions = {}): SelectTarget =>
  (targets: DebuggerList, isLastAttempt = false): Debugger | undefined => {
    const connectable: MetroTarget[] = targets.filter(isConnectable);
    const hinted = connectable.filter(looksLikeHermes);
    const pool = hinted.length > 0 ? hinted : connectable;
    const onDevice = pool.filter(({ deviceName }) => deviceName !== undefined && deviceNames.includes(deviceName));
    const listsDevices = pool.some(({ deviceName }) => deviceName !== undefined);

    if (sharedMetro && listsDevices && deviceNames.length === 0) {
      throw new TargetSelectionError(
        "Could not read the name of this worker's device from Appium, so can't tell which app on Metro is on it. " +
          'The debug log has the reason.',
      );
    }

    if (onDevice.length === 0 && deviceNames.length > 0 && listsDevices) {
      if (sharedMetro || !isLastAttempt) {
        return undefined;
      }
      log.warn(`Metro lists no app on ${deviceNames[0]}, so using the newest app, on ${pool.at(-1)?.deviceName}`);
    }

    const candidates = onDevice.length > 0 ? onDevice : pool;
    if (sharedMetro && onSeveralDevices(candidates)) {
      // One of them can be a closed connection that Metro still lists
      if (!isLastAttempt && !failOnNameClash) {
        return undefined;
      }
      throw new TargetSelectionError(
        "Metro lists apps on several devices, and their names don't show which one this worker uses. " +
          'Use simulators with different names, or emulators with different Android versions.',
      );
    }
    if (onDevice.length > 0 && onSeveralDevices(onDevice)) {
      log.warn(`Metro lists apps on several devices named ${onDevice[0].deviceName}, so using the newest app`);
    }
    return candidates.at(-1);
  };
