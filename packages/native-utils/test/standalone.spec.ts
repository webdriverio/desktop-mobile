import type { Logger } from '@wdio/logger';
import { describe, expect, it, vi } from 'vitest';
import { standaloneRequestTimeout, standaloneServiceOptions } from '../src/standalone.js';

describe('standaloneRequestTimeout', () => {
  it('should return an empty object when options or connectionRetryTimeout is omitted', () => {
    expect(standaloneRequestTimeout()).toEqual({});
    expect(standaloneRequestTimeout({})).toEqual({});
    expect(standaloneRequestTimeout({ connectionRetryTimeout: undefined })).toEqual({});
  });

  it('should return connectionRetryTimeout when set', () => {
    expect(standaloneRequestTimeout({ connectionRetryTimeout: 60_000 })).toEqual({
      connectionRetryTimeout: 60_000,
    });
  });
});

describe('standaloneServiceOptions', () => {
  const makeLog = () => ({ warn: vi.fn() }) as unknown as Logger & { warn: ReturnType<typeof vi.fn> };

  it("should return the capability's service options", () => {
    const options = { appBinaryPath: '/app', devServerUrl: 'http://localhost:5173' };
    const log = makeLog();

    expect(
      standaloneServiceOptions({ 'wdio:testServiceOptions': options }, 'wdio:testServiceOptions', 'test', log),
    ).toBe(options);
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('should return an empty object when the capability has no service options', () => {
    expect(standaloneServiceOptions({}, 'wdio:testServiceOptions', 'test', makeLog())).toEqual({});
  });

  it('should warn for each mock lifecycle option that is set, naming the command to call instead', () => {
    const log = makeLog();

    standaloneServiceOptions(
      { 'wdio:testServiceOptions': { clearMocks: true, resetMocks: false, restoreMocks: true } },
      'wdio:testServiceOptions',
      'tauri',
      log,
    );

    expect(log.warn.mock.calls).toEqual([
      ['clearMocks has no effect in a standalone session; call browser.tauri.clearAllMocks() instead'],
      ['restoreMocks has no effect in a standalone session; call browser.tauri.restoreAllMocks() instead'],
    ]);
  });
});
