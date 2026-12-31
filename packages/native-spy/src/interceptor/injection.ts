import type { BatchCallDataTarget } from './syncProtocol.js';

const unsafeJsCharMap: Record<string, string> = {
  '<': '\\u003C',
  '>': '\\u003E',
  '/': '\\u002F',
};

// JSON.stringify leaves U+2028, U+2029 and `</` raw, which can break out of a script
export function escapeUnsafeJsChars(str: string): string {
  return str
    .replace(/[<>/]/g, (ch) => unsafeJsCharMap[ch])
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function scriptStringLiteral(value: string): string {
  return escapeUnsafeJsChars(JSON.stringify(value));
}

export function mockLookupExpr(mockName: string): string {
  return `window.__wdio_mocks__?.[${scriptStringLiteral(mockName)}]`;
}

export function buildRegistrationCheckScript(mockName: string): string {
  return `() => typeof ${mockLookupExpr(mockName)} === 'function'`;
}

// JSON writes a repeated object out each time, so a graph of them can grow until the app runs out of memory.
const CALL_DATA_MAX_REPEATS = 100_000;
// Covers what the repeat limit can't see, such as a toJSON that returns a new object each time. Going over it
// throws, as JSON.stringify would keep calling toJSON after a marker.
const CALL_DATA_MAX_OBJECTS = 1_000_000;
// Returning a deeply nested value over CDP can crash the app.
const CALL_DATA_MAX_DEPTH = 100;
// JSON has no `undefined` and no `Error`, so mark both for `parseCallData` to restore.
const CALL_DATA_REPLACER = `function() {
    var seen = new WeakSet();
    var ancestors = [];
    var repeats = 0;
    var objects = 0;
    return function(_k, v) {
      // JSON.stringify calls this with the object that holds v as \`this\`
      while (ancestors.length > 0 && ancestors[ancestors.length - 1] !== this) { ancestors.pop(); }
      // Inside an object or array, leave a function to JSON
      if (typeof v === 'function') { return ancestors.length === 0 ? '[Function]' : v; }
      if (v === undefined) {
        var marker = { __wdioUndefined: true };
        ancestors.push(marker);
        return marker;
      }
      if (v === null || typeof v !== 'object') { return v; }
      if (ancestors.indexOf(v) !== -1) { return '[Circular]'; }
      if (++objects > ${CALL_DATA_MAX_OBJECTS}) { throw new Error('too many values to copy'); }
      if (ancestors.length >= ${CALL_DATA_MAX_DEPTH}) { return '[Too deep]'; }
      if (seen.has(v)) {
        repeats += 1 + Object.keys(v).length;
        if (repeats > ${CALL_DATA_MAX_REPEATS}) { return '[Repeated]'; }
      }
      seen.add(v);
      var copied = v instanceof Error
        ? { __wdioError: true, name: v.name, message: v.message, stack: v.stack }
        : v;
      ancestors.push(copied);
      return copied;
    };
  }`;

const CALL_DATA_COPY_HELPERS = `const replacer = ${CALL_DATA_REPLACER};
  const copy = (v) => {
    try {
      const json = JSON.stringify(v, replacer());
      // JSON can't encode a symbol, so it reads as null in an argument list and as undefined in a result
      return json === undefined ? undefined : JSON.parse(json);
    } catch (e) {
      return { __wdioUnserializable: true, message: e instanceof Error ? e.message : String(e) };
    }
  };
  const copyCalls = (list) => list.map((args) => args.map((arg) => copy(arg)));
  const copyResults = (list) => list.map((r) => {
    const value = copy(r.value);
    // Leave the key out, as a driver that follows the WebDriver spec would send an undefined value as null
    return value === undefined ? { type: r.type } : { type: r.type, value };
  });`;

// The end of a page-side read: returns a copy of `m`, the inner mock's `.mock`.
export const CALL_DATA_SNAPSHOT = `${CALL_DATA_COPY_HELPERS}
  return {
    calls: copyCalls(m.calls || []),
    results: copyResults(m.results || []),
    invocationCallOrder: JSON.parse(JSON.stringify(m.invocationCallOrder || [])),
  };`;

/**
 * The page-side read of a mock's calls and results. Each value is copied on its own, so one that can't be,
 * such as a BigInt, becomes a marker without losing the rest.
 */
export function buildCallDataReadScript(paramName: string, mockName: string): string {
  return `(${paramName}) => {
  const mockObj = ${mockLookupExpr(mockName)};
  if (!mockObj?.mock) { return { calls: [], results: [], invocationCallOrder: [] }; }
  const m = mockObj.mock;
  ${CALL_DATA_SNAPSHOT}
}`;
}

// A target gives the outer mock's call count and last call order. While the inner mock still matches them, only
// newer calls come back; otherwise the whole history does, marked `reset` when its count alone hides the reset.
export function buildBatchCallDataReadScript(
  paramName: string,
  mocks: readonly (string | BatchCallDataTarget)[],
): string {
  if (mocks.length === 0) {
    return `(${paramName}) => ({})`;
  }
  const normalized = mocks.map((entry) =>
    typeof entry === 'string'
      ? { n: entry }
      : {
          n: entry.name,
          ...(entry.since !== undefined ? { s: entry.since } : {}),
          ...(entry.lastCallOrder !== undefined ? { o: entry.lastCallOrder } : {}),
        },
  );
  return `(${paramName}) => {
  const targets = ${escapeUnsafeJsChars(JSON.stringify(normalized))};
  const mocks = window.__wdio_mocks__;
  ${CALL_DATA_COPY_HELPERS}
  const out = {};
  const setEntry = (name, value) => {
    Object.defineProperty(out, name, { value, enumerable: true, configurable: true, writable: true });
  };
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const name = t.n;
    try {
      const mockObj = mocks?.[name];
      if (!mockObj?.mock) {
        setEntry(name, t.s === 0 ? { unchanged: true } : { calls: [], results: [], invocationCallOrder: [] });
        continue;
      }
      const m = mockObj.mock;
      const calls = m.calls || [];
      const results = m.results || [];
      const order = m.invocationCallOrder || [];
      const total = calls.length;
      const hasOrder = order.length === total;
      if (t.s !== undefined) {
        if (total === t.s) {
          if (total === 0 || t.o === undefined || !hasOrder || order[total - 1] === t.o) {
            setEntry(name, { unchanged: true });
            continue;
          }
        } else if (total > t.s) {
          const samePrefix = t.s === 0 || t.o === undefined || !hasOrder || order[t.s - 1] === t.o;
          if (samePrefix) {
            setEntry(name, {
              start: t.s,
              calls: copyCalls(calls.slice(t.s)),
              results: copyResults(results.slice(t.s)),
              invocationCallOrder: JSON.parse(JSON.stringify(order.slice(t.s))),
            });
            continue;
          }
        }
      }
      const reset = t.s !== undefined && t.s > 0 && total >= t.s;
      const slice = {
        start: 0,
        calls: copyCalls(calls),
        results: copyResults(results),
        invocationCallOrder: JSON.parse(JSON.stringify(order)),
      };
      if (reset) {
        slice.reset = true;
      }
      setEntry(name, slice);
    } catch (e) {
      setEntry(name, {
        calls: [],
        results: [],
        invocationCallOrder: [],
        __error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return out;
}`;
}
export function errorReconstructExpr(varName: string): string {
  return `(${varName} && typeof ${varName} === 'object' && ${varName}.__wdioError === true ? new Error(${varName}.message) : ${varName})`;
}

/**
 * Self-contained browser-side mock factory setup script (no imports).
 * Emitted verbatim inside an IIFE by each framework adapter's
 * buildBrowserIpcInjectionScript(). Sets up window.__wdio_call_id__,
 * defines createMockFn, and assigns window.__wdio_spy__ + window.__wdio_mocks__.
 * Callers append the framework-specific IPC patch after this block.
 */
export const WDIO_MOCK_SETUP_SCRIPT = `  window.__wdio_call_id__ = window.__wdio_call_id__ || 0;
  var NOT_SET = {};
  function createMockFn() {
    var _name = 'spy';
    var _defaultImpl;
    var _implQueue = [];
    var _defaultReturnValue = NOT_SET;
    var _defaultResolvedValue = NOT_SET;
    var _defaultRejectedValue = NOT_SET;
    var _returnThis = false;
    var _calls = [];
    var _results = [];
    var _invocationCallOrder = [];
    function mockFn() {
      var args = Array.prototype.slice.call(arguments);
      _calls.push(args);
      _invocationCallOrder.push(window.__wdio_call_id__++);
      var impl = _implQueue.length > 0 ? _implQueue.shift() : _defaultImpl;
      if (impl !== null && impl !== undefined && typeof impl === 'object' && impl.__wdioType) {
        if (impl.__wdioType === 'resolve') {
          _results.push({ type: 'return', value: impl.__wdioVal });
          return Promise.resolve(impl.__wdioVal);
        }
        _results.push({ type: 'throw', value: impl.__wdioVal });
        return Promise.reject(impl.__wdioVal);
      }
      if (impl !== undefined) {
        try {
          var val = impl.apply(this, args);
          _results.push({ type: 'return', value: val });
          return val;
        } catch (e) {
          _results.push({ type: 'throw', value: e });
          throw e;
        }
      } else if (_defaultRejectedValue !== NOT_SET) {
        var rv = _defaultRejectedValue;
        _results.push({ type: 'throw', value: rv });
        return Promise.reject(rv);
      } else if (_defaultResolvedValue !== NOT_SET) {
        _results.push({ type: 'return', value: _defaultResolvedValue });
        return Promise.resolve(_defaultResolvedValue);
      } else if (_returnThis) {
        _results.push({ type: 'return', value: this });
        return this;
      } else if (_defaultReturnValue !== NOT_SET) {
        _results.push({ type: 'return', value: _defaultReturnValue });
        return _defaultReturnValue;
      } else {
        _results.push({ type: 'return', value: undefined });
        return undefined;
      }
    }
    mockFn._isMockFunction = true;
    var _mockSnapshot = { calls: _calls, results: _results, invocationCallOrder: _invocationCallOrder };
    Object.defineProperty(mockFn, 'mock', {
      get: function() { return _mockSnapshot; },
      enumerable: true, configurable: true
    });
    mockFn.mockName = function(n) { _name = n; return mockFn; };
    mockFn.getMockName = function() { return _name; };
    mockFn.getMockImplementation = function() { return _defaultImpl; };
    mockFn.mockImplementation = function(fn) { _defaultImpl = fn; _returnThis = false; return mockFn; };
    mockFn.mockImplementationOnce = function(fn) { _implQueue.push(fn); return mockFn; };
    mockFn.mockReturnValue = function(val) {
      _defaultImpl = undefined; _defaultReturnValue = val; _defaultResolvedValue = NOT_SET;
      _defaultRejectedValue = NOT_SET; _returnThis = false; return mockFn;
    };
    mockFn.mockReturnValueOnce = function(val) { _implQueue.push(function() { return val; }); return mockFn; };
    mockFn.mockResolvedValue = function(val) {
      _defaultImpl = undefined; _defaultResolvedValue = val; _defaultReturnValue = NOT_SET;
      _defaultRejectedValue = NOT_SET; _returnThis = false; return mockFn;
    };
    mockFn.mockResolvedValueOnce = function(val) {
      _implQueue.push({ __wdioType: 'resolve', __wdioVal: val }); return mockFn;
    };
    mockFn.mockRejectedValue = function(val) {
      _defaultImpl = undefined; _defaultRejectedValue = val; _defaultReturnValue = NOT_SET;
      _defaultResolvedValue = NOT_SET; _returnThis = false; return mockFn;
    };
    mockFn.mockRejectedValueOnce = function(val) {
      _implQueue.push({ __wdioType: 'reject', __wdioVal: val }); return mockFn;
    };
    mockFn.mockClear = function() {
      _calls.length = 0; _results.length = 0; _invocationCallOrder.length = 0;
      return mockFn;
    };
    mockFn.mockReset = function() {
      mockFn.mockClear();
      _implQueue = [];
      _defaultImpl = undefined; _defaultReturnValue = NOT_SET;
      _defaultResolvedValue = NOT_SET; _defaultRejectedValue = NOT_SET; _returnThis = false;
      return mockFn;
    };
    mockFn.mockReturnThis = function() {
      _returnThis = true; _defaultReturnValue = NOT_SET; _defaultResolvedValue = NOT_SET;
      _defaultRejectedValue = NOT_SET; return mockFn;
    };
    mockFn.withImplementation = function(fn, callback) {
      var prevImpl = _defaultImpl, prevQueue = _implQueue.slice(), prevReturnThis = _returnThis;
      _defaultImpl = fn; _implQueue = []; _returnThis = false;
      var result = callback();
      if (result && typeof result.then === 'function') {
        return result.then(function(r) {
          _defaultImpl = prevImpl; _implQueue = prevQueue; _returnThis = prevReturnThis; return r;
        }, function(e) {
          _defaultImpl = prevImpl; _implQueue = prevQueue; _returnThis = prevReturnThis; throw e;
        });
      }
      _defaultImpl = prevImpl; _implQueue = prevQueue; _returnThis = prevReturnThis;
      return result;
    };
    return mockFn;
  }
  if (!window.__wdio_spy__) { window.__wdio_spy__ = { fn: createMockFn }; }
  if (!window.__wdio_mocks__) { window.__wdio_mocks__ = {}; }`;
