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

  it('should export default as ElectronWorkerService', () => {
    expect(mod().default).toBeDefined();
    expect(typeof mod().default).toBe('function');
  });

  it('should export launcher as named export', () => {
    expect(mod().launcher).toBeDefined();
    expect(typeof mod().launcher).toBe('function');
  });

  it('should export session helpers', () => {
    expect(typeof mod().createElectronCapabilities).toBe('function');
    expect(typeof mod().startWdioSession).toBe('function');
    expect(typeof mod().cleanupWdioSession).toBe('function');
  });

  it('should not re-export browser from @wdio/globals', () => {
    expect('browser' in mod()).toBe(false);
  });
});
