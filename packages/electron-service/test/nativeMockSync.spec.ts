import { fn as spyFn } from '@wdio/native-spy';
import { describe, expect, it, vi } from 'vitest';
import type { MockAccessor, MockApplyData } from '../src/mockFactory.js';
import { applyAppCalls, getNativeReadCursor, readNativeMocks, updateNativeMock } from '../src/nativeMockSync.js';

function makeElectronBrowser(electron: Record<string, unknown>) {
  return {
    electron: {
      execute: vi.fn((fn: (el: Record<string, unknown>, ...args: unknown[]) => unknown, ...args: unknown[]) =>
        // Round-trip arguments through JSON to match CDP transport serialization.
        fn(electron, ...(JSON.parse(JSON.stringify(args)) as unknown[])),
      ),
    },
  } as unknown as WebdriverIO.Browser;
}

const accessor: MockAccessor = { kind: 'api', apiName: 'app', funcName: 'getName' };

describe('nativeMockSync', () => {
  it('should read only new calls on subsequent syncs and return unchanged when idle', async () => {
    const inner = spyFn((x: string) => `res:${x}`);
    const outer = spyFn();
    const browser = makeElectronBrowser({ app: { getName: inner } });

    inner('first');
    const first = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    expect(first.ok).toBe(true);
    if (!first.ok) {
      throw first.error;
    }
    expect(first.value.start).toBe(0);
    expect(first.value.calls).toStrictEqual([['first']]);
    applyAppCalls(outer, outer.withImplementation.bind(outer), first.value);

    const idle = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    expect(idle.ok && idle.value.unchanged).toBe(true);

    inner('second');
    const next = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    expect(next.ok).toBe(true);
    if (!next.ok) {
      throw next.error;
    }
    expect(next.value.start).toBe(1);
    expect(next.value.calls).toStrictEqual([['second']]);
    applyAppCalls(outer, outer.withImplementation.bind(outer), next.value);

    expect(outer.mock.calls).toStrictEqual([['first'], ['second']]);
    expect(outer.mock.results.map((r) => r.value)).toStrictEqual(['res:first', 'res:second']);
  });

  it('should re-read from the first still-pending promise and advance once it settles', async () => {
    let resolvePending!: (v: string) => void;
    const pendingPromise = new Promise<string>((resolve) => {
      resolvePending = resolve;
    });
    const inner = spyFn((kind: string) => (kind === 'slow' ? pendingPromise : `fast:${kind}`));
    const outer = spyFn();
    const browser = makeElectronBrowser({ app: { getName: inner } });

    inner('a');
    inner('slow');
    inner('b');

    const first = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    if (!first.ok) {
      throw first.error;
    }
    applyAppCalls(outer, outer.withImplementation.bind(outer), first.value);

    // Call 0 settled, call 1 is pending, call 2 settled -> cursor starts at 1, skipping call 0.
    expect(getNativeReadCursor(outer)).toMatchObject({ since: 1, existingCount: 3 });

    resolvePending('done');
    const second = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    if (!second.ok) {
      throw second.error;
    }
    expect(second.value.start).toBe(1);
    expect(second.value.calls).toStrictEqual([['slow'], ['b']]);
    applyAppCalls(outer, outer.withImplementation.bind(outer), second.value);

    await expect(outer.mock.results[1].value).resolves.toBe('done');
    expect(getNativeReadCursor(outer)).toMatchObject({ since: 3, existingCount: 3 });

    const idle = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    expect(idle.ok && idle.value.unchanged).toBe(true);
  });

  it('should fall back to a full read when the inner mock shrinks or resets to the same count', async () => {
    const inner = spyFn((x: string) => x);
    const outer = spyFn();
    const browser = makeElectronBrowser({ app: { getName: inner } });

    inner('old-1');
    inner('old-2');
    const first = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    if (!first.ok) {
      throw first.error;
    }
    applyAppCalls(outer, outer.withImplementation.bind(outer), first.value);

    // Inner mock cleared and called the same number of times (new invocationCallOrder).
    inner.mockClear();
    inner('new-1');
    inner('new-2');
    const sameCount = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    if (!sameCount.ok) {
      throw sameCount.error;
    }
    expect(sameCount.value.reset).toBe(true);
    expect(sameCount.value.start).toBe(0);
    applyAppCalls(outer, outer.withImplementation.bind(outer), sameCount.value);
    expect(outer.mock.calls).toStrictEqual([['new-1'], ['new-2']]);

    // Inner mock cleared and called fewer times (shrink).
    inner.mockClear();
    inner('shrunk');
    const shrunk = (await readNativeMocks(browser, [{ id: 'm', accessor, ...getNativeReadCursor(outer) }])).m;
    if (!shrunk.ok) {
      throw shrunk.error;
    }
    expect(shrunk.value.reset).toBe(true);
    applyAppCalls(outer, outer.withImplementation.bind(outer), shrunk.value);
    expect(outer.mock.calls).toStrictEqual([['shrunk']]);
  });

  it('should keep the synced calls when the app replaces the spy', async () => {
    const inner = spyFn((x: string) => x);
    const outer = spyFn();
    const app: Record<string, unknown> = { getName: inner };
    const browser = makeElectronBrowser({ app });
    const applyCalls = (data: MockApplyData) => applyAppCalls(outer, outer.withImplementation.bind(outer), data);

    inner('first');
    await updateNativeMock(browser, 'm', accessor, applyCalls, outer);
    app.getName = () => 'plain';
    await updateNativeMock(browser, 'm', accessor, applyCalls, outer);

    expect(outer.mock.calls).toStrictEqual([['first']]);
  });

  it('should ignore a stale incremental slice if the outer mock was cleared in flight', () => {
    const outer = spyFn();
    applyAppCalls(outer, outer.withImplementation.bind(outer), {
      start: 2,
      calls: [['late']],
      results: [{ type: 'return', value: 1 }],
      invocationCallOrder: [3],
    });
    expect(outer.mock.calls).toStrictEqual([]);
  });
});
