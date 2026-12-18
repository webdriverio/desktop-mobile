import { fn as vitestFn } from '@wdio/native-spy';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { AbstractFn, ElectronApiFn, ElectronFunctionMock, ElectronType, ExecuteOpts } from '@wdio/native-types';
import { createLogger, errorMessage, runThenSync } from '@wdio/native-utils';
import { buildMockMethods, type MockApplyData, type MockReadAccessor, setMockSyncHooks } from './mockFactory.js';
import mockStore from './mockStore.js';
import { applyAppCalls, updateNativeMock } from './nativeMockSync.js';

const log = createLogger('electron-service', 'mock');
const browserInterceptor = createIpcInterceptor('electron');

export async function createMock(
  apiName: string,
  funcName: string,
  browserContext?: WebdriverIO.Browser,
): Promise<ElectronFunctionMock> {
  const outerMock = vitestFn();

  outerMock.mockName(`electron.${apiName}.${funcName}`);
  // Bound before buildMockMethods replaces it with one that runs in the app.
  const outerWithImplementation = outerMock.withImplementation.bind(outerMock);

  const mock = outerMock as unknown as ElectronFunctionMock;
  mock.__isElectronMock = true;

  const originalMock = outerMock.mock;

  const wrapperMock = ((...args: unknown[]) => {
    return (mock as (...args: unknown[]) => unknown)(...args);
  }) as ElectronFunctionMock;

  Object.setPrototypeOf(wrapperMock, Object.getPrototypeOf(mock));
  Object.getOwnPropertyNames(mock).forEach((key) => {
    if (key !== 'mock' && key !== 'length' && key !== 'name') {
      try {
        const descriptor = Object.getOwnPropertyDescriptor(mock, key);
        if (descriptor) {
          Object.defineProperty(wrapperMock, key, descriptor);
        }
      } catch (_error) {
        // Skip properties that can't be copied
      }
    }
  });

  Object.defineProperty(wrapperMock, 'mock', {
    configurable: false,
    enumerable: false,
    get() {
      return originalMock;
    },
  });

  Object.defineProperty(wrapperMock, 'lastCall', {
    configurable: true,
    enumerable: true,
    get() {
      return originalMock.calls[originalMock.calls.length - 1];
    },
  });

  const browserToUse = browserContext || browser;

  await browserToUse.electron.execute<void, [string, string, ExecuteOpts]>(
    (electron, apiName, funcName) => {
      const electronApi = electron[apiName as keyof typeof electron] as unknown as Record<string, () => unknown>;
      const originalFn = electronApi[funcName];

      if (originalFn) {
        const globalOrigApi = globalThis as unknown as Record<string, Record<string, Record<string, () => unknown>>>;
        if (!globalOrigApi.originalApi) {
          globalOrigApi.originalApi = {};
        }
        if (!globalOrigApi.originalApi[apiName]) {
          globalOrigApi.originalApi[apiName] = {};
        }
        globalOrigApi.originalApi[apiName][funcName] = originalFn;
      }
    },
    apiName,
    funcName,
    { internal: true },
  );

  await browserToUse.electron.execute<void, [string, string, ExecuteOpts]>(
    async (electron, apiName, funcName) => {
      const electronApi = electron[apiName as keyof typeof electron];
      const spy = await import('@wdio/native-spy');

      const originalApi = globalThis.originalApi as unknown as Record<string, Record<string, () => unknown>>;
      const originalFn = originalApi?.[apiName]?.[funcName];

      const mockFn = spy.fn(undefined, { original: originalFn });

      electronApi[funcName as keyof typeof electronApi] = mockFn as ElectronApiFn;
    },
    apiName,
    funcName,
    { internal: true },
  );

  const accessor = { kind: 'api', apiName, funcName } satisfies MockReadAccessor;
  const applyCalls = (data: MockApplyData) => applyAppCalls(outerMock, outerWithImplementation, data);

  setMockSyncHooks(mock, { accessor, applyCalls });

  mock.update = async () => {
    await updateNativeMock(browserToUse, outerMock.getMockName(), accessor, applyCalls, outerMock);
    return mock;
  };

  await buildMockMethods(mock, {
    accessor,
    outerMock,
    outerMockClear: outerMock.mockClear.bind(outerMock),
    outerMockReset: outerMock.mockReset.bind(outerMock),
    outerMockImplementation: outerMock.mockImplementation.bind(outerMock),
    outerMockImplementationOnce: outerMock.mockImplementationOnce.bind(outerMock),
    browserToUse,
  });

  wrapperMock.mockImplementation = mock.mockImplementation.bind(mock);
  wrapperMock.mockImplementationOnce = mock.mockImplementationOnce.bind(mock);
  wrapperMock.getMockImplementation = mock.getMockImplementation.bind(mock);
  wrapperMock.mockReturnValue = mock.mockReturnValue.bind(mock);
  wrapperMock.mockReturnValueOnce = mock.mockReturnValueOnce.bind(mock);
  wrapperMock.mockResolvedValue = mock.mockResolvedValue.bind(mock);
  wrapperMock.mockResolvedValueOnce = mock.mockResolvedValueOnce.bind(mock);
  wrapperMock.mockRejectedValue = mock.mockRejectedValue.bind(mock);
  wrapperMock.mockRejectedValueOnce = mock.mockRejectedValueOnce.bind(mock);
  wrapperMock.mockClear = mock.mockClear.bind(mock);
  wrapperMock.mockReset = mock.mockReset.bind(mock);
  wrapperMock.mockRestore = async function (this: ElectronFunctionMock) {
    await mock.mockRestore();
    return this;
  };
  wrapperMock.mockReturnThis = mock.mockReturnThis.bind(mock);
  wrapperMock.withImplementation = mock.withImplementation.bind(mock);
  wrapperMock.update = mock.update.bind(mock);

  wrapperMock.__isElectronMock = true;
  setMockSyncHooks(wrapperMock, { accessor, applyCalls });

  return wrapperMock;
}

async function runInterceptorScript<T>(browser: WebdriverIO.Browser, script: string): Promise<T> {
  return browser.execute(`return (${script})()`) as Promise<T>;
}

export async function createElectronBrowserModeMock(
  channel: string,
  browser: WebdriverIO.Browser,
): Promise<ElectronFunctionMock> {
  log.debug(`[${channel}] createElectronBrowserModeMock called`);

  const outerMock = vitestFn();
  const outerMockImplementation = outerMock.mockImplementation.bind(outerMock);
  const outerMockImplementationOnce = outerMock.mockImplementationOnce.bind(outerMock);
  const outerMockClear = outerMock.mockClear.bind(outerMock);
  const outerMockReset = outerMock.mockReset.bind(outerMock);

  outerMock.mockName(`electron.${channel}`);

  const mock = outerMock as unknown as ElectronFunctionMock;
  mock.__isElectronMock = true;

  const originalMock = outerMock.mock;

  await runInterceptorScript<void>(browser, browserInterceptor.buildRegistrationScript(channel));

  const appendCallEntries = (data: MockApplyData, fromIndex: number) => {
    const calls = data.calls ?? [];
    const results = data.results ?? [];
    const invocationCallOrder = data.invocationCallOrder ?? [];
    for (let i = fromIndex; i < calls.length; i++) {
      (originalMock.calls as unknown[][]).push(calls[i]);
      (originalMock.results as { type: string; value: unknown }[]).push(
        results[i] ?? { type: 'return', value: undefined },
      );
      (originalMock.invocationCallOrder as number[]).push(
        invocationCallOrder[i] ?? originalMock.invocationCallOrder.length,
      );
    }
  };

  const applyCalls = (data: MockApplyData) => {
    if (data.unchanged) {
      return;
    }
    const existingCount = originalMock.calls.length;
    if (data.start !== undefined && data.start > 0) {
      // The outer mock was emptied after this read was built, so the slice no longer lines up with it
      if (data.start > existingCount) {
        return;
      }
      const offset = existingCount - data.start;
      if (offset < data.calls.length) {
        appendCallEntries(data, offset);
      }
      return;
    }
    if (data.reset || data.start === undefined || data.calls.length < existingCount) {
      (originalMock.calls as unknown[][]).length = 0;
      (originalMock.results as { type: string; value: unknown }[]).length = 0;
      (originalMock.invocationCallOrder as number[]).length = 0;
      appendCallEntries(data, 0);
    } else if (existingCount < data.calls.length) {
      appendCallEntries(data, existingCount);
    }
  };

  setMockSyncHooks(mock, { accessor: { kind: 'browser', channel }, applyCalls });

  mock.update = async () => {
    let raw: unknown;
    try {
      raw = await runInterceptorScript<unknown>(browser, browserInterceptor.buildCallDataReadScript(channel));
      if (!raw || typeof raw !== 'object') {
        throw new Error('the page returned no call data');
      }
    } catch (error) {
      throw new Error(`Browser-mode read failed for mock "${mock.getMockName()}": ${errorMessage(error)}`, {
        cause: error,
      });
    }
    const syncData = browserInterceptor.parseCallData(raw);
    applyCalls(syncData);
    return mock;
  };

  mock.mockImplementation = async (implFn: AbstractFn) => {
    const s = browserInterceptor.serializeHandler(implFn);
    await runInterceptorScript<void>(browser, browserInterceptor.buildSetImplementationScript(channel, s));
    outerMockImplementation(implFn);
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    const s = browserInterceptor.serializeHandler(implFn);
    await runInterceptorScript<void>(browser, browserInterceptor.buildSetImplementationScript(channel, s, true));
    outerMockImplementationOnce(implFn);
    return mock;
  };

  mock.mockReturnValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockReturnValue', value),
    );
    return mock;
  };

  mock.mockReturnValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockReturnValueOnce', value),
    );
    return mock;
  };

  mock.mockResolvedValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockResolvedValue', value),
    );
    return mock;
  };

  mock.mockResolvedValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockResolvedValueOnce', value),
    );
    return mock;
  };

  mock.mockRejectedValue = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockRejectedValue', value),
    );
    return mock;
  };

  mock.mockRejectedValueOnce = async (value: unknown) => {
    await runInterceptorScript<void>(
      browser,
      browserInterceptor.buildInnerSetterScript(channel, 'mockRejectedValueOnce', value),
    );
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

  mock.mockClear = async () => {
    await runInterceptorScript<void>(browser, browserInterceptor.buildInnerInvocationScript(channel, 'mockClear'));
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    await runInterceptorScript<void>(browser, browserInterceptor.buildInnerInvocationScript(channel, 'mockReset'));
    resetOuter();
    return mock;
  };

  const storeKey = `electron.${channel}`;
  let ownsChannel = true;
  mock.mockRestore = async () => {
    // Channels are registered by name, so only the mock that owns the channel may unregister it.
    const mockReplaced = mockStore.getMocks(browser).some(([key, stored]) => key === storeKey && stored !== mock);
    if (!ownsChannel || mockReplaced) {
      return mock;
    }
    try {
      await runInterceptorScript<void>(browser, browserInterceptor.buildUnregistrationScript(channel));
      ownsChannel = false;
    } finally {
      outerMockClear();
      mockStore.deleteMock(browser, storeKey);
    }
    return mock;
  };

  mock.mockReturnThis = async () => {
    await runInterceptorScript<void>(browser, browserInterceptor.buildInnerInvocationScript(channel, 'mockReturnThis'));
    return mock;
  };

  mock.withImplementation = async <ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (electron: ElectronType) => ReturnValue,
  ): Promise<Awaited<ReturnValue>> => {
    const script = browserInterceptor.buildWithImplementationScript(
      channel,
      implFn as (...a: unknown[]) => unknown,
      callbackFn as (...a: unknown[]) => unknown,
    );
    const result = await runThenSync(mock, async () => {
      const value = await browser.execute(async (s: string) => {
        // eslint-disable-next-line no-new-func
        const fn = new Function(`return (${s})`)() as () => Promise<unknown>;
        try {
          return await fn();
        } catch (err) {
          return { __wdioAsyncErr__: err instanceof Error ? err.message : String(err) };
        }
      }, script);
      if (value && typeof value === 'object' && '__wdioAsyncErr__' in value) {
        throw new Error((value as { __wdioAsyncErr__: string }).__wdioAsyncErr__);
      }
      return value;
    });
    return result as Awaited<ReturnValue>;
  };

  log.debug(`[${channel}] Electron browser-mode mock created successfully`);
  return mock;
}
