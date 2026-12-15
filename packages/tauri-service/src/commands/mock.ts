import { instanceFailuresError, requireInstance, settleOnEach } from '@wdio/native-core';
import { createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { TauriMock } from '@wdio/native-types';
import {
  createLogger,
  isMultiremote,
  type MockLifecycleOp,
  runBulkMockOp,
  targetMatcher,
  targetPattern,
} from '@wdio/native-utils';
import { createMock, isBrowserMode, registerNativeMockAgain } from '../mock.js';
import mockStore from '../mockStore.js';

const log = createLogger('tauri-service', 'mock');
const interceptor = createIpcInterceptor('tauri');
const SPY_CHECK_SCRIPT = `return typeof window.__wdio_spy__?.fn === 'function'`;
const pendingRegistrations = new WeakMap<WebdriverIO.Browser, Map<string, Promise<TauriMock>>>();

interface TauriServiceContext {
  browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
}

function getMockBrowser(context: TauriServiceContext | undefined): WebdriverIO.Browser | undefined {
  if (
    context?.browser &&
    !isMultiremote(context.browser) &&
    context.browser.tauri &&
    typeof context.browser.tauri.execute === 'function'
  ) {
    return context.browser as WebdriverIO.Browser;
  }
  if (
    globalThis.browser &&
    (globalThis.browser as WebdriverIO.Browser).tauri &&
    typeof (globalThis.browser as WebdriverIO.Browser).tauri.execute === 'function'
  ) {
    return globalThis.browser as WebdriverIO.Browser;
  }
  if (globalThis.browser && !isMultiremote(globalThis.browser)) {
    return globalThis.browser as WebdriverIO.Browser;
  }
  if (context?.browser && !isMultiremote(context.browser)) {
    return context.browser as WebdriverIO.Browser;
  }
  return globalThis.browser as WebdriverIO.Browser | undefined;
}

async function ensureBrowserModeMockRegistered(
  browserContext: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  command: string,
): Promise<void> {
  const checkScript = `return (${interceptor.buildRegistrationCheckScript(command)})()`;
  const registerScript = `return (${interceptor.buildRegistrationScript(command)})()`;
  const registerIfMissing = async (browser: WebdriverIO.Browser) => {
    if (await browser.execute(checkScript)) {
      return;
    }
    if (!(await browser.execute(SPY_CHECK_SCRIPT))) {
      throw new Error(
        `browser.tauri.mock("${command}"): the page was reloaded outside browser.url(), which removed the service's mock setup. ` +
          'Load the page with browser.url(), then call mock() again.',
      );
    }
    await browser.execute(registerScript);
  };

  if (isMultiremote(browserContext)) {
    const { failures } = await settleOnEach(
      browserContext.instances.map((name) => ({ name })),
      ({ name }) => registerIfMissing(requireInstance(browserContext, name)),
    );
    if (failures.length > 0) {
      throw instanceFailuresError('mock', failures);
    }
    return;
  }

  await registerIfMissing(browserContext as WebdriverIO.Browser);
}

async function registerAgainAndReset(
  browserContext: WebdriverIO.Browser,
  existing: TauriMock,
  command: string,
): Promise<void> {
  try {
    if (isBrowserMode(browserContext)) {
      await ensureBrowserModeMockRegistered(browserContext, command);
    } else {
      await registerNativeMockAgain(existing);
    }
  } catch (error) {
    // Instances that did register hold a fresh in-page mock, so reset the test side to match
    try {
      await existing.mockReset();
    } catch (resetError) {
      log.debug(`[${command}] Reset after a failed registration also failed:`, resetError);
    }
    throw error;
  }
  await existing.mockReset();
}

export async function mock(this: TauriServiceContext | undefined, command: string): Promise<TauriMock> {
  const browserContext = getMockBrowser(this);
  if (!browserContext) {
    throw new Error('mock requires a valid browser context');
  }

  const pending = pendingRegistrations.get(browserContext)?.get(command);
  if (pending) {
    return pending;
  }

  const mockId = `tauri.${command}`;
  const findMock = () => mockStore.getMocks(browserContext).find(([id]) => id === mockId)?.[1];
  const existing = findMock();
  if (existing) {
    let inflight = pendingRegistrations.get(browserContext);
    if (!inflight) {
      inflight = new Map();
      pendingRegistrations.set(browserContext, inflight);
    }
    const run = (async (): Promise<TauriMock> => {
      await registerAgainAndReset(browserContext, existing, command);
      // A mock whose window has closed drops itself from the store, so make a fresh one
      if (findMock() === existing) {
        return existing;
      }
      const freshMock = await createMock(command, browserContext);
      mockStore.setMock(browserContext, freshMock);
      return freshMock;
    })();
    const registration: Promise<TauriMock> = run.finally(() => {
      if (inflight.get(command) === registration) {
        inflight.delete(command);
      }
    });
    inflight.set(command, registration);
    return registration;
  }

  const newMock = await createMock(command, browserContext);
  mockStore.setMock(browserContext, newMock);
  return newMock;
}

type BulkCommand = 'clearAllMocks' | 'resetAllMocks' | 'restoreAllMocks';
// `pattern` is a RegExp source, because only JSON reaches the app. An empty string matches every mock.
type BulkAppCall = (browser: WebdriverIO.Browser, pattern: string) => Promise<unknown>;

export interface MockTarget {
  name?: string;
  caps?: WebdriverIO.Capabilities;
  // Resolved when the op runs, so an instance that can't be found fails on its own
  resolve: () => { owner: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser; app?: WebdriverIO.Browser };
}

// A multiremote root covers every instance's mocks, then the mocks created on the root itself.
// The root has no app of its own, so its mocks skip the in-app bulk call.
export function getMockTargets(
  browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  capabilities?: unknown,
): MockTarget[] {
  if (!isMultiremote(browser)) {
    return [{ resolve: () => ({ owner: browser, app: browser }) }];
  }
  const entries = capabilities as Record<string, { capabilities?: WebdriverIO.Capabilities } | undefined> | undefined;
  return [
    ...browser.instances.map((name) => ({
      name,
      caps: entries?.[name]?.capabilities,
      resolve: () => {
        const instance = requireInstance(browser, name);
        return { owner: instance, app: instance };
      },
    })),
    { name: 'the multiremote root', resolve: () => ({ owner: browser }) },
  ];
}

export async function runOnMockTargets(
  commandName: BulkCommand,
  targets: Array<MockTarget & { target?: string }>,
): Promise<void> {
  const { op, bulkAppCall } = BULK_COMMANDS[commandName];
  const runOn = async ({ resolve, target }: MockTarget & { target?: string }) => {
    const { owner, app } = resolve();
    const mocks = mockStore.getMocks(owner);
    const pattern = target ? targetPattern(target).source : '';
    const count = await runBulkMockOp(mocks, op, {
      matches: targetMatcher(target, 'tauri'),
      bulkAppCall: app && bulkAppCall ? () => bulkAppCall(app, pattern) : undefined,
    });
    log.debug(`${commandName}: ${op} ran on ${count} of ${mocks.length} mocks${target ? ` (target: ${target})` : ''}`);
  };

  const { failures } = await settleOnEach(targets, runOn);
  if (failures.length === 0) {
    return;
  }
  // A single session has no instance name to add
  if (failures.length === 1 && failures[0].name === undefined) {
    throw failures[0].error;
  }
  throw instanceFailuresError(commandName, failures);
}

async function runOnMocks(
  commandName: BulkCommand,
  context: TauriServiceContext | undefined,
  target: string | undefined,
): Promise<void> {
  const browserContext = context?.browser || globalThis.browser;
  if (!browserContext) {
    throw new Error(`${commandName} requires a valid browser context`);
  }
  const targets = getMockTargets(browserContext);
  await runOnMockTargets(
    commandName,
    targets.map((mockTarget) => ({ ...mockTarget, target })),
  );
}

export async function clearAllMocks(this: TauriServiceContext | undefined, target?: string): Promise<void> {
  await runOnMocks('clearAllMocks', this, target);
}

export async function resetAllMocks(this: TauriServiceContext | undefined, target?: string): Promise<void> {
  await runOnMocks('resetAllMocks', this, target);
}

export async function restoreAllMocks(this: TauriServiceContext | undefined, target?: string): Promise<void> {
  await runOnMocks('restoreAllMocks', this, target);
}

interface InAppMocks {
  __wdio_mocks__?: Record<string, { mockReset?: () => void } | undefined>;
}

function resetMocksInApp(browser: WebdriverIO.Browser, pattern: string): Promise<unknown> {
  return browser.execute<void, [string]>((source) => {
    // @ts-expect-error - window exists in browser context
    const mocks = (window as InAppMocks).__wdio_mocks__;
    if (mocks) {
      const matcher = source ? new RegExp(source) : undefined;
      for (const [commandName, mock] of Object.entries(mocks)) {
        if (!matcher || matcher.test(commandName)) {
          if (mock && typeof mock.mockReset === 'function') {
            mock.mockReset();
          }
        }
      }
    }
  }, pattern);
}

function restoreMocksInApp(browser: WebdriverIO.Browser, pattern: string): Promise<unknown> {
  return browser.execute<void, [string]>((source) => {
    // @ts-expect-error - window exists in browser context
    const app = window as InAppMocks;
    if (app.__wdio_mocks__) {
      if (!source) {
        app.__wdio_mocks__ = {};
      } else {
        const matcher = new RegExp(source);
        for (const commandName of Object.keys(app.__wdio_mocks__)) {
          if (matcher.test(commandName)) {
            delete app.__wdio_mocks__[commandName];
          }
        }
      }
    }
  }, pattern);
}

const BULK_COMMANDS: Record<BulkCommand, { op: MockLifecycleOp; bulkAppCall?: BulkAppCall }> = {
  clearAllMocks: { op: 'mockClear' },
  resetAllMocks: { op: 'mockReset', bulkAppCall: resetMocksInApp },
  restoreAllMocks: { op: 'mockRestore', bulkAppCall: restoreMocksInApp },
};

export function isMockFunction(fn: unknown): fn is import('@wdio/native-types').TauriMockInstance {
  return (
    typeof fn === 'function' && '__isTauriMock' in fn && (fn as unknown as { __isTauriMock: boolean }).__isTauriMock
  );
}
