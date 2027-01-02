import { describe, expect, it } from 'vitest';

import { deviceUdid, getDeviceNames } from '../src/device.js';

const browser = (deviceInfo: () => unknown, capabilities: Record<string, unknown> = {}) =>
  ({ capabilities, executeScript: async () => deviceInfo() }) as unknown as WebdriverIO.Browser;

describe('getDeviceNames', () => {
  it("should use the simulator's name on iOS", async () => {
    expect(
      await getDeviceNames(
        browser(() => ({ name: 'iPhone 17', model: 'iPhone' })),
        'ios',
      ),
    ).toEqual(['iPhone 17']);
  });

  it("should also use a real iPhone's own name, which only some apps can read", async () => {
    const info = { name: 'iPhone', lockdownInfo: { DeviceName: 'QA phone' } };
    expect(
      await getDeviceNames(
        browser(() => info),
        'ios',
      ),
    ).toEqual(['iPhone', 'QA phone']);
  });

  it('should also use the name as Metro decodes it on iOS', async () => {
    expect(
      await getDeviceNames(
        browser(() => ({ name: 'iPhone 17 + iOS 26 & more' })),
        'ios',
      ),
    ).toEqual(['iPhone 17 + iOS 26 & more', 'iPhone 17   iOS 26 ']);
  });

  it('should build the name React Native gives an Android device', async () => {
    const info = { model: 'sdk_gphone64_x86_64', platformVersion: '15', apiVersion: '35' };
    expect(
      await getDeviceNames(
        browser(() => info),
        'android',
      ),
    ).toEqual(['sdk_gphone64_x86_64 - 15 - API 35', 'sdk_gphone64_x86_64']);
  });

  it('should return no names when the driver cannot give them', async () => {
    const failing = browser(() => {
      throw new Error('unknown command');
    });
    expect(await getDeviceNames(failing, 'ios')).toEqual([]);
  });
});

describe('deviceUdid', () => {
  it("should prefer the session's device to the requested one", () => {
    const capabilities = { deviceUDID: 'emulator-5556', 'appium:udid': 'emulator-5554' };
    expect(deviceUdid(browser(() => undefined, capabilities))).toBe('emulator-5556');
  });
});
