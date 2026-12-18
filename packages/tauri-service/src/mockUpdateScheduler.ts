import { snapshotBrowserPreloadOnceVersions, syncBrowserPreloadMockPruneOnce } from '@wdio/native-core';
import { type BatchCallDataTarget, createIpcInterceptor } from '@wdio/native-spy/interceptor';
import type { TauriExecuteOptions, TauriMock } from '@wdio/native-types';
import { createLogger, isMultiremote } from '@wdio/native-utils';
import { execute } from './commands/execute.js';
import {
  getMockBatchHooks,
  isWindowNotFoundError,
  type MockBatchHooks,
  markMockWindowClosed,
  runInterceptorScript,
} from './mock.js';
import mockStore from './mockStore.js';

const log = createLogger('tauri-service', 'service');
const browserInterceptor = createIpcInterceptor('tauri');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const mockUpdateSchedulers = new WeakMap<WebdriverIO.Browser, MockUpdateScheduler>();

// Callers that arrive while a batch runs share the next one. An app's lanes run one at a time whatever the runner's
// platform, as the app may be on Windows, where its windows share one WebView2 process. A failed read throws rather
// than leave mock.calls empty, which is harder to diagnose.
class MockUpdateScheduler {
  #browser: WebdriverIO.Browser;
  #running: Promise<void> | undefined;
  #queued: Promise<void> | undefined;

  constructor(browser: WebdriverIO.Browser) {
    this.#browser = browser;
  }

  schedule(): Promise<void> {
    if (!this.#running) {
      const p = this.#wrapRun(this.#runOnce());
      this.#running = p;
      return p;
    }
    if (!this.#queued) {
      this.#queued = this.#running.catch(() => undefined).then(() => this.#runOnce());
    }
    return this.#queued;
  }

  // The queued batch takes the running slot in the same callback that frees it, so no third batch can start between.
  #wrapRun(run: Promise<void>): Promise<void> {
    let wrapped!: Promise<void>;
    wrapped = run.finally(() => {
      if (this.#running !== wrapped) {
        return;
      }
      if (this.#queued) {
        const promoted = this.#queued;
        this.#queued = undefined;
        // Nothing awaits this wrapper, so catch it to avoid an unhandled rejection; callers see the error on `promoted`.
        const nextRunning = this.#wrapRun(promoted);
        nextRunning.catch(() => undefined);
        this.#running = nextRunning;
      } else {
        this.#running = undefined;
      }
    });
    return wrapped;
  }

  async #runOnce(): Promise<void> {
    const mocks = getMocksInScope(this.#browser);
    if (mocks.length === 0) {
      return;
    }

    const lanesByApp = new Map<WebdriverIO.Browser | undefined, UpdateLane[]>();
    for (const lane of buildUpdateLanes(mocks)) {
      const app = lane.browser && !isMultiremote(lane.browser) ? lane.browser : undefined;
      lanesByApp.set(app, [...(lanesByApp.get(app) ?? []), lane]);
    }
    const appLanes = [...lanesByApp].filter(([app]) => app !== undefined).map(([, lanes]) => lanes);
    const errors = (await Promise.all(appLanes.map(runLanesInTurn))).flat();
    // A multiremote root's mocks read from every instance's app, and a mock without batch hooks could be in any of
    // them, so these run after the apps' lanes.
    errors.push(...(await runLanesInTurn(lanesByApp.get(undefined) ?? [])));
    if (errors.length > 0) {
      throw new AggregateError(
        errors.map((e) => e.error),
        `Mock updates failed for: ${errors.map((e) => e.label).join(', ')}`,
      );
    }
  }
}

interface BatchMockEntry {
  mockId: string;
  mock: TauriMock;
  accessor: MockBatchHooks['accessor'];
  applyCalls: MockBatchHooks['applyCalls'];
}

interface WindowBatchLane {
  kind: 'native' | 'browser';
  browser: WebdriverIO.Browser;
  windowLabel?: string;
  entries: BatchMockEntry[];
}

interface UpdateLane {
  label: string;
  // Undefined for a mock without batch hooks
  browser?: WebdriverIO.Browser;
  run: () => Promise<void>;
}

// A window's read succeeded but some of its mocks' data didn't serialize; the others were applied.
class MockSliceErrors extends Error {
  constructor(readonly failures: Array<{ mockId: string; error: Error }>) {
    super(failures.map(({ error }) => error.message).join('; '));
  }
}

async function runLanesInTurn(lanes: UpdateLane[]): Promise<Array<{ label: string; error: unknown }>> {
  const errors: Array<{ label: string; error: unknown }> = [];
  for (const lane of lanes) {
    try {
      await tryUpdateLane(lane);
    } catch (error) {
      if (error instanceof MockSliceErrors) {
        errors.push(...error.failures.map(({ mockId, error: sliceError }) => ({ label: mockId, error: sliceError })));
      } else {
        errors.push({ label: lane.label, error });
      }
    }
  }
  return errors;
}

async function tryUpdateLane(lane: UpdateLane): Promise<void> {
  try {
    await lane.run();
  } catch (firstError) {
    log.debug(`Mock update failed for ${lane.label}, retrying in 50ms:`, firstError);
    await sleep(50);
    await lane.run();
  }
}

function buildBatchTargets(entries: BatchMockEntry[]): BatchCallDataTarget[] {
  return entries.map(({ mock: m, accessor }) => {
    const calls = m.mock?.calls;
    if (!Array.isArray(calls)) {
      return { name: accessor.command };
    }
    const since = calls.length;
    const order = m.mock.invocationCallOrder;
    const lastCallOrder = since > 0 && Array.isArray(order) && order.length >= since ? order[since - 1] : undefined;
    return {
      name: accessor.command,
      since,
      ...(lastCallOrder !== undefined ? { lastCallOrder } : {}),
    };
  });
}

async function runBatchLane(lane: WindowBatchLane): Promise<void> {
  const targets = buildBatchTargets(lane.entries);
  const script = browserInterceptor.buildBatchCallDataReadScript(targets);
  const onceVersions = lane.kind === 'browser' ? snapshotBrowserPreloadOnceVersions(lane.browser) : undefined;

  let raw: unknown;
  if (lane.kind === 'browser') {
    raw = await runInterceptorScript<unknown>(lane.browser, script);
  } else {
    try {
      const executeOptions = { windowLabel: lane.windowLabel, __wdioOptions__: true } as TauriExecuteOptions;
      raw = await execute<unknown, [TauriExecuteOptions]>(lane.browser, script, executeOptions);
    } catch (error) {
      if (isWindowNotFoundError(error, lane.windowLabel)) {
        for (const { mockId, mock: m } of lane.entries) {
          markMockWindowClosed(m, lane.browser, mockId);
        }
        return;
      }
      throw error;
    }
  }

  const parsed = browserInterceptor.parseBatchCallData(raw);
  const failures: Array<{ mockId: string; error: Error }> = [];
  const pendingOnceCounts: Record<string, number> = {};
  for (const { mockId, accessor, applyCalls } of lane.entries) {
    const slice = Object.hasOwn(parsed, accessor.command)
      ? parsed[accessor.command]
      : { calls: [], results: [], invocationCallOrder: [] };
    if (slice.__error) {
      failures.push({ mockId, error: new Error(`Batch read failed for mock "${mockId}": ${slice.__error}`) });
      continue;
    }
    applyCalls(slice);
    if (lane.kind === 'browser' && slice.pendingOnceCount !== undefined) {
      pendingOnceCounts[accessor.command] = slice.pendingOnceCount;
    }
  }
  if (lane.kind === 'browser' && Object.keys(pendingOnceCounts).length > 0) {
    await syncBrowserPreloadMockPruneOnce(lane.browser, pendingOnceCounts, onceVersions);
  }
  if (failures.length > 0) {
    throw new MockSliceErrors(failures);
  }
}

function buildUpdateLanes(mocks: Array<[string, TauriMock]>): UpdateLane[] {
  const groupsByBrowser = new Map<WebdriverIO.Browser, Map<string, WindowBatchLane>>();
  const lanes: UpdateLane[] = [];

  for (const [mockId, mockInstance] of mocks) {
    const hooks = getMockBatchHooks(mockInstance);
    if (hooks) {
      const { accessor, applyCalls, browser: targetBrowser } = hooks;
      const windowLabel = accessor.kind === 'native' ? accessor.windowLabel : undefined;
      let groupKey: string;
      if (accessor.kind === 'browser') {
        groupKey = 'browser';
      } else if (windowLabel === undefined) {
        groupKey = 'native:';
      } else {
        groupKey = `native:w:${windowLabel}`;
      }

      let browserGroups = groupsByBrowser.get(targetBrowser);
      if (!browserGroups) {
        browserGroups = new Map();
        groupsByBrowser.set(targetBrowser, browserGroups);
      }
      let batchLane = browserGroups.get(groupKey);
      if (!batchLane) {
        batchLane = {
          kind: accessor.kind,
          browser: targetBrowser,
          windowLabel,
          entries: [],
        };
        browserGroups.set(groupKey, batchLane);
        const laneRef = batchLane;
        lanes.push({
          get label() {
            return laneRef.entries.map((entry) => entry.mockId).join(', ');
          },
          browser: targetBrowser,
          run: () => runBatchLane(laneRef),
        });
      }
      batchLane.entries.push({ mockId, mock: mockInstance, accessor, applyCalls });
    } else {
      lanes.push({
        label: mockId,
        run: async () => {
          await mockInstance.update();
        },
      });
    }
  }

  return lanes;
}

// A multiremote root's commands fan out to every instance, so it sees every instance's mocks
export function getMocksInScope(browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser): [string, TauriMock][] {
  return isMultiremote(browser) ? mockStore.getAllMocks() : mockStore.getMocks(browser);
}

export function getMockUpdateScheduler(browser: WebdriverIO.Browser): MockUpdateScheduler {
  let scheduler = mockUpdateSchedulers.get(browser);
  if (!scheduler) {
    scheduler = new MockUpdateScheduler(browser);
    mockUpdateSchedulers.set(browser, scheduler);
  }
  return scheduler;
}
