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

import {
  snapshotBrowserPreloadOnceVersions,
  syncBrowserPreloadMockConfig,
  syncBrowserPreloadMockPruneOnce,
  syncBrowserPreloadMockRegister,
  syncBrowserPreloadMockReset,
  syncBrowserPreloadMockUnregister,
} from '@wdio/native-core';
import { fn as vitestFn } from '@wdio/native-spy';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { AbstractFn, DioxusAPIs, DioxusMock } from '@wdio/native-types';
import { createLogger, runThenSync } from '@wdio/native-utils';

import { runInterceptorScript } from './commands/execute.js';
import mockStore from './mockStore.js';

const log = createLogger('dioxus-service', 'mock');
const interceptor = createIpcInterceptor('dioxus');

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
  const registrationScript = interceptor.buildRegistrationScript(command);
  await runInterceptorScript<void>(browserToUse, registrationScript);
  await syncBrowserPreloadMockRegister(browserToUse, command, registrationScript);
  log.debug(`[${command}] Inner mock registered`);

  mock.update = async () => {
    const onceVersions = snapshotBrowserPreloadOnceVersions(browserToUse);
    const raw = await runInterceptorScript<unknown>(browserToUse, interceptor.buildCallDataReadScript(command));
    const sync = interceptor.parseCallData(raw);

    // Replace outer history wholesale so calls from a newly navigated page always
    // overwrite previous-page history even when both pages made the same number of calls.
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
    if (sync.pendingOnceCount !== undefined) {
      await syncBrowserPreloadMockPruneOnce(browserToUse, { [command]: sync.pendingOnceCount }, onceVersions);
    }
    return mock;
  };

  mock.mockImplementation = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    const script = interceptor.buildSetImplementationScript(command, s);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'implementation');
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    const script = interceptor.buildSetImplementationScript(command, s, true);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'once');
    return mock;
  };

  mock.mockReturnValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockReturnValue', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'value');
    return mock;
  };

  mock.mockReturnValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockReturnValueOnce', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'once');
    return mock;
  };

  mock.mockResolvedValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockResolvedValue', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'value');
    return mock;
  };

  mock.mockResolvedValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockResolvedValueOnce', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'once');
    return mock;
  };

  mock.mockRejectedValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockRejectedValue', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'value');
    return mock;
  };

  mock.mockRejectedValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockRejectedValueOnce', value);
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'once');
    return mock;
  };

  mock.mockClear = async () => {
    await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockClear'));
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    await runInterceptorScript<void>(browserToUse, interceptor.buildInnerInvocationScript(command, 'mockReset'));
    await syncBrowserPreloadMockReset(browserToUse, command);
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
    return mock;
  };

  const storeKey = `dioxus.${command}`;
  let ownsCommand = true;
  const isReplaced = () =>
    mockStore.getMocks(browserToUse).some(([key, stored]) => key === storeKey && stored !== mock);
  mock.mockRestore = async () => {
    // Commands are registered by name, so only the mock that owns the command may unregister it.
    if (!ownsCommand || isReplaced()) {
      return mock;
    }
    try {
      await runInterceptorScript<void>(browserToUse, interceptor.buildUnregistrationScript(command));
      ownsCommand = false;
    } finally {
      outerMockClear();
      if (!isReplaced()) {
        mockStore.deleteMock(browserToUse, storeKey);
        await syncBrowserPreloadMockUnregister(browserToUse, command);
      }
    }
    return mock;
  };

  mock.mockReturnThis = async () => {
    const script = interceptor.buildInnerInvocationScript(command, 'mockReturnThis');
    await runInterceptorScript<void>(browserToUse, script);
    await syncBrowserPreloadMockConfig(browserToUse, command, script, 'returnThis');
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
