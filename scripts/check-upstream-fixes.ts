// Lists the closed upstream issues that our code and blocked issues mention, and where. With `--workarounds-only`,
// it reads only the `Workaround for` comments in the code.

import { execFileSync } from 'node:child_process';

const REPO = 'webdriverio/desktop-mobile';
const OTHER_TRACKERS = /https?:\/\/(?:bugs\.webkit\.org|issues\.chromium\.org|crbug\.com)\/[\w/?=.&-]*\d/g;

export interface Mention {
  ref: string;
  where: string;
}

export interface UpstreamIssue {
  outcome: string;
  closedAt: string;
  title: string;
}

interface IssueNode {
  state?: string;
  stateReason?: string;
  prState?: string;
  closedAt?: string;
  title: string;
}

export function findRefs(text: string): string[] {
  const short = text.replace(/github\.com\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)/g, '$1#$2');
  const refs = short.match(/[\w.-]+\/[\w.-]+#\d+/g) ?? [];
  const links = text.match(OTHER_TRACKERS) ?? [];
  return [...new Set([...refs, ...links])].filter((ref) => !ref.startsWith(`${REPO}#`));
}

export function codeMentions(grepOutput: string, workaroundsOnly: boolean): Mention[] {
  return grepOutput.split(/\r?\n/).flatMap((line) => {
    const [, where, text] = line.match(/^([^:]+:\d+):(.*)$/) ?? [];
    if (!where || (workaroundsOnly && !/workaround for/i.test(text))) {
      return [];
    }
    return findRefs(text).map((ref) => ({ ref, where: `\`${where}\`` }));
  });
}

export function buildQuery(refs: string[]): string {
  const fields = refs.map((ref, i) => {
    const [, owner, name, number] = ref.match(/^(.+)\/(.+)#(\d+)$/) ?? [];
    return `r${i}: repository(owner: "${owner}", name: "${name}") { issueOrPullRequest(number: ${number}) {
      ... on Issue { state stateReason closedAt title }
      ... on PullRequest { prState: state closedAt title }
    } }`;
  });
  return `{ ${fields.join('\n')} }`;
}

export function closedIssue(node: IssueNode): UpstreamIssue | undefined {
  if (!node.closedAt) {
    return undefined;
  }
  let outcome = `closed as ${(node.stateReason ?? 'completed').toLowerCase().replace('_', ' ')}`;
  if (node.prState) {
    outcome = node.prState === 'MERGED' ? 'merged' : 'closed without merging';
  }
  return { outcome, closedAt: node.closedAt.slice(0, 10), title: node.title };
}

// The code spans stop GitHub from adding a cross-reference to the upstream issue when this is posted in ours.
export function formatReport(mentions: Mention[], closed: Map<string, UpstreamIssue>): string {
  return [...closed]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ref, { outcome, closedAt, title }]) => {
      const places = new Set(mentions.filter((mention) => mention.ref === ref).map(({ where }) => where));
      return `- \`${ref}\` ${outcome} on ${closedAt}: \`${title.replaceAll('`', "'")}\`\n  - ${[...places].join('\n  - ')}`;
    })
    .join('\n');
}

function gh(args: string[]): string {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function blockedIssueMentions(): Mention[] {
  const args = ['issue', 'list', '-R', REPO, '--label', 'status:blocked', '--limit', '200'];
  const issues: { number: number; body: string; comments: { body: string }[] }[] = JSON.parse(
    gh([...args, '--json', 'number,body,comments']),
  );
  return issues.flatMap(({ number, body, comments }) =>
    findRefs([body, ...comments.map((comment) => comment.body)].join('\n')).map((ref) => ({
      ref,
      where: `#${number}`,
    })),
  );
}

function fetchClosed(refs: string[]): Map<string, UpstreamIssue> {
  let response: string;
  try {
    response = gh(['api', 'graphql', '-f', `query=${buildQuery(refs)}`]);
  } catch (error) {
    // gh exits with an error if any ref can't be found, but still prints the others.
    response = (error as { stdout?: string }).stdout ?? '';
    if (!response.includes('"data"')) {
      throw error;
    }
  }
  const { data } = JSON.parse(response) as {
    data: Record<string, { issueOrPullRequest?: IssueNode } | undefined>;
  };
  const closed = new Map<string, UpstreamIssue>();
  for (const [i, ref] of refs.entries()) {
    const node = data[`r${i}`]?.issueOrPullRequest;
    if (!node) {
      console.error(`Couldn't read ${ref}`);
      continue;
    }
    const issue = closedIssue(node);
    if (issue) {
      closed.set(ref, issue);
    }
  }
  return closed;
}

function main(): void {
  const pathspecs = ['.', ':!*.md', ':!*.lock', ':!*-lock.*', ':!test/scripts'];
  const grep = execFileSync(
    'git',
    ['grep', '-nIE', '#[0-9]|/(issues|pull)/[0-9]|bugs\\.webkit\\.org|crbug\\.com', '--', ...pathspecs],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  const mentions = [...codeMentions(grep, process.argv.includes('--workarounds-only')), ...blockedIssueMentions()];
  const unchecked = mentions.filter(({ ref }) => ref.includes('://'));
  if (unchecked.length > 0) {
    const lines = unchecked.map(({ ref, where }) => `- ${ref} in ${where}`);
    console.error(`Not on GitHub, so check these by hand:\n${lines.join('\n')}\n`);
  }
  const refs = [...new Set(mentions.map(({ ref }) => ref))].filter((ref) => !ref.includes('://'));
  if (refs.length > 0) {
    console.log(formatReport(mentions, fetchClosed(refs)));
  }
}

if (import.meta.main) {
  main();
}
