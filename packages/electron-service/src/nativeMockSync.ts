import type { Mock } from '@wdio/native-spy';
import { type MockCallData, parseCallData } from '@wdio/native-spy/interceptor';
import type { ExecuteOpts, Result } from '@wdio/native-types';
import { createLogger, errorMessage } from '@wdio/native-utils';
import { innerMockPath, type MockAccessor, type MockApplyData } from './mockFactory.js';

const log = createLogger('electron-service', 'mock');

type RawResult = MockCallData['results'][number];
type Settled = 'fulfilled' | 'rejected' | 'pending';
type CallRecord = {
  calls: unknown[][];
  results: RawResult[];
  invocationCallOrder?: number[];
  settled?: Array<Settled | undefined>;
  start?: number;
  unchanged?: boolean;
  reset?: boolean;
  __error?: string;
};

type InnerMock = {
  mock?: {
    calls?: unknown[][];
    results?: Array<{ type: 'return' | 'throw'; value: unknown }>;
    invocationCallOrder?: number[];
  };
};

export interface NativeMockReadTarget {
  id: string;
  accessor: MockAccessor;
  since?: number;
  existingCount?: number;
  lastCallOrder?: number;
}

// The settle function of each placeholder for a result still pending in the app, for a later read to call.
const pendingResults = new WeakMap<Promise<unknown>, (settled: unknown) => void>();

// Last inner-mock invocationCallOrder seen for an outer mock's metadata, to detect in-app resets.
const lastInnerCallOrder = new WeakMap<object, number>();

type MockWithMeta = { mock?: { calls?: unknown[][]; results?: Array<{ type: string; value: unknown }> } };

/** Returns the read cursor for an outer mock: starts at the first still-pending result, or after all synced calls. */
export function getNativeReadCursor(mock: unknown): {
  since?: number;
  existingCount?: number;
  lastCallOrder?: number;
} {
  const meta = (mock as MockWithMeta | undefined)?.mock;
  const calls = meta?.calls;
  if (!meta || !Array.isArray(calls)) {
    return {};
  }
  const existingCount = calls.length;
  const results = meta.results ?? [];
  let since = existingCount;
  for (let i = 0; i < Math.min(existingCount, results.length); i++) {
    if (pendingResults.has(results[i]?.value as Promise<unknown>)) {
      since = i;
      break;
    }
  }
  const lastCallOrder = existingCount > 0 ? lastInnerCallOrder.get(meta) : undefined;
  return {
    since,
    existingCount,
    ...(lastCallOrder !== undefined ? { lastCallOrder } : {}),
  };
}

// Rebuilds the promise the app returned, so a result reads as it would from a mock in the test process.
function restorePromise(result: RawResult, settled: Settled | undefined): RawResult {
  if (!settled) {
    return result;
  }
  if (settled === 'pending') {
    let settle: (value: unknown) => void = () => {};
    const promise = new Promise((resolve) => {
      settle = resolve;
    });
    // A later read may reject it with an error the app caught, which mustn't fail a test that never reads it.
    promise.catch(() => {});
    pendingResults.set(promise, settle);
    return { type: result.type, value: promise };
  }
  if (settled === 'fulfilled') {
    return { type: result.type, value: Promise.resolve(result.value) };
  }
  const rejected = Promise.reject(result.value);
  rejected.catch(() => {});
  return { type: result.type, value: rejected };
}

/**
 * Reads each inner mock's new calls and results from the app in one round trip, keyed by target id.
 * A mock whose calls couldn't be read gets an error instead.
 */
export async function readNativeMocks(
  browser: WebdriverIO.Browser,
  targets: NativeMockReadTarget[],
): Promise<Record<string, Result<MockApplyData, Error>>> {
  if (targets.length === 0) {
    return {};
  }
  const items = targets.map(({ id, accessor, since, existingCount, lastCallOrder }) => ({
    id,
    path: innerMockPath(accessor),
    ...(since !== undefined ? { since } : {}),
    ...(existingCount !== undefined ? { existingCount } : {}),
    ...(lastCallOrder !== undefined ? { lastCallOrder } : {}),
  }));

  const records = await browser.electron.execute<
    Promise<Record<string, CallRecord> | undefined>,
    [Array<{ id: string; path: string[]; since?: number; existingCount?: number; lastCallOrder?: number }>, ExecuteOpts]
  >(
    async (electron, items) => {
      // JSON has no undefined or Error, so mark them for parseCallData to restore.
      const replacer = () => {
        const seen = new WeakSet<object>();
        const ancestors: unknown[] = [];
        let repeats = 0;
        let objects = 0;
        return function (this: unknown, _k: string, v: unknown) {
          while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) {
            ancestors.pop();
          }
          if (typeof v === 'function') {
            return '[Function]';
          }
          if (v === undefined) {
            return { __wdioUndefined: true };
          }
          if (v === null || typeof v !== 'object') {
            return v;
          }
          if (ancestors.includes(v)) {
            return '[Circular]';
          }
          // Returning a deeply nested value over CDP can crash the app.
          if (ancestors.length >= 100) {
            return '[Too deep]';
          }
          // Catches repeats that aren't the same object, as when toJSON returns a new one each time.
          if (++objects > 1_000_000) {
            return '[Too many values]';
          }
          if (seen.has(v)) {
            repeats += 1 + Object.keys(v).length;
            if (repeats > 100_000) {
              return '[Repeated]';
            }
          }
          seen.add(v);
          const copied =
            v instanceof Error ? { __wdioError: true, name: v.name, message: v.message, stack: v.stack } : v;
          ancestors.push(copied);
          return copied;
        };
      };
      // Copies each value as native-spy's buildCallDataReadScript does; keep the two in step.
      const copy = (v: unknown) => {
        try {
          const json = JSON.stringify(v, replacer());
          return json === undefined ? undefined : JSON.parse(json);
        } catch (e) {
          return { __wdioUnserializable: true, message: e instanceof Error ? e.message : String(e) };
        }
      };
      const pending = {};
      const out: Record<string, CallRecord> = {};
      for (const item of items) {
        const id = item.id;
        const reqSince = item.since;
        const reqExisting = item.existingCount;
        const reqLastOrder = item.lastCallOrder;
        try {
          const target = item.path.reduce<unknown>(
            (parent, key) => (parent as Record<string, unknown> | undefined)?.[key],
            electron,
          ) as InnerMock | undefined;
          // The app may have replaced the spy, so keep the calls already synced.
          if (!target?.mock) {
            out[id] = { calls: [], results: [], unchanged: true };
            continue;
          }
          const allCalls = target.mock.calls ?? [];
          const allResults = target.mock.results ?? [];
          const allOrder = target.mock.invocationCallOrder ?? [];
          const total = allCalls.length;
          const hasOrder = allOrder.length === total;

          let start = 0;
          let reset = false;
          if (typeof reqSince === 'number' && typeof reqExisting === 'number') {
            if (total < reqExisting) {
              reset = true;
            } else if (total === reqExisting && reqSince === reqExisting) {
              if (
                total === 0 ||
                typeof reqLastOrder !== 'number' ||
                !hasOrder ||
                allOrder[total - 1] === reqLastOrder
              ) {
                out[id] = { calls: [], results: [], unchanged: true };
                continue;
              }
              reset = true;
            } else {
              const samePrefix =
                reqExisting === 0 ||
                typeof reqLastOrder !== 'number' ||
                !hasOrder ||
                allOrder[reqExisting - 1] === reqLastOrder;
              if (samePrefix) {
                start = reqSince;
              } else {
                reset = true;
              }
            }
          }

          const record: CallRecord = {
            calls: allCalls.slice(start).map((args) => args.map((arg) => copy(arg))),
            results: [],
            invocationCallOrder: hasOrder ? allOrder.slice(start) : [],
            settled: [],
            start,
            ...(reset ? { reset: true } : {}),
          };
          for (let i = start; i < allResults.length; i++) {
            const result = allResults[i];
            let value = result.value;
            let settled: Settled | undefined;
            if (typeof (value as PromiseLike<unknown> | undefined)?.then === 'function') {
              // A settled promise wins the race against `pending`, which tells the two apart without waiting.
              try {
                const awaited = await Promise.race([value, pending]);
                settled = awaited === pending ? 'pending' : 'fulfilled';
                value = awaited === pending ? undefined : awaited;
              } catch (e) {
                settled = 'rejected';
                value = e;
              }
            }
            record.results.push({ type: result.type, value: copy(value) });
            record.settled?.push(settled);
          }
          out[id] = record;
        } catch (e) {
          // Report the error, or empty calls would let assertions pass vacuously.
          out[id] = { calls: [], results: [], __error: e instanceof Error ? e.message : String(e) };
        }
      }
      return out;
    },
    items,
    { internal: true },
  );
  return Object.fromEntries(
    targets.map(({ id }) => {
      const record = records?.[id];
      if (!record || record.__error) {
        const reason = record?.__error ?? 'the app sent no call data for it';
        return [id, { ok: false, error: new Error(`Native read failed for mock "${id}": ${reason}`) }];
      }
      if (record.unchanged) {
        return [id, { ok: true, value: { calls: [], results: [], invocationCallOrder: [], unchanged: true } }];
      }
      const data = parseCallData(record);
      const results = data.results.map((result, i) => restorePromise(result, record.settled?.[i]));
      const slice: MockApplyData = {
        ...data,
        results,
        ...(typeof record.start === 'number' ? { start: record.start } : {}),
        ...(record.reset ? { reset: true } : {}),
      };
      return [id, { ok: true, value: slice }];
    }),
  );
}

function clearOuterState(outerMock: Mock): void {
  outerMock.mock.calls.length = 0;
  outerMock.mock.contexts.length = 0;
  outerMock.mock.results.length = 0;
  outerMock.mock.invocationCallOrder.length = 0;
  outerMock.mock.instances.length = 0;
  lastInnerCallOrder.delete(outerMock.mock);
}

/**
 * Replays the app's new calls through the outer mock so they join the call order shared with other mocks.
 * The implementation runs only in the app, so the replay uses a no-op and records the app's results.
 */
export function applyAppCalls(
  outerMock: Mock,
  outerWithImplementation: Mock['withImplementation'],
  data: MockApplyData,
): void {
  if (data.unchanged) {
    return;
  }
  const calls = data.calls ?? [];
  const results = data.results ?? [];
  const invocationCallOrder = data.invocationCallOrder ?? [];
  const start = data.start ?? 0;
  let existingCount = outerMock.mock.calls.length;

  if (start > 0 && start > existingCount) {
    // The outer mock was emptied after this read was built, so the slice no longer lines up with it.
    return;
  }

  if (data.reset || (start === 0 && calls.length < existingCount)) {
    clearOuterState(outerMock);
    existingCount = 0;
  }

  const outerResults = outerMock.mock.results as Array<{ type: string; value: unknown }>;
  const settleEnd = Math.min(existingCount, start + results.length);
  for (let i = start; i < settleEnd; i++) {
    const settle = pendingResults.get(outerResults[i]?.value as Promise<unknown>);
    const latest = results[i - start].value;
    if (settle && !pendingResults.has(latest as Promise<unknown>)) {
      // Resolving with a promise adopts its outcome, so this also rejects.
      settle(latest);
      pendingResults.delete(outerResults[i].value as Promise<unknown>);
    }
  }

  const total = start + calls.length;
  if (existingCount < total) {
    // Load-bearing for diagnosing mock-sync races
    log.debug(
      `[${outerMock.getMockName()}] applying ${total - existingCount} new calls (inner=${total}, outer=${existingCount})`,
    );
    outerWithImplementation(
      () => undefined,
      () => {
        for (let i = existingCount; i < total; i++) {
          const sliceIndex = i - start;
          (outerMock as unknown as (...args: unknown[]) => unknown)(...(calls[sliceIndex] as unknown[]));
          (outerMock.mock.results as Array<{ type: string; value: unknown }>)[i] = results[sliceIndex] ?? {
            type: 'return',
            value: undefined,
          };
        }
      },
    );
  }

  if (invocationCallOrder.length > 0 && total >= existingCount) {
    lastInnerCallOrder.set(outerMock.mock, invocationCallOrder[invocationCallOrder.length - 1]);
  }
}

/** Reads one mock's record from the app and applies its new calls. */
export async function updateNativeMock(
  browser: WebdriverIO.Browser,
  mockName: string,
  accessor: MockAccessor,
  applyCalls: (data: MockApplyData) => void,
  outerMock?: Mock,
): Promise<void> {
  let reads: Record<string, Result<MockApplyData, Error>>;
  try {
    reads = await readNativeMocks(browser, [{ id: mockName, accessor, ...getNativeReadCursor(outerMock) }]);
  } catch (error) {
    throw new Error(`Native read failed for mock "${mockName}": ${errorMessage(error)}`, { cause: error });
  }
  const read = reads[mockName];
  if (!read.ok) {
    throw read.error;
  }
  applyCalls(read.value);
}
