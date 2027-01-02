import process from 'node:process';
import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';

const driverProvider = process.env.DRIVER_PROVIDER as 'official' | 'crabnebula' | 'embedded' | 'external' | undefined;

describe('element send-keys', () => {
  beforeEach(async () => {
    await browser.$('#text-input').waitForExist();
    await browser.execute('document.querySelector("#text-input").value = "";');
  });

  it('should set an input value with setValue', async () => {
    const input = browser.$('#text-input');
    await input.setValue('hello');
    expect(await input.getValue()).toBe('hello');
  });

  it('should append to an input value with addValue', async function () {
    // CrabNebula's macOS driver replaces the value instead.
    if (process.platform === 'darwin' && driverProvider === 'crabnebula') {
      this.skip();
    }

    const input = browser.$('#text-input');
    await input.setValue('foo');
    await input.addValue('bar');
    expect(await input.getValue()).toBe('foobar');
  });
});
