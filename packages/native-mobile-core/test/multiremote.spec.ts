import { describe, expect, it } from 'vitest';

import { rejectMultiremote } from '../src/multiremote.js';

describe('rejectMultiremote', () => {
  it('should make the API throw on the root and on every instance', () => {
    const instances: Record<string, { flutter?: unknown }> = { phoneA: {}, phoneB: {} };
    const root = { instances: Object.keys(instances), getInstance: (name: string) => instances[name] };

    rejectMultiremote(root as unknown as WebdriverIO.MultiRemoteBrowser, 'flutter');

    for (const target of [root as { flutter?: unknown }, instances.phoneA, instances.phoneB]) {
      expect(() => target.flutter).toThrow("browser.flutter doesn't support multiremote yet");
    }
  });
});
