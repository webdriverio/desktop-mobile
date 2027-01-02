// Shows how a CI job ended in recent runs: node scripts/ci-job-history.ts '<job name>' [number of runs]

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const REPO = 'webdriverio/desktop-mobile';
const PARALLEL_REQUESTS = 8;
const ATTEMPTS = 3;

const exec = promisify(execFile);

export interface Job {
  id: number;
  run_id: number;
  run_attempt: number;
  name: string;
  head_branch: string;
  conclusion: string | null;
  started_at: string;
  completed_at: string;
}

// When only some jobs are rerun, GitHub lists the others again under the new attempt, with new ids.
export function withoutCopies(jobs: Job[]): Job[] {
  const originals = new Map<string, Job>();
  for (const job of jobs) {
    const key = `${job.run_id} ${job.started_at} ${job.name}`;
    const known = originals.get(key);
    if (!known || job.run_attempt < known.run_attempt) {
      originals.set(key, job);
    }
  }
  return [...originals.values()];
}

export function formatHistory(jobs: Job[], unreadRuns: number): string {
  const finished = jobs.filter(({ conclusion }) => conclusion && conclusion !== 'skipped');
  const rows = finished.map((job) => {
    const minutes = Math.floor((Date.parse(job.completed_at) - Date.parse(job.started_at)) / 60_000);
    return [
      job.started_at.slice(0, 10),
      job.conclusion,
      `${minutes}m`,
      `run ${job.run_id} attempt ${job.run_attempt}`,
      `job ${job.id}`,
      job.head_branch,
      job.name,
    ].join('  ');
  });

  const cancelled = finished.filter(({ conclusion }) => conclusion === 'cancelled').length;
  const failed = finished.filter(({ conclusion }) => conclusion === 'failure' || conclusion === 'timed_out').length;
  const atLeast = unreadRuns > 0 ? 'At least ' : '';
  const notes = [
    cancelled > 0 ? `${cancelled} cancelled not counted` : '',
    unreadRuns > 0 ? `${unreadRuns} runs couldn't be read` : '',
  ].filter(Boolean);
  const summary = `${atLeast}${failed} of ${finished.length - cancelled} failed${notes.length > 0 ? ` (${notes.join(', ')})` : ''}`;
  return [...rows, summary].join('\n');
}

async function gh(args: string[]): Promise<string> {
  const { stdout } = await exec('gh', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function fetchJobs(runId: string): Promise<Job[]> {
  // GitHub often answers 502 for runs with several attempts at 100 jobs a page.
  const path = `repos/${REPO}/actions/runs/${runId}/jobs?per_page=50&filter=all`;
  const lines = await gh(['api', path, '--paginate', '--jq', '.jobs[] | @json']);
  return lines
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

async function fetchJobsWithRetry(runId: string): Promise<Job[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchJobs(runId);
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw error;
      }
    }
  }
}

async function main(): Promise<void> {
  const [jobName, limit = '60'] = process.argv.slice(2);
  if (!jobName) {
    console.error("Usage: node scripts/ci-job-history.ts '<job name>' [number of runs]");
    process.exit(1);
  }

  const list = ['run', 'list', '-R', REPO, '--workflow', 'ci.yml', '--limit', limit];
  const runIds = (await gh([...list, '--json', 'databaseId', '--jq', '.[].databaseId'])).split('\n').filter(Boolean);
  const jobs: Job[] = [];
  let unreadRuns = 0;
  const queue = [...runIds];
  const worker = async () => {
    for (let runId = queue.shift(); runId; runId = queue.shift()) {
      try {
        jobs.push(...(await fetchJobsWithRetry(runId)));
      } catch {
        unreadRuns++;
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));

  const matching = withoutCopies(jobs).filter(({ name }) => name.includes(jobName));
  matching.sort((a, b) => b.started_at.localeCompare(a.started_at));
  console.log(formatHistory(matching, unreadRuns));
}

if (import.meta.main) {
  await main();
}
