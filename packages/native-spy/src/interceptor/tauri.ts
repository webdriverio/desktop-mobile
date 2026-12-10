import type { FrameworkAdapter, InnerMockMethod, InnerMockSetterMethod } from './framework.js';
import {
  CALL_DATA_REPLACER,
  errorReconstructExpr,
  mockLookupExpr,
  scriptStringLiteral,
  WDIO_MOCK_SETUP_SCRIPT,
} from './injection.js';
import type { IpcContext } from './ipcContext.js';
import { buildContextSeedScript } from './ipcContext.js';
import type { SerializedHandler } from './serialize.js';
import { safeJson } from './serialize.js';

export class TauriAdapter implements FrameworkAdapter {
  readonly framework = 'tauri' as const;

  buildRegistrationScript(mockName: string): string {
    return `(_tauri) => {
  const spy = window.__wdio_spy__;
  if (!spy?.fn) { throw new Error('@wdio/native-spy not available. Make sure @wdio/tauri-plugin is imported and initialized in your app.'); }
  const mockFn = spy.fn();
  mockFn.mockName(${scriptStringLiteral(`tauri.${mockName}`)});
  if (!window.__wdio_mocks__) { window.__wdio_mocks__ = {}; }
  window.__wdio_mocks__[${scriptStringLiteral(mockName)}] = mockFn;
  mockFn.mockClear();
  return window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label;
}`;
  }

  buildCallDataReadScript(mockName: string): string {
    const lookup = mockLookupExpr(mockName);
    return `(_tauri) => {
  const mockObj = ${lookup};
  if (!mockObj?.mock) { return { calls: [], results: [], invocationCallOrder: [] }; }
  const m = mockObj.mock;
  const replacer = ${CALL_DATA_REPLACER};
  return {
    calls: JSON.parse(JSON.stringify(m.calls || [], replacer)),
    results: JSON.parse(JSON.stringify(m.results || [], replacer)),
    invocationCallOrder: JSON.parse(JSON.stringify(m.invocationCallOrder || [])),
    pendingOnceCount: typeof mockObj.__wdioPendingOnceCount === 'number' ? mockObj.__wdioPendingOnceCount : undefined,
  };
}`;
  }

  buildSetImplementationScript(mockName: string, s: SerializedHandler, once = false): string {
    const lookup = mockLookupExpr(mockName);
    const method = once ? 'mockImplementationOnce' : 'mockImplementation';
    return `(_tauri) => {
  const mockObj = ${lookup};
  if (mockObj) { mockObj.${method}?.((${s.source})); }
}`;
  }

  buildInnerInvocationScript(mockName: string, method: InnerMockMethod): string {
    const lookup = mockLookupExpr(mockName);
    return `(_tauri) => {
  const mockObj = ${lookup};
  mockObj?.${method}?.();
}`;
  }

  buildInnerSetterScript(mockName: string, method: InnerMockSetterMethod, value: unknown): string {
    const lookup = mockLookupExpr(mockName);
    const serialized = safeJson(value);
    const reconstruct = errorReconstructExpr('_v');
    return `(_tauri) => {
  const _v = ${serialized};
  const mockObj = ${lookup};
  mockObj?.${method}?.(${reconstruct});
}`;
  }

  buildUnregistrationScript(mockName: string): string {
    return `(_tauri) => {
  if (window.__wdio_mocks__?.[${scriptStringLiteral(mockName)}]) {
    delete window.__wdio_mocks__[${scriptStringLiteral(mockName)}];
  }
}`;
  }

  buildContextSeedScript(context: IpcContext): string {
    return buildContextSeedScript(context);
  }

  buildBrowserIpcInjectionScript(): string {
    return `(function() {
${WDIO_MOCK_SETUP_SCRIPT}
  if (!window.__TAURI_INTERNALS__) { window.__TAURI_INTERNALS__ = {}; }
  if (!window.__TAURI_INTERNALS__.callbacks) {
    var __wdio_callbacks__ = new Map();
    var __wdio_uid__ = 0;
    window.__TAURI_INTERNALS__.callbacks = __wdio_callbacks__;
    window.__TAURI_INTERNALS__.transformCallback = function(cb, once) {
      var id = ++__wdio_uid__;
      __wdio_callbacks__.set(id, function(data) {
        if (once) { __wdio_callbacks__.delete(id); }
        return cb && cb(data);
      });
      return id;
    };
    window.__TAURI_INTERNALS__.runCallback = function(id, data) {
      var cb = __wdio_callbacks__.get(id);
      if (cb) { cb(data); }
    };
    window.__TAURI_INTERNALS__.unregisterCallback = function(id) {
      __wdio_callbacks__.delete(id);
    };
  }
  if (!window.__wdio_tauri_listeners__) { window.__wdio_tauri_listeners__ = {}; }
  if (typeof window.__wdio_event_id_seq__ !== 'number') { window.__wdio_event_id_seq__ = 0; }
  if (!window.__TAURI_EVENT_PLUGIN_INTERNALS__) {
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: function(event, eventId) {
        var bucket = window.__wdio_tauri_listeners__[event];
        if (bucket) { delete bucket[eventId]; }
      }
    };
  }
  function __wdio_normalize_target__(t) {
    if (t === undefined || t === null) { return { kind: 'Any' }; }
    if (typeof t === 'string') { return { kind: 'AnyLabel', label: t }; }
    return t;
  }
  function __wdio_target_matches__(subscriberTarget, emitTarget) {
    var s = __wdio_normalize_target__(subscriberTarget);
    var e = __wdio_normalize_target__(emitTarget);
    if (s.kind === 'Any' || e.kind === 'Any') { return true; }
    if (s.kind === 'App' || e.kind === 'App') { return s.kind === e.kind; }
    // As Tauri's emit_to: AnyLabel on either side matches any kind with that label; otherwise the kinds must match
    return s.label === e.label && (s.kind === e.kind || s.kind === 'AnyLabel' || e.kind === 'AnyLabel');
  }
  window.__wdio_emit_tauri_event__ = function(eventName, payload, target) {
    var bucket = window.__wdio_tauri_listeners__[eventName];
    if (!bucket) { return; }
    var ids = Object.keys(bucket);
    for (var i = 0; i < ids.length; i++) {
      var entry = bucket[ids[i]];
      if (!entry) { continue; }
      if (target !== undefined && !__wdio_target_matches__(entry.target, target)) { continue; }
      window.__TAURI_INTERNALS__.runCallback(entry.handlerId, {
        event: eventName,
        id: Number(ids[i]),
        // Tauri delivers a missing payload as null
        payload: payload === undefined ? null : payload
      });
    }
  };
  function __wdio_handle_plugin_event__(cmd, args) {
    if (cmd === 'plugin:event|listen') {
      var eventId = ++window.__wdio_event_id_seq__;
      var ev = args && args.event;
      if (!window.__wdio_tauri_listeners__[ev]) { window.__wdio_tauri_listeners__[ev] = {}; }
      window.__wdio_tauri_listeners__[ev][eventId] = {
        handlerId: args && args.handler,
        target: args && args.target
      };
      return Promise.resolve(eventId);
    }
    if (cmd === 'plugin:event|unlisten') {
      var ev2 = args && args.event;
      var id = args && args.eventId;
      var bucket = window.__wdio_tauri_listeners__[ev2];
      if (bucket) { delete bucket[id]; }
      return Promise.resolve();
    }
    if (cmd === 'plugin:event|emit') {
      window.__wdio_emit_tauri_event__(args && args.event, args && args.payload);
      return Promise.resolve();
    }
    if (cmd === 'plugin:event|emit_to') {
      window.__wdio_emit_tauri_event__(args && args.event, args && args.payload, args && args.target);
      return Promise.resolve();
    }
    return Promise.resolve();
  }
  window.__TAURI_INTERNALS__.invoke = function(cmd, args) {
    var mock = window.__wdio_mocks__ && window.__wdio_mocks__[cmd];
    if (mock && typeof mock === 'function') {
      // As in native mode, the mock gets the args but not Tauri's InvokeOptions.
      var mockResult = Promise.resolve().then(function() { return mock(args); });
      if (cmd && cmd.indexOf('plugin:event|') === 0) {
        return mockResult.then(function() { return __wdio_handle_plugin_event__(cmd, args); });
      }
      return mockResult;
    }
    if (cmd && cmd.indexOf('plugin:event|') === 0) {
      return __wdio_handle_plugin_event__(cmd, args);
    }
    if (cmd && cmd.indexOf('plugin:') === 0) {
      return Promise.resolve();
    }
    return Promise.reject(new Error('unmocked Tauri command in browser mode: ' + cmd));
  };
})()`;
  }

  buildWithImplementationScript(mockName: string, implFnSource: string, callbackFnSource: string): string {
    const lookup = mockLookupExpr(mockName);
    // Browser mode passes no argument, so build the same `{ core: { invoke } }` from the mocked IPC.
    return `async (_tauri) => {
  const impl = (${implFnSource});
  const callback = (${callbackFnSource});
  const tauri = _tauri ?? { core: { invoke: (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args) } };
  const mockObj = ${lookup};
  if (typeof mockObj?.withImplementation !== 'function') {
    throw new Error(${scriptStringLiteral(`${mockName} is not mocked in this window`)});
  }
  let result;
  await mockObj.withImplementation(impl, async () => { result = await callback(tauri); });
  return result;
}`;
  }
}
