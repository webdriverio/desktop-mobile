import { createLogger } from '@wdio/native-utils';

import { SERVICE_NAME } from './constants.js';

const log = createLogger(SERVICE_NAME, 'service');

interface DeviceInfo {
  name?: string;
  model?: string;
  platformVersion?: string;
  apiVersion?: string;
  /** Only on a real iOS device. */
  lockdownInfo?: { DeviceName?: string };
}

/** React Native leaves `+` and `&` unescaped in the URL that gives Metro an iOS device's name. */
const asMetroDecodes = (name: string): string => name.split('&')[0].replaceAll('+', ' ');

/** The udid of the device the session runs on, which only the session knows when the config names an AVD. */
export function deviceUdid(browser: WebdriverIO.Browser): string | undefined {
  const capabilities = (browser.capabilities ?? {}) as Record<string, unknown>;
  const udid = capabilities.deviceUDID ?? capabilities['appium:deviceUDID'] ?? capabilities['appium:udid'];
  return typeof udid === 'string' ? udid : undefined;
}

/** The names React Native may give the session's device when it connects to Metro, or none if they're unknown. */
export async function getDeviceNames(
  browser: WebdriverIO.Browser,
  platform: 'android' | 'ios' | undefined,
): Promise<string[]> {
  try {
    // With WebDriver BiDi on, browser.execute doesn't send Appium commands
    const info: DeviceInfo = await browser.executeScript('mobile: deviceInfo', []);
    if (platform === 'ios') {
      // An app with Apple's user-assigned-device-name entitlement gets the name that lockdown gives
      const names = [info.name, info.lockdownInfo?.DeviceName].filter((name) => name !== undefined);
      return [...new Set([...names, ...names.map(asMetroDecodes)])].filter(Boolean);
    }
    // Genymotion devices use the model alone
    return info.model ? [`${info.model} - ${info.platformVersion} - API ${info.apiVersion}`, info.model] : [];
  } catch (error) {
    log.debug(`Could not read the device's name: ${(error as Error).message}`);
    return [];
  }
}
