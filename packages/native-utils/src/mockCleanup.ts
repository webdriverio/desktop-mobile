import type { MockLifecycleConfig } from '@wdio/native-types';

import type { MockLifecycleOp } from './mockLifecycle.js';

/**
 * - `state`: before the test's first `beforeEach`, reset and restore what earlier tests left
 * - `calls`: before the test, clear the calls made during its `beforeEach` hooks
 * - `all`: before a test with no `beforeEach`, do everything at once
 */
export type MockCleanupPhase = 'state' | 'calls' | 'all';

type MockOption = keyof MockLifecycleConfig;

interface MockCleanupStep {
  options: readonly MockOption[];
  command: 'clearAllMocks' | 'resetAllMocks' | 'restoreAllMocks';
  op: MockLifecycleOp;
}

const CLEAR: MockCleanupStep = { options: ['clearMocks'], command: 'clearAllMocks', op: 'mockClear' };
const RESET: MockCleanupStep = { options: ['resetMocks'], command: 'resetAllMocks', op: 'mockReset' };
const RESTORE: MockCleanupStep = { options: ['restoreMocks'], command: 'restoreAllMocks', op: 'mockRestore' };

const STEPS: Record<MockCleanupPhase, readonly MockCleanupStep[]> = {
  state: [RESET, RESTORE],
  calls: [{ ...CLEAR, options: ['clearMocks', 'resetMocks', 'restoreMocks'] }],
  all: [CLEAR, RESET, RESTORE],
};

/** The bulk ops to run in `phase`, each for the mocks whose service options set any of the step's `options`. */
export function mockCleanupSteps(phase: MockCleanupPhase): readonly MockCleanupStep[] {
  return STEPS[phase];
}

/** The one op that covers every option set: restoring also resets, and resetting also clears. */
export function widestMockOp(options: MockLifecycleConfig, phase: MockCleanupPhase): MockLifecycleOp | undefined {
  return STEPS[phase].filter((step) => step.options.some((option) => options[option])).at(-1)?.op;
}

// Mocha's `tdd` interface calls it `setup`.
const isBeforeEach = (hookName?: string) => hookName === 'beforeEach' || hookName === 'setup';

/**
 * Runs a service's mock options once per test, early enough to keep the mocks its `beforeEach` hooks create.
 * The service forwards the WebdriverIO hook of the same name to each method.
 */
export class MockCleanup {
  private stateCleaned = false;
  private readonly run: (phase: MockCleanupPhase) => Promise<void>;

  constructor(run: (phase: MockCleanupPhase) => Promise<void>) {
    this.run = run;
  }

  async beforeHook(hookName?: string): Promise<void> {
    if (isBeforeEach(hookName) && !this.stateCleaned) {
      this.stateCleaned = true;
      await this.run('state');
    }
  }

  /** After a failed or skipped `beforeEach` the test doesn't run, so `afterTest` can't start the next cleanup. */
  afterHook(passed: boolean, hookName?: string): void {
    if (isBeforeEach(hookName) && !passed) {
      this.stateCleaned = false;
    }
  }

  async beforeTest(): Promise<void> {
    await this.run(this.stateCleaned ? 'calls' : 'all');
  }

  afterTest(): void {
    this.stateCleaned = false;
  }
}
