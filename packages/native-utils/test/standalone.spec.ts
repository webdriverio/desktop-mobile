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
  const source = (capabilityOptions: object | undefined, globalOptions?: object, log = makeLog()) => ({
    capabilities: capabilityOptions ? { 'wdio:testServiceOptions': capabilityOptions } : {},
    capabilityKey: 'wdio:testServiceOptions',
    globalOptions,
    apiName: 'tauri',
    log,
  });

  it("should merge the capability's service options over the global options", () => {
    const log = makeLog();

    const options = standaloneServiceOptions(
      source(
        { appBinaryPath: '/app', mode: 'native' },
        { mode: 'browser', devServerUrl: 'http://localhost:5173' },
        log,
      ),
    );

    expect(options).toEqual({ appBinaryPath: '/app', mode: 'native', devServerUrl: 'http://localhost:5173' });
    expect(log.warn).not.toHaveBeenCalled();
  });

  it('should keep a global option that the capability sets to undefined', () => {
    expect(standaloneServiceOptions(source({ mode: undefined }, { mode: 'browser' }))).toEqual({ mode: 'browser' });
  });

  it('should return an empty object when neither source sets an option', () => {
    expect(standaloneServiceOptions(source(undefined))).toEqual({});
  });

  it('should warn for each mock lifecycle option that is set, naming the command to call instead', () => {
    const log = makeLog();

    standaloneServiceOptions(source({ clearMocks: true, resetMocks: false }, { restoreMocks: true }, log));

    expect(log.warn.mock.calls).toEqual([
      ['clearMocks has no effect in a standalone session; call browser.tauri.clearAllMocks() instead'],
      ['restoreMocks has no effect in a standalone session; call browser.tauri.restoreAllMocks() instead'],
    ]);
  });
});
