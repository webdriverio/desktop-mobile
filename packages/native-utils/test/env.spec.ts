import { afterEach, describe, expect, it } from 'vitest';

import { getEnv, mergeEnv } from '../src/env.js';

const originalPlatform = process.platform;

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true });
}

describe('mergeEnv', () => {
  afterEach(() => {
    setPlatform(originalPlatform);
  });

  it('should set each layer over the ones before it', () => {
    expect(mergeEnv({ A: '1', B: '1' }, { B: '2', C: '2' }, undefined, { C: '3' })).toEqual({ A: '1', B: '2', C: '3' });
  });

  it("should replace a variable whatever its case on Windows, keeping the later layer's name", () => {
    setPlatform('win32');

    expect(mergeEnv({ PATH: 'C:\\Windows', Other: '1' }, { Path: 'C:\\tools' })).toEqual({
      Path: 'C:\\tools',
      Other: '1',
    });
  });
});

describe('getEnv', () => {
  afterEach(() => {
    setPlatform(originalPlatform);
  });

  it('should match the name exactly off Windows', () => {
    setPlatform('linux');

    expect(getEnv({ Path: '/usr/bin' }, 'PATH')).toBeUndefined();
    expect(getEnv({ PATH: '/usr/bin' }, 'PATH')).toBe('/usr/bin');
  });

  it('should match the name whatever its case on Windows', () => {
    setPlatform('win32');

    expect(getEnv({ Path: 'C:\\tools' }, 'PATH')).toBe('C:\\tools');
    expect(getEnv({ Other: '1' }, 'PATH')).toBeUndefined();
  });
});
