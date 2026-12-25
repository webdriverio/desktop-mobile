import { describe, expect, it } from 'vitest';

import { createFlutterCapabilities } from '../src/session.js';

describe('createFlutterCapabilities', () => {
  it('should build a capability with the service options', () => {
    const c = createFlutterCapabilities('Android', { vmServicePort: 8181 });
    expect(c.platformName).toBe('Android');
    expect(c['wdio:flutterServiceOptions']).toEqual({ vmServicePort: 8181 });
  });
});
