import { describe, expect, it } from 'vitest';
import { closedIssue, codeMentions, findRefs, formatReport } from '../../scripts/check-upstream-fixes.ts';

describe('findRefs', () => {
  it('should read short refs and links once each', () => {
    const text = 'acme/ui#12, https://github.com/acme/ui/issues/12 and https://github.com/acme/core.js/pull/3';
    expect(findRefs(text)).toEqual(['acme/ui#12', 'acme/core.js#3']);
  });

  it('should read links to the WebKit and Chromium trackers', () => {
    const text = 'See https://bugs.webkit.org/show_bug.cgi?id=22994. Also (https://crbug.com/41234)';
    expect(findRefs(text)).toEqual(['https://bugs.webkit.org/show_bug.cgi?id=22994', 'https://crbug.com/41234']);
  });

  it("should skip this repo's own issues", () => {
    expect(findRefs('#7 and webdriverio/desktop-mobile#8')).toEqual([]);
  });
});

describe('codeMentions', () => {
  const grep = [
    'src/a.ts:4:// Workaround for acme/ui#12; drop once a fix lands',
    'src/b.ts:9:// see https://github.com/acme/ui/issues/13',
    '',
  ].join('\n');

  it('should read every mention', () => {
    expect(codeMentions(grep, false)).toEqual([
      { ref: 'acme/ui#12', where: '`src/a.ts:4`' },
      { ref: 'acme/ui#13', where: '`src/b.ts:9`' },
    ]);
  });

  it('should read files with Windows line endings', () => {
    expect(codeMentions(grep.replaceAll('\n', '\r\n'), false)).toEqual(codeMentions(grep, false));
  });

  it('should read only workaround comments when asked to', () => {
    expect(codeMentions(grep, true).map(({ ref }) => ref)).toEqual(['acme/ui#12']);
  });
});

describe('closedIssue', () => {
  const closedAt = '2026-12-02T10:00:00Z';

  it('should ignore an open issue', () => {
    expect(closedIssue({ state: 'OPEN', title: 'Bug' })).toBeUndefined();
  });

  it.each([
    [{ state: 'CLOSED', stateReason: 'COMPLETED' }, 'closed as completed'],
    [{ state: 'CLOSED', stateReason: 'NOT_PLANNED' }, 'closed as not planned'],
    [{ prState: 'MERGED' }, 'merged'],
    [{ prState: 'CLOSED' }, 'closed without merging'],
  ])('should say how %o ended', (node, outcome) => {
    expect(closedIssue({ ...node, closedAt, title: 'Bug' })).toEqual({ outcome, closedAt: '2026-12-02', title: 'Bug' });
  });
});

describe('formatReport', () => {
  it('should list each closed issue with the places that mention it', () => {
    const mentions = [
      { ref: 'acme/ui#12', where: '`src/a.ts:4`' },
      { ref: 'acme/ui#12', where: '#320' },
      { ref: 'acme/ui#13', where: '#320' },
    ];
    const closed = new Map([
      ['acme/ui#12', { outcome: 'closed as completed', closedAt: '2026-12-02', title: '`once` panics' }],
    ]);
    expect(formatReport(mentions, closed)).toBe(
      "- `acme/ui#12` closed as completed on 2026-12-02: `'once' panics`\n  - `src/a.ts:4`\n  - #320",
    );
  });
});
