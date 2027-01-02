import { describe, expect, it, vi } from 'vitest';

import { restoreAllMocks } from '../src/commands/allMocks.js';
import { createFlutterMock } from '../src/mock.js';
import { FlutterMockStore } from '../src/mockStore.js';
import type { VmServiceClient } from '../src/vmService.js';

function makeClient() {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const client = {
    getMainIsolateId: vi.fn().mockResolvedValue('iso-1'),
    callServiceExtension: vi.fn().mockImplementation((method: string, params: Record<string, unknown>) => {
      calls.push([method, params]);
      if (method === 'ext.wdio.getCalls') {
        return Promise.resolve({
          calls: [['x']],
          results: [{ type: 'return', value: 'mocked' }],
          invocationCallOrder: [0],
        });
      }
      return Promise.resolve({ ok: true });
    }),
  } as unknown as VmServiceClient;
  return { client, calls };
}

describe('restoreAllMocks against a dead VM service', () => {
  it('should attempt every mock, report each failure and still empty the store', async () => {
    const { client } = makeClient();
    const store = new FlutterMockStore();
    for (const target of ['Svc.a', 'Svc.b', 'Svc.c']) {
      await createFlutterMock(target, () => Promise.resolve(client), store);
    }
    const send = client.callServiceExtension as ReturnType<typeof vi.fn>;
    send.mockClear().mockRejectedValue(new Error('WebSocket is not connected'));

    await expect(restoreAllMocks(store)).rejects.toMatchObject({
      errors: Array(3).fill(expect.objectContaining({ message: 'WebSocket is not connected' })),
    });

    expect(send).toHaveBeenCalledTimes(3);
    expect(store.getMocks()).toEqual([]);
  });
});

describe('createFlutterMock', () => {
  it('should push a tagged value via ext.wdio.setMock', async () => {
    const { client, calls } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    await mock.mockReturnValue('mocked');
    const setMock = calls.find(([method]) => method === 'ext.wdio.setMock');
    expect(setMock?.[1]).toMatchObject({ isolateId: 'iso-1', target: 'Svc.m' });
    expect(JSON.parse(setMock?.[1].value as string)).toEqual({ kind: 'return', value: 'mocked', once: false });
  });

  it('should mark a Once value', async () => {
    const { client, calls } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    await mock.mockResolvedValueOnce('r');
    const setMock = calls.find(([method]) => method === 'ext.wdio.setMock');
    expect(JSON.parse(setMock?.[1].value as string)).toEqual({ kind: 'resolve', value: 'r', once: true });
  });

  it('update() should read call data into the outer mock', async () => {
    const { client } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    await mock.update();
    expect(mock.mock.calls).toEqual([['x']]);
    expect(mock.mock.results).toEqual([{ type: 'return', value: 'mocked' }]);
  });

  it('should start without the calls the app made before the mock', async () => {
    const { client } = makeClient();
    let recorded = [['before']];
    (client.callServiceExtension as ReturnType<typeof vi.fn>).mockImplementation((method: string) => {
      if (method === 'ext.wdio.resetMock') {
        recorded = [];
      }
      return Promise.resolve({ calls: recorded, results: [], invocationCallOrder: [] });
    });
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    recorded.push(['after']);
    await mock.update();
    expect(mock.mock.calls).toEqual([['after']]);
  });

  it('should not register a mock the app failed to reset', async () => {
    const { client } = makeClient();
    (client.callServiceExtension as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('socket drop'));
    const store = new FlutterMockStore();
    await expect(createFlutterMock('Svc.m', () => Promise.resolve(client), store)).rejects.toThrow('socket drop');
    expect(store.getMock('Svc.m')).toBeUndefined();
  });

  it('update() does not resurrect call data when a clear races its fetch (TOCTOU)', async () => {
    const { client } = makeClient();
    let releaseGetCalls: () => void = () => undefined;
    (client.callServiceExtension as ReturnType<typeof vi.fn>).mockImplementation((method: string) => {
      if (method === 'ext.wdio.getCalls') {
        // Hold the fetch open so a clear can interleave before update() writes back.
        return new Promise((res) => {
          releaseGetCalls = () =>
            res({ calls: [['x']], results: [{ type: 'return', value: 1 }], invocationCallOrder: [0] });
        });
      }
      return Promise.resolve({ ok: true });
    });
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    const updating = mock.update(); // captures the epoch, then suspends on the held getCalls
    await mock.mockClear(); // clears + bumps the epoch mid-fetch
    releaseGetCalls(); // resolve getCalls with the now-stale snapshot
    await updating;
    expect(mock.mock.calls.length).toBe(0); // the clear wins; stale data not resurrected
  });

  it('should keep the outer in sync with the un-cleared inner when the inner mockClear fails (no resurrection)', async () => {
    const { client } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    await mock.update(); // outer now mirrors the inner's one call
    expect(mock.mock.calls.length).toBe(1);
    (client.callServiceExtension as ReturnType<typeof vi.fn>).mockImplementation((method: string) => {
      if (method === 'ext.wdio.clearMock') {
        return Promise.reject(new Error('socket drop'));
      }
      if (method === 'ext.wdio.getCalls') {
        return Promise.resolve({
          calls: [['x']],
          results: [{ type: 'return', value: 'mocked' }],
          invocationCallOrder: [0],
        });
      }
      return Promise.resolve({ ok: true });
    });
    await expect(mock.mockClear()).rejects.toThrow('socket drop');
    // Inner clear failed → the outer must NOT have been cleared (it still mirrors the inner)…
    expect(mock.mock.calls.length).toBe(1);
    // …and a later update() reads back consistently rather than resurrecting "cleared" data.
    await mock.update();
    expect(mock.mock.calls).toEqual([['x']]);
  });

  it('should register in the store', async () => {
    const { client } = makeClient();
    const store = new FlutterMockStore();
    await createFlutterMock('Svc.m', () => Promise.resolve(client), store);
    expect(store.getMock('Svc.m')).toBeDefined();
  });

  it.each(['mockImplementation', 'mockImplementationOnce', 'mockReturnThis', 'withImplementation'])(
    'should reject %s without running a callback',
    async (method) => {
      const { client } = makeClient();
      const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
      const callback = vi.fn();
      const unsupported = mock as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      await expect(unsupported[method](() => undefined, callback)).rejects.toThrow(/not supported/);
      expect(callback).not.toHaveBeenCalled();
    },
  );

  it('mockRestore should remove the mock from the store', async () => {
    const { client } = makeClient();
    const store = new FlutterMockStore();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), store);
    await mock.mockRestore();
    expect(store.getMock('Svc.m')).toBeUndefined();
  });

  it('mockRestore should delete the store entry even when the VM call fails (no ghost entry)', async () => {
    const { client } = makeClient();
    (client.callServiceExtension as ReturnType<typeof vi.fn>).mockImplementation((method: string) =>
      method === 'ext.wdio.restoreMock' ? Promise.reject(new Error('socket drop')) : Promise.resolve({ ok: true }),
    );
    const store = new FlutterMockStore();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), store);
    await expect(mock.mockRestore()).rejects.toThrow('socket drop');
    expect(store.getMock('Svc.m')).toBeUndefined();
  });

  it('mockClear should call ext.wdio.clearMock', async () => {
    const { client, calls } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    await mock.mockClear();
    expect(calls.some(([method]) => method === 'ext.wdio.clearMock')).toBe(true);
  });

  it('mockReset should call ext.wdio.resetMock', async () => {
    const { client, calls } = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(client), new FlutterMockStore());
    calls.length = 0;
    await mock.mockReset();
    expect(calls.some(([method]) => method === 'ext.wdio.resetMock')).toBe(true);
  });

  it('should re-wire an existing mock onto a new connection (reconnect)', async () => {
    const store = new FlutterMockStore();
    const first = makeClient();
    const mock = await createFlutterMock('Svc.m', () => Promise.resolve(first.client), store);
    await mock.mockReturnValue('a');
    // Reconnect: a fresh client, same store/target — the outer mock identity is preserved.
    const second = makeClient();
    const rewired = await createFlutterMock('Svc.m', () => Promise.resolve(second.client), store);
    expect(rewired).toBe(mock);
    await rewired.mockReturnValue('b');
    expect(second.calls.some(([method]) => method === 'ext.wdio.setMock')).toBe(true);
  });

  it('should reset the existing mock when re-mocking the same target', async () => {
    const store = new FlutterMockStore();
    const { client, calls } = makeClient();
    const first = await createFlutterMock('Svc.m', () => Promise.resolve(client), store);
    await first.mockReturnValue('a');
    await first.update();
    calls.length = 0;
    const second = await createFlutterMock('Svc.m', () => Promise.resolve(client), store);
    expect(second).toBe(first);
    expect(second.mock.calls).toHaveLength(0);
    expect(second.getMockName()).toBe('flutter.Svc.m');
    expect(calls.some(([method, params]) => method === 'ext.wdio.resetMock' && params.target === 'Svc.m')).toBe(true);
  });
});
