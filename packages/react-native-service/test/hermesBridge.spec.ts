import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ opts: [] as Array<Record<string, unknown>> }));

vi.mock('@wdio/native-cdp-bridge', () => ({
  CdpBridge: class {
    constructor(options: Record<string, unknown>) {
      h.opts.push(options);
    }
  },
  TargetSelectionError: class extends Error {},
}));

import { createHermesBridge, metroOrigin } from '../src/hermesBridge.js';

beforeEach(() => {
  h.opts.length = 0;
});

describe('metroOrigin', () => {
  it('should build the http origin the Fusebox CSRF check requires', () => {
    expect(metroOrigin('localhost', 8081)).toBe('http://localhost:8081');
    expect(metroOrigin('10.0.2.2', 9000)).toBe('http://10.0.2.2:9000');
  });

  it('should bracket an IPv6 host so its colons are not read as the port', () => {
    expect(metroOrigin('::1', 8081)).toBe('http://[::1]:8081');
    expect(metroOrigin('fe80::1', 8081)).toBe('http://[fe80::1]:8081');
  });

  it('should not double-bracket an already-bracketed IPv6 host', () => {
    expect(metroOrigin('[::1]', 8081)).toBe('http://[::1]:8081');
  });
});

describe('createHermesBridge', () => {
  it('should default host/port to Metro and derive the matching origin', () => {
    createHermesBridge();
    expect(h.opts[0]).toMatchObject({ host: 'localhost', port: 8081, origin: 'http://localhost:8081' });
  });

  it("should select the app on the worker's device", () => {
    createHermesBridge({ deviceNames: ['A'] });
    const on = (deviceName: string) => ({ title: 'React Native', deviceName, webSocketDebuggerUrl: 'ws://x' });
    const select = h.opts[0].selectTarget as (targets: unknown[]) => unknown;
    expect(select([on('A'), on('B')])).toMatchObject({ deviceName: 'A' });
  });

  it('should honour a custom host/port and derive the matching origin', () => {
    createHermesBridge({ host: '10.0.2.2', port: 9000 });
    expect(h.opts[0]).toMatchObject({ host: '10.0.2.2', port: 9000, origin: 'http://10.0.2.2:9000' });
  });

  it('should not override an explicit origin', () => {
    createHermesBridge({ origin: 'http://custom:1234' });
    expect(h.opts[0].origin).toBe('http://custom:1234');
  });

  it('should pass other CdpBridge options through', () => {
    createHermesBridge({ connectionRetryCount: 7, waitInterval: 250 });
    expect(h.opts[0]).toMatchObject({ connectionRetryCount: 7, waitInterval: 250 });
  });
});
