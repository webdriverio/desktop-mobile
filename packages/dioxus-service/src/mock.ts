// createMock — the workhorse behind browser.dioxus.mock(commandName).
//
// A Dioxus mock is two cooperating objects:
//   1. The "outer mock" — a vitest-flavoured `fn()` from @wdio/native-spy
//      that lives in the test process. Tests inspect it via `mock.mock.calls`.
//   2. The "inner mock" — a JS function on `window.__wdio_mocks__[command]`
//      inside the Dioxus app's webview, installed via DioxusAdapter.
//
// User-facing setters (mockReturnValue, mockImplementation, etc.) write to
// the inner mock via browser.execute. After every assertion-touching method,
// `mock.update()` syncs the inner mock's call history back into the outer
// mock so the test sees up-to-date state.

import { fn as vitestFn } from '@wdio/native-spy';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { AbstractFn, DioxusAPIs, DioxusMock } from '@wdio/native-types';
import { createLogger, runThenSync } from '@wdio/native-utils';

import { runInterceptorScript } from './commands/execute.js';
import mockStore from './mockStore.js';

const log = createLogger('dioxus-service', 'mock');
const interceptor = createIpcInterceptor('dioxus');

function isBrowserMode(browser: WebdriverIO.Browser): boolean {
  return !!(browser as unknown as Record<string, unknown>).__wdioBrowserMode__;
}

/**
 * Create a mock for a Dioxus wdio:// command. Registers the inner mock in
 * the browser, wires the outer mock with `update()` + lifecycle methods,
 * stores it in the registry, and returns it.
 */
export async function createMock(command: string, browserContext?: WebdriverIO.Browser): Promise<DioxusMock> {
  log.debug(`[${command}] createMock — starting`);
  const browserToUse = (browserContext ?? browser) as WebdriverIO.Browser;

  const outerMock = vitestFn();
  const outerMockClear = outerMock.mockClear;
  const outerMockReset = outerMock.mockReset;

  outerMock.mockName(`dioxus.${command}`);

  const mock = outerMock as unknown as DioxusMock;
  mock.__isDioxusMock = true;

  const originalMock = outerMock.mock;

  log.debug(`[${command}] Registering inner mock in webview`);
  await runInterceptorScript<void>(browserToUse, interceptor.buildRegistrationScript(command));
  log.debug(`[${command}] Inner mock registered`);

  mock.update = async () => {
    const raw = await runInterceptorScript<unknown>(browserToUse, interceptor.buildCallDataReadScript(command));
    const sync = interceptor.parseCallData(raw);
    const existing = originalMock.calls.length;

    if (sync.calls.length < existing) {
      // Inner shrank (mockClear or page reload). Replace state wholesale.
      (originalMock.calls as unknown[][]).length = 0;
      (originalMock.results as { type: string; value: unknown }[]).length = 0;
      (originalMock.invocationCallOrder as number[]).length = 0;
    }

    const startAt = sync.calls.length < existing ? 0 : existing;
    for (let i = startAt; i < sync.calls.length; i++) {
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
    const s = interceptor.serializeHandler(implFn);
    await runInterceptorScript<void>(browserToUse, interceptor.buildSetImplementationScript(command, s));
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    await runInterceptorScript<void>(browserToUse, interceptor.buildSetImplementationScript(command, s, true));
    return mock;
  };

  mock.mockReturnValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockReturnValue', value),
    );
    return mock;
  };

  mock.mockReturnValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockReturnValueOnce', value),
    );
    return mock;
  };

  mock.mockResolvedValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockResolvedValue', value),
    );
    return mock;
  };

  mock.mockResolvedValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockResolvedValueOnce', value),
    );
    return mock;
  };

  mock.mockRejectedValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockRejectedValue', value),
    );
    return mock;
  };

  mock.mockRejectedValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browserToUse,
      interceptor.buildInnerSetterScript(command, 'mockRejectedValueOnce', value),
    );
    return mock;
  };

  mock.mockClear = async () => {
    await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockClear'));
    outerMockClear();
    return mock;
  };

  const resetOuter = () => {
    const currentName = outerMock.getMockName();
    // native-spy's reset calls mock.mockClear(), which this file replaced with a call into the app.
    // Put the local clear back while it runs, so only the outer mock is reset.
    const asyncMockClear = mock.mockClear;
    (mock as unknown as { mockClear: () => void }).mockClear = outerMockClear;
    try {
      outerMockReset();
    } finally {
      mock.mockClear = asyncMockClear;
    }
    outerMock.mockName(currentName);
  };

  mock.mockReset = async () => {
    await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockReset'));
    resetOuter();
    return mock;
  };

  mock.mockRestore = async () => {
    if (isBrowserMode(browserToUse)) {
      // There is no real Dioxus command to restore in browser mode — the IPC interceptor
      // is synthetic. Unregistering the command would make future invoke() calls throw
      // "unmocked Dioxus command in browser mode", breaking restoreMocks: true across tests.
      // Behave like mockReset: clear history and implementation while keeping the command registered.
      await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockReset'));
      resetOuter();
      return mock;
    }
    try {
      await runInterceptorScript<void>(browserToUse, interceptor.buildUnregistrationScript(command));
    } finally {
      outerMockClear();
      mockStore.deleteMock(browserToUse, `dioxus.${command}`);
    }
    return mock;
  };

  mock.mockReturnThis = async () => {
    await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockReturnThis'));
    return mock;
  };

  mock.withImplementation = async <ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (dx: DioxusAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>> => {
    const script = interceptor.buildWithImplementationScript(
      command,
      implFn,
      callbackFn as (...a: unknown[]) => unknown,
    );
    return runThenSync(mock, () => runInterceptorScript<Awaited<ReturnValue>>(browserToUse, script));
  };

  mockStore.setMock(browserToUse, mock);
  log.debug(`[${command}] Mock ready`);
  return mock;
}
