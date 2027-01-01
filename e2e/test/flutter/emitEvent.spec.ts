import { browser } from '@wdio/globals';

describe('browser.flutter.emitEvent', () => {
  it('should emit an event the app reflects into the UI', async () => {
    await browser.flutter.emitEvent('greeting', 'hi');
    // The fixture renders `${name}:${jsonEncode(payload)}` — a string payload is JSON-quoted.
    await browser.waitUntil(async () => (await browser.flutter.byValueKey('lastEvent').getText()) === 'greeting:"hi"', {
      timeout: 5000,
      timeoutMsg: 'event not shown within 5 s',
    });
  });
});
