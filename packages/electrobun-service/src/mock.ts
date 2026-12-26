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

import { fn as vitestFn } from '@wdio/native-spy';
import { parseCallData } from '@wdio/native-spy/interceptor';
import type { AbstractFn, ElectrobunAPIs, ElectrobunMock } from '@wdio/native-types';
import { createLogger, runThenSync } from '@wdio/native-utils';

import { evaluateScript, jsonLiteral } from './commands/execute.js';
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
import type { ActiveMockWindow } from './mockWindow.js';

const log = createLogger(SERVICE_NAME, 'mock');
const WINDOW_CLOSED = Symbol('window closed');
const reinstallers = new WeakMap<ElectrobunMock, () => Promise<unknown>>();

/**
 * Source text of a user function, for evaluation in the page.
 * Native and bound functions stringify to `{ [native code] }`, which would land
 * in the page as a SyntaxError — reject them up front with an actionable message.
 */
function fnSource(fn: (...args: never[]) => unknown, target: string, label: string): string {
  const source = fn.toString();
  if (/\{\s*\[native code\]\s*\}/.test(source)) {
    throw new Error(
      `browser.electrobun.mock("${target}"): ${label} requires a function with serialisable source — ` +
        'native or bound functions stringify to "[native code]" and cannot be evaluated in the webview',
    );
  }
  // Builders wrap the source as `(${source})`. Method shorthands stringify without `function`, so they would only fail in the webview as an opaque SyntaxError. new Function compiles without running.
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
 * Create (and register) a mock over `window.<target>` in the active window. The
 * mock stays in that window: every later call for it runs there, whichever window
 * is active by then. If `target` is already mocked in a window that's still open,
 * re-installs the recorder there, resets the existing mock and returns it.
 */
export async function createMock(
  target: string,
  activeWindow: ActiveMockWindow,
  store: ElectrobunMockStore,
): Promise<ElectrobunMock> {
  const existing = store.getMock(target);
  // Re-install in case a page reload wiped the recorder; the script is idempotent, so it never double-wraps.
  if (existing && (await reinstallers.get(existing)?.()) !== WINDOW_CLOSED) {
    await existing.mockReset();
    return existing;
  }

  log.debug(`[${target}] createMock — installing inner recorder`);
  // Threaded into every evaluation so in-page failures read as mock errors,
  // not "browser.electrobun.execute failed".
  const mockContext = `browser.electrobun.mock("${target}")`;
  const mockWindow = await activeWindow();
  await evaluateScript<void>(mockWindow.bridge, buildInstallScript(target), mockContext);

  const outerMock = vitestFn();
  outerMock.mockName(`electrobun.${target}`);
  const outerMockClear = outerMock.mockClear.bind(outerMock);
  const outerMockReset = outerMock.mockReset.bind(outerMock);

  const mock = outerMock as unknown as ElectrobunMock;
  mock.__isElectrobunMock = true;

  const originalMock = outerMock.mock;

  // A closed window takes the recorder with it, so from then on syncing, clearing, resetting and restoring
  // skip the app. The setters throw, as there's nothing left to configure.
  let windowClosed = false;
  const evaluateUnlessClosed = async <T>(script: string): Promise<T | typeof WINDOW_CLOSED> => {
    if (windowClosed) {
      return WINDOW_CLOSED;
    }
    try {
      return await evaluateScript<T>(mockWindow.bridge, script, mockContext);
    } catch (error) {
      if (await mockWindow.isOpen().catch(() => true)) {
        throw error;
      }
      log.debug(`[${target}] The mock's window has closed, so calls made in it since the last sync are lost`);
      windowClosed = true;
      forget();
      return WINDOW_CLOSED;
    }
  };
  const evaluate = async <T>(script: string): Promise<T> => {
    const result = await evaluateUnlessClosed<T>(script);
    if (result === WINDOW_CLOSED) {
      throw new Error(`${mockContext}: the mock's window has closed. Switch to an open window and call mock() again.`);
    }
    return result;
  };
  // Once its window has closed, another mock may have taken this one's place in the store
  const forget = () => {
    if (store.getMock(target) === mock) {
      store.deleteMock(target);
    }
  };

  const setValue = async (method: InnerMockSetterMethod, value: unknown): Promise<ElectrobunMock> => {
    await evaluate<void>(buildSetValueScript(target, method, valueLiteral(value, target)));
    return mock;
  };

  mock.update = async () => {
    const raw = await evaluateUnlessClosed<unknown>(buildReadCallDataScript(target));
    if (raw === WINDOW_CLOSED) {
      return mock;
    }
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
    await evaluate<void>(buildSetImplementationScript(target, fnSource(implFn, target, 'mockImplementation')));
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    await evaluate<void>(
      buildSetImplementationScript(target, fnSource(implFn, target, 'mockImplementationOnce'), true),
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
    await evaluate<void>(buildReturnThisScript(target));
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
      // JSON drops an undefined property, so `{}` means the callback returned undefined.
      const envelope = await evaluate<{ __wdio_value__?: Awaited<ReturnValue>; __wdio_error__?: string }>(script);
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
    await evaluateUnlessClosed<void>(buildClearScript(target));
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    const currentName = outerMock.getMockName();
    await evaluateUnlessClosed<void>(buildResetScript(target));
    resetOuter();
    outerMock.mockName(currentName);
    return mock;
  };

  mock.mockRestore = async () => {
    try {
      await evaluateUnlessClosed<void>(buildRestoreScript(target));
    } finally {
      resetOuter();
      forget();
    }
    return mock;
  };

  reinstallers.set(mock, () => evaluateUnlessClosed<void>(buildInstallScript(target)));
  store.setMock(target, mock);
  log.debug(`[${target}] mock ready`);
  return mock;
}
