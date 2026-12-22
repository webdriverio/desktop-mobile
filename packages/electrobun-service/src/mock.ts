// createMock — the workhorse behind browser.electrobun.mock(target).
//
// An Electrobun mock is two cooperating objects (see
// docs/architecture/mock-architecture.md):
//
//   1. The "outer mock" — a vitest-flavoured fn() from @wdio/native-spy that
//      lives in the WDIO worker. Tests inspect it via mock.mock.calls/results.
//   2. The "inner recorder" — a spy installed over window.<target> in the CEF
//      webview (innerRecorder.ts), driven over CDP Runtime.evaluate.
//
// `target` is a dotted path to a function in the webview global scope
// ('api.fetchData' → window.api.fetchData). This is the in-page analogue of
// browser.dioxus.mock(command) / browser.tauri.mock — Electrobun has no
// enumerable main-process API to mock, so we replace the function in place and
// preserve the original for restore.
//
// User-facing setters (mockReturnValue, mockImplementation, …) push behaviour
// into the inner recorder. update() reads the recorder's call history back and
// syncs it ONE-WAY into the outer mock. clear/reset/restore apply to both sides.

import type { MultiTargetCdpBridge as CdpBridge } from '@wdio/native-cdp-bridge';
import { fn as vitestFn } from '@wdio/native-spy';
import { parseCallData } from '@wdio/native-spy/interceptor';
import type { AbstractFn, ElectrobunAPIs, ElectrobunMock } from '@wdio/native-types';
import { createLogger, runThenSync } from '@wdio/native-utils';

import { evaluateInActiveTarget, jsonLiteral } from './commands/execute.js';
import { SERVICE_NAME } from './constants.js';
import {
  buildClearScript,
  buildInstallScript,
  buildReadCallDataScript,
  buildResetScript,
  buildRestoreScript,
  buildReturnThisScript,
  buildSetImplementationScript,
  buildSetValueScript,
  buildWithImplementationScript,
} from './innerRecorder.js';
import type { ElectrobunMockStore } from './mockStore.js';
import type { InnerMockSetterMethod } from './mockTypes.js';

const log = createLogger(SERVICE_NAME, 'mock');

/**
 * Source text of a user function, for evaluation in the page.
 * Native and bound functions stringify to `{ [native code] }`, which would land
 * in the page as a SyntaxError — reject them up front with an actionable message.
 */
function fnSource(fn: (...args: never[]) => unknown, target: string, label = 'mockImplementation'): string {
  const source = fn.toString();
  if (/\{\s*\[native code\]\s*\}/.test(source)) {
    throw new Error(
      `browser.electrobun.mock("${target}"): ${label} requires a function with serialisable source — ` +
        'native or bound functions stringify to "[native code]" and cannot be evaluated in the webview',
    );
  }
  // Parse-check with the page-side wrapping `(${source})` (see
  // buildSetImplementationScript / buildWithImplementationScript): method shorthands
  // (`{ fetch(x) { … } }.fetch`) stringify without the `function` keyword and would
  // otherwise only fail in the webview as an opaque SyntaxError. new Function compiles
  // without executing.
  try {
    new Function(`return (${source});`);
  } catch {
    throw new Error(
      `browser.electrobun.mock("${target}"): ${label} source is not a valid expression — ` +
        'method shorthands lose the `function` keyword when stringified; pass a function expression or arrow function',
    );
  }
  return source;
}

/** Serialise a value/error to a JS literal for inlining into a setter script. */
function valueLiteral(value: unknown, target: string): string {
  if (value instanceof Error) {
    // Include `stack` so an error pushed via mockRejectedValue arrives with the same shape
    // the read-call-data path returns (which includes stack) — no asymmetry for users
    // inspecting thrown mock errors.
    return JSON.stringify({ __wdioError: true, name: value.name, message: value.message, stack: value.stack })
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }
  return jsonLiteral(value, `browser.electrobun.mock("${target}") value`);
}

/**
 * Create (and register) a mock over `window.<target>` in the active webview.
 * Injects the inner recorder up front, wires the outer mock's lifecycle to the
 * bridge, stores it in `store`, and returns it.
 */
export async function createMock(
  target: string,
  bridge: CdpBridge,
  store: ElectrobunMockStore,
): Promise<ElectrobunMock> {
  log.debug(`[${target}] createMock — installing inner recorder`);
  // Threaded into every evaluation so in-page failures read as mock errors,
  // not "browser.electrobun.execute failed".
  const mockContext = `browser.electrobun.mock("${target}")`;

  const existing = store.getMock(target);
  if (existing) {
    // Re-mocking the same target returns the existing handle, but still evaluates
    // the install script: if the app reloaded the page, the in-page registry was
    // wiped and this re-install heals the recorder. The script's idempotence makes
    // the call safe (no double-wrap), not redundant.
    await evaluateInActiveTarget<void>(bridge, buildInstallScript(target), mockContext);
    return existing;
  }

  await evaluateInActiveTarget<void>(bridge, buildInstallScript(target), mockContext);

  const outerMock = vitestFn();
  outerMock.mockName(`electrobun.${target}`);
  const outerMockClear = outerMock.mockClear.bind(outerMock);
  const outerMockReset = outerMock.mockReset.bind(outerMock);

  const mock = outerMock as unknown as ElectrobunMock;
  mock.__isElectrobunMock = true;

  const originalMock = outerMock.mock;

  const setValue = async (method: InnerMockSetterMethod, value: unknown): Promise<ElectrobunMock> => {
    await evaluateInActiveTarget<void>(
      bridge,
      buildSetValueScript(target, method, valueLiteral(value, target)),
      mockContext,
    );
    return mock;
  };

  mock.update = async () => {
    const raw = await evaluateInActiveTarget<unknown>(bridge, buildReadCallDataScript(target), mockContext);
    const sync = parseCallData(raw);

    (originalMock.calls as unknown[][]).length = 0;
    (originalMock.results as { type: string; value: unknown }[]).length = 0;
    (originalMock.invocationCallOrder as number[]).length = 0;
    for (let i = 0; i < sync.calls.length; i++) {
      (originalMock.calls as unknown[][]).push(sync.calls[i]);
      (originalMock.results as { type: string; value: unknown }[]).push(
        sync.results[i] ?? { type: 'return', value: undefined },
      );
      (originalMock.invocationCallOrder as number[]).push(
        sync.invocationCallOrder[i] ?? originalMock.invocationCallOrder.length,
      );
    }
    return mock;
  };

  mock.mockImplementation = async (implFn: AbstractFn) => {
    await evaluateInActiveTarget<void>(
      bridge,
      buildSetImplementationScript(target, fnSource(implFn, target)),
      mockContext,
    );
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    await evaluateInActiveTarget<void>(
      bridge,
      buildSetImplementationScript(target, fnSource(implFn, target), true),
      mockContext,
    );
    return mock;
  };

  mock.mockReturnValue = (value: unknown) => setValue('mockReturnValue', value);
  mock.mockReturnValueOnce = (value: unknown) => setValue('mockReturnValueOnce', value);
  mock.mockResolvedValue = (value: unknown) => setValue('mockResolvedValue', value);
  mock.mockResolvedValueOnce = (value: unknown) => setValue('mockResolvedValueOnce', value);
  mock.mockRejectedValue = (value: unknown) => setValue('mockRejectedValue', value);
  mock.mockRejectedValueOnce = (value: unknown) => setValue('mockRejectedValueOnce', value);

  mock.mockReturnThis = async () => {
    await evaluateInActiveTarget<void>(bridge, buildReturnThisScript(target), mockContext);
    return mock;
  };

  mock.withImplementation = async <ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (eb: ElectrobunAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>> => {
    const script = buildWithImplementationScript(
      target,
      fnSource(implFn, target, 'withImplementation'),
      fnSource(callbackFn, target, 'withImplementation callback'),
    );
    return runThenSync(mock, async (): Promise<Awaited<ReturnValue>> => {
      // JSON drops an undefined property, so a callback returning undefined comes back as `{}`.
      const envelope = await evaluateInActiveTarget<{ __wdio_value__?: Awaited<ReturnValue>; __wdio_error__?: string }>(
        bridge,
        script,
        mockContext,
      );
      if (envelope && '__wdio_error__' in envelope) {
        throw new Error(String(envelope.__wdio_error__));
      }
      return envelope?.__wdio_value__ as Awaited<ReturnValue>;
    });
  };

  const resetOuter = () => {
    // native-spy's reset calls mock.mockClear(), which this file replaced with a call into the app.
    // Put the local clear back while it runs, so only the outer mock is reset.
    const asyncMockClear = mock.mockClear;
    (mock as unknown as { mockClear: () => void }).mockClear = outerMockClear;
    try {
      outerMockReset();
    } finally {
      mock.mockClear = asyncMockClear;
    }
  };
  mock.mockClear = async () => {
    await evaluateInActiveTarget<void>(bridge, buildClearScript(target), mockContext);
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    const currentName = outerMock.getMockName();
    await evaluateInActiveTarget<void>(bridge, buildResetScript(target), mockContext);
    resetOuter();
    outerMock.mockName(currentName);
    return mock;
  };

  mock.mockRestore = async () => {
    try {
      await evaluateInActiveTarget<void>(bridge, buildRestoreScript(target), mockContext);
    } finally {
      resetOuter();
      store.deleteMock(target);
    }
    return mock;
  };

  store.setMock(target, mock);
  log.debug(`[${target}] mock ready`);
  return mock;
}
