import { describe, expect, it, vi } from 'vitest';

import { MockCleanup, type MockCleanupPhase, mockCleanupSteps, widestMockOp } from '../src/mockCleanup.js';

function setUp() {
  const phases: MockCleanupPhase[] = [];
  const cleanup = new MockCleanup(async (phase) => {
    phases.push(phase);
  });
  return { cleanup, phases };
}

describe('MockCleanup', () => {
  it.each(['beforeEach', 'setup'])(
    'should clean up state once, before the first %s, then clear calls',
    async (hook) => {
      const { cleanup, phases } = setUp();

      await cleanup.beforeHook(hook);
      await cleanup.beforeHook(hook);
      await cleanup.beforeTest();

      expect(phases).toEqual(['state', 'calls']);
    },
  );

  it('should do everything in beforeTest when the test has no beforeEach', async () => {
    const { cleanup, phases } = setUp();

    await cleanup.beforeHook('before');
    await cleanup.beforeHook('afterEach');
    await cleanup.beforeTest();

    expect(phases).toEqual(['all']);
  });

  it('should start again for each test', async () => {
    const { cleanup, phases } = setUp();

    for (let test = 0; test < 2; test++) {
      await cleanup.beforeHook('beforeEach');
      cleanup.afterHook(true, 'beforeEach');
      await cleanup.beforeTest();
      cleanup.afterTest();
    }

    expect(phases).toEqual(['state', 'calls', 'state', 'calls']);
  });

  it('should clean up what a failed beforeEach left, though its test never ran', async () => {
    const { cleanup, phases } = setUp();

    await cleanup.beforeHook('beforeEach');
    cleanup.afterHook(false, 'beforeEach');
    await cleanup.beforeHook('beforeEach');

    expect(phases).toEqual(['state', 'state']);
  });

  it('should keep the mocks of the current test when another kind of hook fails', async () => {
    const { cleanup, phases } = setUp();

    await cleanup.beforeHook('beforeEach');
    cleanup.afterHook(false, 'before');
    await cleanup.beforeTest();

    expect(phases).toEqual(['state', 'calls']);
  });

  it('should not repeat the state cleanup after it fails, as beforeEach mocks exist by then', async () => {
    const run = vi.fn<(phase: MockCleanupPhase) => Promise<void>>().mockRejectedValueOnce(new Error('app gone'));
    const cleanup = new MockCleanup(run);

    await expect(cleanup.beforeHook('beforeEach')).rejects.toThrow('app gone');
    await cleanup.beforeTest();

    expect(run.mock.calls).toEqual([['state'], ['calls']]);
  });
});

describe('mockCleanupSteps', () => {
  it('should clear calls before the test for any of the options', () => {
    expect(mockCleanupSteps('calls')).toEqual([
      { options: ['clearMocks', 'resetMocks', 'restoreMocks'], command: 'clearAllMocks', op: 'mockClear' },
    ]);
  });
});

describe('widestMockOp', () => {
  it.each([
    [{ clearMocks: true }, 'state', undefined],
    [{ clearMocks: true, resetMocks: true }, 'state', 'mockReset'],
    [{ resetMocks: true, restoreMocks: true }, 'state', 'mockRestore'],
    [{ restoreMocks: true }, 'calls', 'mockClear'],
    [{ clearMocks: true, resetMocks: true, restoreMocks: true }, 'all', 'mockRestore'],
    [{}, 'all', undefined],
  ] as const)('should pick the op for %o in the %s phase', (options, phase, op) => {
    expect(widestMockOp(options, phase)).toBe(op);
  });
});
