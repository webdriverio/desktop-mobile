import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { discoverServices } from '../../scripts/detect-changes.ts';
import { SERVICE_PARITY } from './service-parity.ts';

const REPO_ROOT = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, REPO_ROOT), 'utf8');

interface Job {
  needs?: string[];
  uses?: string;
  with?: Record<string, unknown>;
  strategy?: { matrix?: Record<string, unknown> };
}

const jobs = parse(read('.github/workflows/ci.yml')).jobs as Record<string, Job>;
const requiredJobs = (jobs['ci-status'].needs ?? []).map((name) => jobs[name]);
const browserModeWorkflow = read('.github/workflows/_ci-browser-mode.reusable.yml');

/** The run that picks up a spec, by the path rule every wdio.*.conf.ts follows. */
function testTypeOf(spec: string): string {
  const [, dir] = spec.split('/');
  if (dir === 'multiremote' || dir === 'standalone') {
    return dir;
  }
  return /^(window|deeplink)\b/.exec(basename(spec))?.[1] ?? 'standard';
}

function runsInRequiredJob(service: string, spec: string): boolean {
  if (spec.startsWith(`${service}-browser/`)) {
    return (
      requiredJobs.some((job) => job.uses?.endsWith('/_ci-browser-mode.reusable.yml')) &&
      new RegExp(`run: pnpm e2e:${service}-browser$`, 'm').test(browserModeWorkflow)
    );
  }
  const serviceJobs = requiredJobs.filter((job) => new RegExp(`/_ci-e2e-${service}[.-]`).test(job.uses ?? ''));
  // Electron's workflow has no test-type input: e2e/scripts/run-matrix.ts runs every type.
  if (service === 'electron') {
    return serviceJobs.length > 0;
  }
  return serviceJobs.some((job) => {
    const matrix = job.strategy?.matrix?.['test-type'];
    const testType = job.with?.['test-type'];
    // The other workflows default test-type to standard.
    if (testType === undefined) {
      return testTypeOf(spec) === 'standard';
    }
    return (Array.isArray(matrix) ? matrix : [testType]).includes(testTypeOf(spec));
  });
}

const specs = Object.entries(SERVICE_PARITY).flatMap(([service, features]) =>
  Object.entries(features).flatMap(([feature, coverage]) =>
    'specs' in coverage ? coverage.specs.map((spec) => ({ service, feature, spec })) : [],
  ),
);

describe('SERVICE_PARITY', () => {
  it('should cover every service', () => {
    expect(Object.keys(SERVICE_PARITY).sort()).toEqual(discoverServices(fileURLToPath(REPO_ROOT)));
  });

  it("should list only the service's own specs", () => {
    const offending = specs
      .filter(({ service, spec }) => ![service, `${service}-browser`].includes(spec.split('/')[0]))
      .map(({ service, feature, spec }) => `${service} ${feature}: ${spec}`);
    expect(offending).toEqual([]);
  });

  it('should list specs that exist', () => {
    const offending = specs
      .filter(({ spec }) => !existsSync(new URL(`e2e/test/${spec}`, REPO_ROOT)))
      .map(({ service, feature, spec }) => `${service} ${feature}: ${spec}`);
    expect(offending).toEqual([]);
  });

  it('should list specs that a required CI job runs', () => {
    const offending = specs
      .filter(({ service, spec }) => !runsInRequiredJob(service, spec))
      .map(({ service, feature, spec }) => `${service} ${feature}: ${spec}`);
    expect(offending).toEqual([]);
  });
});
