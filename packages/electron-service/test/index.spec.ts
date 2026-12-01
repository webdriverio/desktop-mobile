import { coldImport } from '@repo/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@wdio/native-utils', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

describe('Electron Service package exports', () => {
  const mod = coldImport(() => import('../src/index.js'));

  it('should export the worker service as the default export', () => {
    expect(typeof mod().default).toBe('function');
  });

  it('should export the launcher', () => {
    expect(typeof mod().launcher).toBe('function');
  });

  it('should export session helpers', () => {
    expect(typeof mod().createElectronCapabilities).toBe('function');
    expect(typeof mod().startWdioSession).toBe('function');
    expect(typeof mod().cleanupWdioSession).toBe('function');
  });

  it('should not export browser', () => {
    expect('browser' in mod()).toBe(false);
  });
});
