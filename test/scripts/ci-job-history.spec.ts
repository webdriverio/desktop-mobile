import { describe, expect, it } from 'vitest';
import { formatHistory, type Job, withoutCopies } from '../../scripts/ci-job-history.ts';

function job(conclusion: string | null, overrides: Partial<Job> = {}): Job {
  return {
    id: 5,
    run_id: 9,
    run_attempt: 1,
    name: 'Unit [Linux]',
    head_branch: 'main',
    conclusion,
    started_at: '2026-12-28T10:00:00Z',
    completed_at: '2026-12-28T10:07:30Z',
    ...overrides,
  };
}

describe('withoutCopies', () => {
  it('should keep the first listing of a job that was not rerun', () => {
    const original = job('success');
    const copy = job('success', { id: 6, run_attempt: 2 });
    expect(withoutCopies([copy, original])).toEqual([original]);
  });

  it('should keep every result of a job that was rerun', () => {
    const jobs = [job('failure'), job('success', { id: 6, run_attempt: 2, started_at: '2026-12-28T11:00:00Z' })];
    expect(withoutCopies(jobs)).toEqual(jobs);
  });
});

describe('formatHistory', () => {
  it('should show how each job ended', () => {
    expect(formatHistory([job('failure', { run_attempt: 2 })], 0)).toBe(
      '2026-12-28  failure  7m  run 9 attempt 2  job 5  main  Unit [Linux]\n1 of 1 failed',
    );
  });

  it('should leave out skipped and unfinished jobs', () => {
    expect(formatHistory([job('success'), job('skipped'), job(null)], 0)).toMatch(/success.*\n0 of 1 failed$/);
  });

  it('should count timeouts as failures and leave out cancelled jobs', () => {
    const jobs = [job('success'), job('failure'), job('timed_out'), job('cancelled')];
    expect(formatHistory(jobs, 0)).toMatch(/\n2 of 3 failed \(1 cancelled not counted\)$/);
  });

  it('should give the count as a minimum when some runs could not be read', () => {
    expect(formatHistory([job('failure')], 2)).toMatch(/\nAt least 1 of 1 failed \(2 runs couldn't be read\)$/);
  });
});
