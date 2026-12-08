import type { ElectronServiceAPI } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isMockFunction } from '../../src/commands/isMockFunction.js';
import { createMock } from '../../src/mock.js';

describe('isMockFunction Command', () => {
  beforeEach(async () => {
    globalThis.browser = {
      electron: {
        execute: vi.fn(),
      },
    } as unknown as WebdriverIO.Browser;
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('should return true for an Electron mock', async () => {
    const mockFn = await createMock('app', 'getName');
    expect(isMockFunction(mockFn)).toBe(true);
  });

  it('should return false for a function', () => {
    expect(
      isMockFunction(() => {
        // no-op
      }),
    ).toBe(false);
  });

  it('should return false for a vitest mock', () => {
    expect(isMockFunction(vi.fn())).toBe(false);
  });

  it('should only narrow non-string object/function values on ElectronServiceAPI.isMockFunction', () => {
    const apiCheck: ElectronServiceAPI['isMockFunction'] = ((val: unknown) =>
      typeof val === 'string' || isMockFunction(val)) as ElectronServiceAPI['isMockFunction'];

    const fn: () => void = () => undefined;
    if (apiCheck(fn)) {
      const clearRef: () => Promise<unknown> = fn.mockClear;
      expect(clearRef).toBeDefined();
    }

    const unknownValue: unknown = 'app.getName';
    if (apiCheck(unknownValue)) {
      // @ts-expect-error unknown may be a mocked target string and must not narrow to ElectronMockInstance
      const unsafe = unknownValue.mockClear;
      expect(unsafe).toBeUndefined();
    }

    expect(apiCheck('app.getName')).toBe(true);
  });
});
