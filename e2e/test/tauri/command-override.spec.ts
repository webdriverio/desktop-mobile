import { browser, expect } from '@wdio/globals';
import '@wdio/native-types';

const counter = globalThis as unknown as { __userClickOverrideRuns?: number };

// The config's `before` hook registers the user's override.
describe('Tauri user command override composition', () => {
  it("should run the user's click override once per click", async () => {
    counter.__userClickOverrideRuns = 0;

    const increment = await browser.$('#increment-button');
    await increment.click();

    expect(counter.__userClickOverrideRuns).toBe(1);
  });
});
