#!/usr/bin/env node

// Moves `uses:` pins to their newest tags, which closes Dependabot's github-actions PRs.
// Skips releasekit (update:releasekit owns it). A commit pin moves only when its trailing `# vX.Y.Z` comment names the
// tag it was pinned from, and that tag still points at the pinned commit. Tags published within --cooldown-days
// (default 7) wait, and so do tags with no GitHub release. Releases are read with `gh api`.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const RELEASEKIT_REPO = 'goosewobbler/releasekit';
const SHA_RE = /^[0-9a-f]{40}$/i;
const MAJOR_RE = /^v?(\d+)$/;
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const DEFAULT_COOLDOWN_DAYS = 7;

export interface ActionUse {
  repo: string;
  subpath: string;
  version: string;
}

export interface PinChange {
  label: string;
  repo: string;
  from: string;
  to: string;
  fromSha?: string;
  toSha?: string;
  published?: Date;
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

const VERSION_RE = /^v?\d+(?:\.\d+){0,2}$/;

function versionKey(name: string): number[] | undefined {
  return VERSION_RE.test(name) ? name.replace(/^v/, '').split('.').map(Number) : undefined;
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return 0;
}

// Only tags in the pin's scheme count: the same v prefix (or lack of one) and number of parts. So a stray date tag
// can't win, a pin never moves back, and a major pin stays a major pin.
export function newerTags(version: string, tags: string[]): string[] {
  const current = versionKey(version);
  if (!current) {
    return [];
  }
  const scheme = (name: string) => `${name.startsWith('v')}${name.split('.').length}`;
  return tags
    .filter((tag) => scheme(tag) === scheme(version))
    .map((tag) => ({ tag, key: versionKey(tag) }))
    .filter((entry): entry is { tag: string; key: number[] } => !!entry.key && compareKeys(entry.key, current) > 0)
    .sort((a, b) => compareKeys(b.key, a.key))
    .map((entry) => entry.tag);
}

export function nextPin(version: string, tags: string[]): string | undefined {
  return newerTags(version, tags)[0];
}

const PIN_COMMENT_RE = /^(\s*#\s*)(v?\d+(?:\.\d+){0,2})(\s.*)?$/;

export interface Upstream {
  tags(repo: string): string[];
  sha(repo: string, tag: string): string | undefined;
  /** When a tag's commit was published upstream, or undefined when that can't be read. */
  publishedAt?(repo: string, tag: string, sha: string): Date | undefined;
}

export interface PlanOptions {
  now: Date;
  /** Tags published more recently than this are held back, since a compromised tag is usually caught within days. */
  cooldownDays: number;
}

export interface PlannedLine {
  line: string;
  change?: PinChange;
  warnings?: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

const formatDate = (date: Date) => date.toISOString().slice(0, 10);

// The newest candidate past the cooldown, with a warning for each newer one held back.
function pickTag(
  repo: string,
  candidates: string[],
  upstream: Upstream,
  options: PlanOptions | undefined,
): { tag?: string; sha?: string; published?: Date; warnings: string[] } {
  const warnings: string[] = [];
  for (const tag of candidates) {
    const sha = upstream.sha(repo, tag);
    if (!sha) {
      continue;
    }
    const published = upstream.publishedAt?.(repo, tag, sha);
    if (options && options.cooldownDays > 0) {
      if (!published) {
        warnings.push(
          `${repo} ${tag}: held, no GitHub release dates it (or gh couldn't read one); --cooldown-days=0 skips the check`,
        );
        continue;
      }
      if (options.now.getTime() - published.getTime() < options.cooldownDays * DAY_MS) {
        warnings.push(
          `${repo} ${tag}: held, published ${formatDate(published)}, within the ${options.cooldownDays}-day cooldown`,
        );
        continue;
      }
    }
    return { tag, sha, published, warnings };
  }
  return { warnings };
}

function withWarnings(planned: PlannedLine, warnings: string[]): PlannedLine {
  return warnings.length > 0 ? { ...planned, warnings } : planned;
}

function planCommitPin(
  line: string,
  match: RegExpMatchArray,
  quote: string,
  action: ActionUse,
  label: string,
  upstream: Upstream,
  options: PlanOptions | undefined,
): PlannedLine {
  const pinned = action.version.toLowerCase();
  const comment = match[3].match(PIN_COMMENT_RE);
  if (!comment) {
    return withWarnings({ line }, [`${label}@${pinned}: no version comment names its tag, so it can't be updated`]);
  }
  const version = comment[2];
  const tagged = upstream.sha(action.repo, version)?.toLowerCase();
  const floating = MAJOR_RE.test(version);
  if (!floating && !tagged) {
    return withWarnings({ line }, [`${label} ${version}: the tag no longer exists upstream`]);
  }
  if (!floating && tagged !== pinned) {
    return withWarnings({ line }, [
      `${label} ${version}: the tag now points to ${tagged}, not the pinned ${pinned}. A moved release tag can mean a compromised repo, so check it before updating`,
    ]);
  }
  const candidates = newerTags(version, upstream.tags(action.repo));
  // A major tag such as v4 moves with each release in that major.
  if (floating && tagged && tagged !== pinned) {
    candidates.push(version);
  }
  const picked = pickTag(action.repo, candidates, upstream, options);
  if (!picked.tag || !picked.sha) {
    return withWarnings({ line }, picked.warnings);
  }
  return withWarnings(
    {
      line: `${match[1]}uses: ${quote}${formatActionUse(action, picked.sha)}${quote}${comment[1]}${picked.tag}${comment[3] ?? ''}`,
      change: {
        label,
        repo: action.repo,
        from: version,
        to: picked.tag,
        fromSha: pinned,
        toSha: picked.sha,
        published: picked.published,
        major: majorOf(version) !== majorOf(picked.tag),
      },
    },
    picked.warnings,
  );
}

export function planLine(line: string, upstream: Upstream, options?: PlanOptions): PlannedLine {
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
    return planCommitPin(line, match, quote, action, label, upstream, options);
  }
  const picked = pickTag(action.repo, newerTags(action.version, upstream.tags(action.repo)), upstream, options);
  if (!picked.tag) {
    return withWarnings({ line }, picked.warnings);
  }
  return withWarnings(
    {
      line: `${match[1]}uses: ${quote}${formatActionUse(action, picked.tag)}${quote}${match[3]}`,
      change: {
        label,
        repo: action.repo,
        from: action.version,
        to: picked.tag,
        published: picked.published,
        major: majorOf(action.version) !== majorOf(picked.tag),
      },
    },
    picked.warnings,
  );
}

function majorOf(version: string): number | undefined {
  const match = version.match(/v?(\d+)/);
  return match ? Number(match[1]) : undefined;
}

export function updateSource(
  content: string,
  upstream: Upstream,
  options?: PlanOptions,
): { content: string; changes: PinChange[]; warnings: string[] } {
  const changes: PinChange[] = [];
  const warnings: string[] = [];
  const lines = content.split('\n').map((line) => {
    const planned = planLine(line, upstream, options);
    if (planned.change) {
      changes.push(planned.change);
    }
    warnings.push(...(planned.warnings ?? []));
    return planned.line;
  });
  return { content: lines.join('\n'), changes, warnings };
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

// A commit pin's line links the upstream diff between the two commits, so each new SHA can be checked.
export function summarize(changes: PinChange[]): string[] {
  const grouped = new Map<string, { change: PinChange; count: number }>();
  for (const change of changes) {
    const key = `${change.label} ${change.from} ${change.fromSha} ${change.to} ${change.toSha}`;
    const entry = grouped.get(key) ?? { change, count: 0 };
    entry.count += 1;
    grouped.set(key, entry);
  }
  return [...grouped.values()].flatMap(({ change, count }) => {
    const published = change.published ? `, published ${formatDate(change.published)}` : '';
    const line = `${change.label} ${change.from} → ${change.to}${change.major ? ' (major)' : ''}${published} (${count})`;
    return change.fromSha && change.toSha
      ? [line, `  https://github.com/${change.repo}/compare/${change.fromSha}...${change.toSha}`]
      : [line];
  });
}

function fetchTagShas(repo: string): Map<string, string> {
  const output = execFileSync('git', ['ls-remote', '--tags', `https://github.com/${repo}.git`], {
    encoding: 'utf8',
  });
  return parseLsRemoteTagShas(output);
}

function ghApi(path: string, jq: string): string | undefined {
  try {
    const output = execFileSync('gh', ['api', path, '--jq', jq], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return output.trim() || undefined;
  } catch {
    return undefined;
  }
}

// The tags whose GitHub release can date a tag's commit: the tag itself, or for a major tag such as v4, which has no
// release of its own, the tags in that major that point at the same commit, newest first.
export function releaseTagsFor(tag: string, sha: string, shas: Map<string, string>): string[] {
  const major = tag.match(MAJOR_RE);
  if (!major) {
    return [tag];
  }
  const inMajor = [...shas]
    .filter(([name, tagSha]) => tagSha === sha && name !== tag && versionKey(name)?.[0] === Number(major[1]))
    .map(([name]) => name);
  return inMajor
    .filter((name) => name.startsWith('v') === tag.startsWith('v'))
    .sort((a, b) => compareKeys(versionKey(b) ?? [], versionKey(a) ?? []));
}

export interface Release {
  publishedAt: string;
  immutable: boolean;
}

// GitHub sets a release's publish time, and an immutable release's tag can't move, so that time dates its commit.
// A mutable release's tag can be moved to a new commit later, so the commit must be past the cooldown too. Its date
// is the author's to pick, so this catches a moved tag only when the new commit isn't backdated.
export function cooldownDate(release: Release, committedAt: () => string | undefined): Date | undefined {
  if (release.immutable) {
    return new Date(release.publishedAt);
  }
  const committed = committedAt();
  return committed ? new Date(Math.max(Date.parse(release.publishedAt), Date.parse(committed))) : undefined;
}

function fetchPublishedAt(repo: string, tags: string[], sha: string): Date | undefined {
  for (const tag of tags) {
    const release = ghApi(
      `repos/${repo}/releases/tags/${encodeURIComponent(tag)}`,
      '[.published_at, .immutable] | @tsv',
    );
    if (release) {
      const [publishedAt, immutable] = release.split('\t');
      return cooldownDate({ publishedAt, immutable: immutable === 'true' }, () =>
        ghApi(`repos/${repo}/commits/${sha}`, '.commit.committer.date'),
      );
    }
  }
  return undefined;
}

export function parseCooldownDays(argv: string[]): number {
  const arg = argv.find((value) => value.startsWith('--cooldown-days='));
  if (!arg) {
    return DEFAULT_COOLDOWN_DAYS;
  }
  const days = Number(arg.slice('--cooldown-days='.length));
  if (!Number.isInteger(days) || days < 0) {
    throw new Error(`--cooldown-days needs a whole number of days, not ${arg}`);
  }
  return days;
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const options: PlanOptions = { now: new Date(), cooldownDays: parseCooldownDays(process.argv) };
  const shaCache = new Map<string, Map<string, string>>();
  const shasFor = (repo: string) => {
    const cached = shaCache.get(repo);
    if (cached) {
      return cached;
    }
    const shas = fetchTagShas(repo);
    shaCache.set(repo, shas);
    return shas;
  };
  const dateCache = new Map<string, Date | undefined>();
  const upstream: Upstream = {
    tags: (repo) => [...shasFor(repo).keys()],
    sha: (repo, tag) => shasFor(repo).get(tag),
    publishedAt: (repo, tag, sha) => {
      const key = `${repo}@${sha}#${tag}`;
      if (!dateCache.has(key)) {
        dateCache.set(key, fetchPublishedAt(repo, releaseTagsFor(tag, sha, shasFor(repo)), sha));
      }
      return dateCache.get(key);
    },
  };

  const changes: PinChange[] = [];
  const warnings = new Set<string>();
  for (const file of filesToUpdate(root)) {
    const updated = updateSource(readFileSync(file, 'utf8'), upstream, options);
    for (const warning of updated.warnings) {
      warnings.add(warning);
    }
    if (updated.changes.length === 0) {
      continue;
    }
    changes.push(...updated.changes);
    if (!dryRun) {
      writeFileSync(file, updated.content);
    }
  }

  for (const warning of warnings) {
    console.warn(`warning: ${warning}`);
  }
  if (changes.length === 0) {
    console.log(warnings.size > 0 ? 'No pins moved.' : 'Action pins are current.');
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
