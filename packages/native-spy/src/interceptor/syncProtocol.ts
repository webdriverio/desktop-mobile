export interface MockCallData {
  calls: unknown[][];
  results: Array<{ type: 'return' | 'throw'; value: unknown }>;
  invocationCallOrder: number[];
  /** Number of unconsumed one-time mock responses currently queued on the inner spy, when reported. */
  pendingOnceCount?: number;
}

function reviveMarkers(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(reviveMarkers);
  }
  const obj = value as Record<string, unknown>;
  if (obj.__wdioUndefined === true) {
    return undefined;
  }
  if (obj.__wdioUnserializable === true) {
    return `[unserializable: ${typeof obj.message === 'string' ? obj.message : 'unknown reason'}]`;
  }
  if (obj.__wdioError === true) {
    const err = new Error(typeof obj.message === 'string' ? obj.message : '');
    if (typeof obj.name === 'string') {
      err.name = obj.name;
    }
    if (typeof obj.stack === 'string') {
      err.stack = obj.stack;
    }
    return err;
  }
  // fromEntries defines each key, so an own `__proto__` key stays data instead of setting the prototype
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, reviveMarkers(v)]));
}

/** Restore the markers that a call-data read writes for `undefined`, `Error` and values it couldn't copy. */
export function parseCallData(raw: unknown): MockCallData {
  if (!raw || typeof raw !== 'object') {
    return { calls: [], results: [], invocationCallOrder: [] };
  }
  const r = raw as Record<string, unknown>;
  const calls = Array.isArray(r.calls)
    ? (r.calls as unknown[][]).map((args) => (Array.isArray(args) ? args.map(reviveMarkers) : args) as unknown[])
    : [];
  const results = Array.isArray(r.results)
    ? (r.results as MockCallData['results']).map((res) => ({
        type: res.type,
        value: reviveMarkers(res.value),
      }))
    : [];
  const pendingOnceCount =
    typeof r.pendingOnceCount === 'number' && Number.isFinite(r.pendingOnceCount) && r.pendingOnceCount >= 0
      ? Math.floor(r.pendingOnceCount)
      : undefined;
  return {
    calls,
    results,
    invocationCallOrder: Array.isArray(r.invocationCallOrder) ? (r.invocationCallOrder as number[]) : [],
    ...(pendingOnceCount !== undefined && { pendingOnceCount }),
  };
}
