import {
  snapshotBrowserPreloadOnceVersions,
  syncBrowserPreloadMockConfig,
  syncBrowserPreloadMockPruneOnce,
  syncBrowserPreloadMockRegister,
  syncBrowserPreloadMockReset,
  syncBrowserPreloadMockUnregister,
} from '@wdio/native-core';
import { type MockMetadata, fn as vitestFn } from '@wdio/native-spy';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { AbstractFn, TauriAPIs, TauriExecuteOptions, TauriMock } from '@wdio/native-types';
import { createLogger, runThenSync } from '@wdio/native-utils';
import { execute as tauriExecute } from './commands/execute.js';
import mockStore from './mockStore.js';

const log = createLogger('tauri-service', 'mock');
const interceptor = createIpcInterceptor('tauri');
const WINDOW_CLOSED = Symbol('window closed');
const nativeRegistrations = new WeakMap<TauriMock, () => Promise<void>>();

export type MockReadAccessor =
  | { kind: 'native'; command: string; windowLabel?: string }
  | { kind: 'browser'; command: string };

export interface MockApplyData {
  calls: unknown[][];
  results?: Array<{ type: string; value: unknown }>;
  invocationCallOrder?: number[];
  start?: number;
  unchanged?: boolean;
  reset?: boolean;
}

export interface MockBatchHooks {
  browser: WebdriverIO.Browser;
  accessor: MockReadAccessor;
  applyCalls: (data: MockApplyData) => void;
  markWindowClosed?: () => void;
}

// Kept off the mock object so the scheduler's hooks stay out of the public mock type
const mockBatchHooks = new WeakMap<TauriMock, MockBatchHooks>();

export function getMockBatchHooks(mock: TauriMock): MockBatchHooks | undefined {
  return mockBatchHooks.get(mock);
}

export function setMockBatchHooks(mock: TauriMock, hooks: MockBatchHooks): void {
  mockBatchHooks.set(mock, hooks);
}

export function isWindowNotFoundError(error: unknown, windowLabel: string | undefined): boolean {
  return windowLabel !== undefined && error instanceof Error && error.message.includes(`'${windowLabel}' not found`);
}

export function markMockWindowClosed(mock: TauriMock, fallbackBrowser: WebdriverIO.Browser, mockId: string): void {
  const hook = mockBatchHooks.get(mock);
  if (hook?.markWindowClosed) {
    hook.markWindowClosed();
    return;
  }
  mockStore.deleteMock(fallbackBrowser, mockId);
}

function appendCallEntries(originalMock: MockMetadata, syncData: MockApplyData, fromIndex: number): void {
  for (let i = fromIndex; i < syncData.calls.length; i++) {
    originalMock.calls.push(syncData.calls[i]);
    originalMock.results.push(
      (syncData.results?.[i] as MockMetadata['results'][number] | undefined) ?? { type: 'return', value: undefined },
    );
    originalMock.invocationCallOrder.push(syncData.invocationCallOrder?.[i] ?? originalMock.invocationCallOrder.length);
  }
}

function applyCallData(originalMock: MockMetadata, command: string, modeLabel: string, syncData: MockApplyData): void {
  if (syncData.unchanged) {
    return;
  }

  const existingCount = originalMock.calls.length;

  if (syncData.start !== undefined && syncData.start > 0) {
    // The outer mock was emptied after this read was built, so the slice no longer lines up with it
    if (syncData.start > existingCount) {
      return;
    }
    const offset = existingCount - syncData.start;
    if (offset < syncData.calls.length) {
      log.debug(
        `[${command}] ${modeLabel}: applying ${syncData.calls.length - offset} new calls (total=${syncData.start + syncData.calls.length}, outer=${existingCount})`,
      );
      appendCallEntries(originalMock, syncData, offset);
    }
    return;
  }

  if (syncData.reset || syncData.calls.length < existingCount) {
    log.debug(`[${command}] ${modeLabel} shrank or reset; replacing outer data`);
    originalMock.calls.length = 0;
    originalMock.results.length = 0;
    originalMock.invocationCallOrder.length = 0;
    appendCallEntries(originalMock, syncData, 0);
  } else if (existingCount < syncData.calls.length) {
    // Keep this log: its inner/outer counts trace an empty mock.calls back to the sync that caused it
    log.debug(
      `[${command}] ${modeLabel}: applying ${syncData.calls.length - existingCount} new calls (inner=${syncData.calls.length}, outer=${existingCount})`,
    );
    appendCallEntries(originalMock, syncData, existingCount);
  }
}

export function isBrowserMode(browser: WebdriverIO.Browser): boolean {
  return !!(browser as unknown as Record<string, unknown>).__wdioBrowserMode__;
}

export async function runInterceptorScript<T>(browser: WebdriverIO.Browser, script: string): Promise<T> {
  return browser.execute(`return (${script})()`) as Promise<T>;
}

// A navigation empties the page's mocks, so put a missing one back in the mock's window. A mock with no window
// label is left alone: it would be registered in whichever window is current.
export async function registerNativeMockAgain(mock: TauriMock): Promise<void> {
  await nativeRegistrations.get(mock)?.();
}

export async function createMock(command: string, browserContext?: WebdriverIO.Browser): Promise<TauriMock> {
  const browserToUse = (browserContext || browser) as WebdriverIO.Browser;
  if (isBrowserMode(browserToUse)) {
    return createBrowserModeMock(command, browserToUse);
  }

  const outerMock = vitestFn();
  const outerMockImplementation = outerMock.mockImplementation;
  const outerMockImplementationOnce = outerMock.mockImplementationOnce;
  const outerMockClear = outerMock.mockClear;
  const outerMockReset = outerMock.mockReset;

  outerMock.mockName(`tauri.${command}`);

  const mock = outerMock as unknown as TauriMock;

  mock.__isTauriMock = true;

  const originalMock = outerMock.mock;

  const wrapperMock = ((...args: unknown[]) => {
    return (mock as (...args: unknown[]) => unknown)(...args);
  }) as TauriMock;

  Object.setPrototypeOf(wrapperMock, Object.getPrototypeOf(mock));
  Object.getOwnPropertyNames(mock).forEach((key) => {
    if (key !== 'mock' && key !== 'length' && key !== 'name') {
      try {
        const descriptor = Object.getOwnPropertyDescriptor(mock, key);
        if (descriptor) {
          Object.defineProperty(wrapperMock, key, descriptor);
        }
      } catch (_error) {}
    }
  });

  Object.defineProperty(wrapperMock, 'mock', {
    configurable: false,
    enumerable: false,
    get() {
      return originalMock;
    },
  });

  const registeredWindowLabel = await tauriExecute<string | undefined>(
    browserToUse,
    interceptor.buildRegistrationScript(command),
  );
  // Without a label, the mock's scripts run in the session's window, as execute()'s do.
  const windowLabel =
    typeof registeredWindowLabel === 'string' && registeredWindowLabel.length > 0 ? registeredWindowLabel : undefined;
  const executeOptions = { windowLabel, __wdioOptions__: true } as TauriExecuteOptions;
  const executeInMockWindow = <T>(script: string): Promise<T> =>
    tauriExecute<T, [TauriExecuteOptions]>(browserToUse, script, executeOptions);
  // A closed window takes the mock's in-app half with it, so from then on syncing, clearing, resetting
  // and restoring skip the app. The setters still throw, as there's nothing left to configure.
  let windowClosed = false;
  const handleWindowClosed = () => {
    if (windowClosed) {
      return;
    }
    log.debug(`[${command}] Window '${windowLabel}' has closed, so calls made in it since the last sync are lost`);
    windowClosed = true;
    // Dropped from the store, so auto-sync stops reading it and the next mock() makes a fresh one.
    mockStore.deleteMock(browserToUse, `tauri.${command}`);
  };
  const executeUnlessWindowClosed = async <T>(script: string): Promise<T | typeof WINDOW_CLOSED> => {
    if (windowClosed) {
      return WINDOW_CLOSED;
    }
    try {
      return await executeInMockWindow<T>(script);
    } catch (error) {
      if (isWindowNotFoundError(error, windowLabel)) {
        handleWindowClosed();
        return WINDOW_CLOSED;
      }
      throw error;
    }
  };

  const applyCalls = (data: MockApplyData) => applyCallData(originalMock, command, 'mock.update', data);

  mock.update = async () => {
    const raw = await executeUnlessWindowClosed<unknown>(interceptor.buildCallDataReadScript(command));
    if (raw === WINDOW_CLOSED) {
      return mock;
    }
    applyCalls(interceptor.parseCallData(raw));

    return mock;
  };

  mock.mockImplementation = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    await executeInMockWindow<void>(interceptor.buildSetImplementationScript(command, s));
    outerMockImplementation(implFn);
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    await executeInMockWindow<void>(interceptor.buildSetImplementationScript(command, s, true));
    outerMockImplementationOnce(implFn);
    return mock;
  };

  mock.mockReturnValue = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockReturnValue', value));
    return mock;
  };

  mock.mockReturnValueOnce = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockReturnValueOnce', value));
    return mock;
  };

  mock.mockResolvedValue = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockResolvedValue', value));
    return mock;
  };

  mock.mockResolvedValueOnce = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockResolvedValueOnce', value));
    return mock;
  };

  mock.mockRejectedValue = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockRejectedValue', value));
    return mock;
  };

  mock.mockRejectedValueOnce = async (value: unknown) => {
    await executeInMockWindow<void>(interceptor.buildInnerSetterScript(command, 'mockRejectedValueOnce', value));
    return mock;
  };

  mock.mockClear = async () => {
    await executeUnlessWindowClosed<void>(interceptor.buildInnerInvocationScript(command, 'mockClear'));
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    const currentName = outerMock.getMockName();

    await executeUnlessWindowClosed<void>(interceptor.buildInnerInvocationScript(command, 'mockReset'));

    // Temporarily restore the sync mockClear so outerMockReset's internal mockFn.mockClear()
    // call doesn't fire the async override, which would defer outerMockClear() and race
    // against auto-sync populating state.calls.
    const asyncMockClearFn = mock.mockClear;
    (mock as unknown as { mockClear: () => void }).mockClear = outerMockClear;
    wrapperMock.mockClear = outerMockClear as unknown as typeof wrapperMock.mockClear;
    outerMockClear();
    outerMockReset();
    mock.mockClear = asyncMockClearFn;
    wrapperMock.mockClear = asyncMockClearFn;
    outerMock.mockName(currentName);

    return mock;
  };

  const storeKey = `tauri.${command}`;
  let ownsCommand = true;
  const isReplaced = () =>
    mockStore.getMocks(browserToUse).some(([key, stored]) => key === storeKey && stored !== wrapperMock);
  mock.mockRestore = async () => {
    // Commands are registered by name, so only the mock that owns the command may unregister it.
    if (!ownsCommand || isReplaced()) {
      return mock;
    }
    try {
      await executeUnlessWindowClosed<void>(interceptor.buildUnregistrationScript(command));
      ownsCommand = false;
    } finally {
      outerMockClear();
      // Once its window has closed, this mock is out of the store, and another mock may have taken its place.
      if (!windowClosed && !isReplaced()) {
        mockStore.deleteMock(browserToUse, storeKey);
      }
    }
    return mock;
  };

  mock.mockReturnThis = async () => {
    await executeInMockWindow<void>(interceptor.buildInnerInvocationScript(command, 'mockReturnThis'));
    return mock;
  };

  mock.withImplementation = async <ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (tauri: TauriAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>> => {
    const script = interceptor.buildWithImplementationScript(
      command,
      implFn as (...a: unknown[]) => unknown,
      callbackFn as (...a: unknown[]) => unknown,
    );
    return (await runThenSync(mock, () => executeInMockWindow<unknown>(script))) as Awaited<ReturnValue>;
  };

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
  wrapperMock.mockRestore = mock.mockRestore.bind(mock);
  wrapperMock.mockReturnThis = mock.mockReturnThis.bind(mock);
  wrapperMock.withImplementation = mock.withImplementation.bind(mock);
  wrapperMock.update = mock.update.bind(mock);

  wrapperMock.__isTauriMock = true;
  mockBatchHooks.set(wrapperMock, {
    browser: browserToUse,
    accessor: { kind: 'native', command, windowLabel },
    applyCalls,
    markWindowClosed: handleWindowClosed,
  });

  nativeRegistrations.set(wrapperMock, async () => {
    if (!windowLabel) {
      return;
    }
    const isRegistered = await executeUnlessWindowClosed<boolean>(interceptor.buildRegistrationCheckScript(command));
    if (isRegistered === false) {
      await executeUnlessWindowClosed<unknown>(interceptor.buildRegistrationScript(command));
    }
  });

  return wrapperMock;
}

async function createBrowserModeMock(command: string, browser: WebdriverIO.Browser): Promise<TauriMock> {
  const outerMock = vitestFn();
  const outerMockImplementation = outerMock.mockImplementation;
  const outerMockImplementationOnce = outerMock.mockImplementationOnce;
  const outerMockClear = outerMock.mockClear;
  const outerMockReset = outerMock.mockReset;

  outerMock.mockName(`tauri.${command}`);

  const mock = outerMock as unknown as TauriMock;
  mock.__isTauriMock = true;

  const originalMock = outerMock.mock;

  const registrationScript = interceptor.buildRegistrationScript(command);
  await runInterceptorScript<void>(browser, registrationScript);
  await syncBrowserPreloadMockRegister(browser, command, registrationScript);

  const applyCalls = (data: MockApplyData) => applyCallData(originalMock, command, 'browser-mode mock.update', data);

  mockBatchHooks.set(mock, { browser, accessor: { kind: 'browser', command }, applyCalls });

  mock.update = async () => {
    const onceVersions = snapshotBrowserPreloadOnceVersions(browser);
    const raw = await runInterceptorScript<unknown>(browser, interceptor.buildCallDataReadScript(command));
    const syncData = interceptor.parseCallData(raw);
    // Replace outer history wholesale so calls from a newly navigated page always
    // overwrite previous-page history even when both pages made the same number of calls.
    applyCalls({ ...syncData, reset: true });
    if (syncData.pendingOnceCount !== undefined) {
      await syncBrowserPreloadMockPruneOnce(browser, { [command]: syncData.pendingOnceCount }, onceVersions);
    }
    return mock;
  };

  mock.mockImplementation = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    const script = interceptor.buildSetImplementationScript(command, s);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'implementation');
    outerMockImplementation(implFn);
    return mock;
  };

  mock.mockImplementationOnce = async (implFn: AbstractFn) => {
    const s = interceptor.serializeHandler(implFn);
    const script = interceptor.buildSetImplementationScript(command, s, true);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'once');
    outerMockImplementationOnce(implFn);
    return mock;
  };

  mock.mockReturnValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockReturnValue', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'value');
    return mock;
  };

  mock.mockReturnValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockReturnValueOnce', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'once');
    return mock;
  };

  mock.mockResolvedValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockResolvedValue', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'value');
    return mock;
  };

  mock.mockResolvedValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockResolvedValueOnce', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'once');
    return mock;
  };

  mock.mockRejectedValue = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockRejectedValue', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'value');
    return mock;
  };

  mock.mockRejectedValueOnce = async (value: unknown) => {
    const script = interceptor.buildInnerSetterScript(command, 'mockRejectedValueOnce', value);
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'once');
    return mock;
  };

  mock.mockClear = async () => {
    await runInterceptorScript<void>(browser, interceptor.buildInnerInvocationScript(command, 'mockClear'));
    outerMockClear();
    return mock;
  };

  mock.mockReset = async () => {
    await runInterceptorScript<void>(browser, interceptor.buildInnerInvocationScript(command, 'mockReset'));
    await syncBrowserPreloadMockReset(browser, command);
    const currentName = outerMock.getMockName();
    const asyncMockClearFn = mock.mockClear;
    (mock as unknown as { mockClear: () => void }).mockClear = outerMockClear;
    try {
      outerMockClear();
      outerMockReset();
    } finally {
      mock.mockClear = asyncMockClearFn;
    }
    outerMock.mockName(currentName);
    return mock;
  };

  const storeKey = `tauri.${command}`;
  let ownsCommand = true;
  const isReplaced = () => mockStore.getMocks(browser).some(([key, stored]) => key === storeKey && stored !== mock);
  mock.mockRestore = async () => {
    // Commands are registered by name, so only the mock that owns the command may unregister it.
    if (!ownsCommand || isReplaced()) {
      return mock;
    }
    try {
      await runInterceptorScript<void>(browser, interceptor.buildUnregistrationScript(command));
      ownsCommand = false;
    } finally {
      outerMockClear();
      if (!isReplaced()) {
        mockStore.deleteMock(browser, storeKey);
        await syncBrowserPreloadMockUnregister(browser, command);
      }
    }
    return mock;
  };

  mock.mockReturnThis = async () => {
    const script = interceptor.buildInnerInvocationScript(command, 'mockReturnThis');
    await runInterceptorScript<void>(browser, script);
    await syncBrowserPreloadMockConfig(browser, command, script, 'returnThis');
    return mock;
  };

  mock.withImplementation = async <ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (tauri: TauriAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>> => {
    const script = interceptor.buildWithImplementationScript(
      command,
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

  return mock;
}
