#!/usr/bin/env node

// Moves `uses:` pins to their newest tags, which closes Dependabot's github-actions PRs.
// Skips releasekit (update:releasekit owns it). A commit pin moves only when its trailing `# vX.Y.Z` comment names the tag it was pinned from.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const RELEASEKIT_REPO = 'goosewobbler/releasekit';
const SHA_RE = /^[0-9a-f]{40}$/i;
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)$/;
const MAJOR_RE = /^v?(\d+)$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export interface ActionUse {
  repo: string;
  subpath: string;
  version: string;
}

export interface PinChange {
  label: string;
  from: string;
  to: string;
  major: boolean;
}

export function parseActionUse(token: string): ActionUse | undefined {
  const at = token.lastIndexOf('@');
  if (at <= 0) {
    return;
  }
  const name = token.slice(0, at);
  if (name.startsWith('.') || name.startsWith('docker://')) {
    return;
  }
  const parts = name.split('/');
  if (parts.length < 2 || !REPO_RE.test(`${parts[0]}/${parts[1]}`)) {
    return;
  }
  return { repo: `${parts[0]}/${parts[1]}`, subpath: parts.slice(2).join('/'), version: token.slice(at + 1) };
}

export function formatActionUse(action: ActionUse, version: string): string {
  return `${action.repo}${action.subpath ? `/${action.subpath}` : ''}@${version}`;
}

export function parseLsRemoteTags(output: string): string[] {
  return [...parseLsRemoteTagShas(output).keys()];
}

// An annotated tag lists its commit on a peeled `^{}` line, and that commit is what a `uses:` pin needs.
export function parseLsRemoteTagShas(output: string): Map<string, string> {
  const shas = new Map<string, string>();
  for (const line of output.split('\n')) {
    const [sha, ref] = line.split('\t');
    if (!sha || !ref?.startsWith('refs/tags/')) {
      continue;
    }
    const peeled = ref.endsWith('^{}');
    const tag = ref.slice('refs/tags/'.length, peeled ? -3 : undefined);
    if (peeled || !shas.has(tag)) {
      shas.set(tag, sha);
    }
  }
  return shas;
}

type VersionKey = [number, number, number];

function semverKey(name: string): VersionKey | undefined {
  const match = name.match(SEMVER_RE);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}

function majorKey(name: string): VersionKey | undefined {
  const match = name.match(MAJOR_RE);
  return match ? [Number(match[1]), 0, 0] : undefined;
}

function compareKeys(a: VersionKey, b: VersionKey): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// Only newer tags with the pin's v prefix (or lack of one) count, so a stray date tag can't win and a pin never moves back.
function newerTag(
  current: string,
  tags: string[],
  keyOf: (name: string) => VersionKey | undefined,
): string | undefined {
  const prefixed = current.startsWith('v');
  let best = keyOf(current);
  if (!best) {
    return;
  }
  let newer: string | undefined;
  for (const tag of tags) {
    const key = tag.startsWith('v') === prefixed ? keyOf(tag) : undefined;
    if (key && compareKeys(key, best) > 0) {
      best = key;
      newer = tag;
    }
  }
  return newer;
}

export function nextPin(version: string, tags: string[]): string | undefined {
  if (MAJOR_RE.test(version)) {
    return newerTag(version, tags, majorKey);
  }
  if (SEMVER_RE.test(version)) {
    return newerTag(version, tags, semverKey);
  }
  return undefined;
}

const PIN_COMMENT_RE = /^(\s*#\s*)(v?\d+(?:\.\d+\.\d+)?)(\s.*)?$/;

export function planLine(
  line: string,
  tagsFor: (repo: string) => string[],
  shaFor?: (repo: string, tag: string) => string | undefined,
): { line: string; change?: PinChange } {
  if (line.trimStart().startsWith('#')) {
    return { line };
  }
  const match = line.match(/^(\s*-?\s*)uses:\s*(\S+)(.*)$/);
  if (!match) {
    return { line };
  }
  const quote = match[2].length > 1 && (match[2].startsWith('"') || match[2].startsWith("'")) ? match[2][0] : '';
  const token = quote && match[2].endsWith(quote) ? match[2].slice(1, -1) : match[2];
  const action = parseActionUse(token);
  if (!action || action.repo === RELEASEKIT_REPO) {
    return { line };
  }
  const label = action.subpath ? `${action.repo}/${action.subpath}` : action.repo;
  if (SHA_RE.test(action.version)) {
    const comment = match[3].match(PIN_COMMENT_RE);
    const next = comment && shaFor ? nextPin(comment[2], tagsFor(action.repo)) : undefined;
    const sha = next ? shaFor?.(action.repo, next) : undefined;
    if (!comment || !next || !sha) {
      return { line };
    }
    return {
      line: `${match[1]}uses: ${quote}${formatActionUse(action, sha)}${quote}${comment[1]}${next}${comment[3] ?? ''}`,
      change: { label, from: comment[2], to: next, major: majorOf(comment[2]) !== majorOf(next) },
    };
  }
  const next = nextPin(action.version, tagsFor(action.repo));
  if (!next) {
    return { line };
  }
  return {
    line: `${match[1]}uses: ${quote}${formatActionUse(action, next)}${quote}${match[3]}`,
    change: { label, from: action.version, to: next, major: majorOf(action.version) !== majorOf(next) },
  };
}

function majorOf(version: string): number | undefined {
  const match = version.match(/v?(\d+)/);
  return match ? Number(match[1]) : undefined;
}

export function updateSource(
  content: string,
  tagsFor: (repo: string) => string[],
  shaFor?: (repo: string, tag: string) => string | undefined,
): { content: string; changes: PinChange[] } {
  const changes: PinChange[] = [];
  const lines = content.split('\n').map((line) => {
    const planned = planLine(line, tagsFor, shaFor);
    if (planned.change) {
      changes.push(planned.change);
    }
    return planned.line;
  });
  return { content: lines.join('\n'), changes };
}

export function isUpdateTarget(rel: string): boolean {
  const base = rel.split('/').at(-1) ?? '';
  if (base === 'CHANGELOG.md') {
    return false;
  }
  return base.endsWith('.md') || (rel.startsWith('.github/') && /\.ya?ml$/.test(base));
}

// Tracked files only, so ignored worktrees and untracked notes are never rewritten.
export function filesToUpdate(repoRoot: string): string[] {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, encoding: 'utf8' });
  return tracked
    .split('\0')
    .filter((rel) => rel && isUpdateTarget(rel))
    .map((rel) => join(repoRoot, rel));
}

export function summarize(changes: PinChange[]): string[] {
  const grouped = new Map<string, { count: number; major: boolean }>();
  for (const change of changes) {
    const key = `${change.label} ${change.from} → ${change.to}`;
    const entry = grouped.get(key) ?? { count: 0, major: false };
    entry.count += 1;
    entry.major ||= change.major;
    grouped.set(key, entry);
  }
  return [...grouped].map(([key, entry]) => `${key}${entry.major ? ' (major)' : ''} (${entry.count})`);
}

function fetchTagShas(repo: string): Map<string, string> {
  const output = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}.git`], {
    encoding: 'utf8',
  });
  return parseLsRemoteTagShas(output);
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const cache = new Map<string, Map<string, string>>();
  const shasFor = (repo: string) => {
    const cached = cache.get(repo);
    if (cached) {
      return cached;
    }
    const shas = fetchTagShas(repo);
    cache.set(repo, shas);
    return shas;
  };
  const tagsFor = (repo: string) => [...shasFor(repo).keys()];
  const shaFor = (repo: string, tag: string) => shasFor(repo).get(tag);

  const changes: PinChange[] = [];
  for (const file of filesToUpdate(root)) {
    const updated = updateSource(readFileSync(file, 'utf8'), tagsFor, shaFor);
    if (updated.changes.length === 0) {
      continue;
    }
    changes.push(...updated.changes);
    if (!dryRun) {
      writeFileSync(file, updated.content);
    }
  }

  if (changes.length === 0) {
    console.log('Action pins are current.');
    return;
  }
  for (const line of summarize(changes)) {
    console.log(line);
  }
  if (dryRun) {
    console.log('Dry run; no files written.');
  }
}

if (import.meta.main) {
  main();
}
