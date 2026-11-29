import { describe, expect, it, vi } from 'vitest';
import {
  cooldownDate,
  isUpdateTarget,
  nextPin,
  type PlanOptions,
  parseCooldownDays,
  parseLsRemoteTagShas,
  parseLsRemoteTags,
  planLine,
  releaseTagsFor,
  summarize,
  type Upstream,
  updateSource,
} from '../../scripts/update-actions.ts';

const binstall = ['v1.25.3', 'v1.26.2', 'v2.0.0-beta.1'];
const majors = ['v5', 'v6', 'v6.1.0'];

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);
const NEWER = 'c'.repeat(40);

function upstream(shas: Record<string, string>, published: Record<string, string> = {}): Upstream {
  return {
    tags: () => Object.keys(shas),
    sha: (_repo, tag) => shas[tag],
    publishedAt: (_repo, tag) => (published[tag] ? new Date(published[tag]) : undefined),
  };
}

const tagsOnly = (tags: string[]): Upstream => ({ tags: () => tags, sha: (_repo, tag) => `sha-${tag}` });

const cooldown: PlanOptions = { now: new Date('2026-11-28T12:00:00Z'), cooldownDays: 7 };

describe('parseLsRemoteTags', () => {
  it('should list tag names and skip other refs', () => {
    const output = ['abc\trefs/tags/v1.0.0', 'def\trefs/heads/main', 'aaa\trefs/tags/v1.1.0', ''].join('\n');
    expect(parseLsRemoteTags(output)).toEqual(['v1.0.0', 'v1.1.0']);
  });
});

describe('parseLsRemoteTagShas', () => {
  it('should prefer the peeled commit of an annotated tag', () => {
    const output = ['tag\trefs/tags/v1.0.0', 'commit\trefs/tags/v1.0.0^{}', 'light\trefs/tags/v1.1.0', ''].join('\n');
    expect([...parseLsRemoteTagShas(output)]).toEqual([
      ['v1.0.0', 'commit'],
      ['v1.1.0', 'light'],
    ]);
  });
});

describe('nextPin', () => {
  it('should advance a semver pin to the newest stable tag', () => {
    expect(nextPin('v1.25.3', binstall)).toBe('v1.26.2');
  });

  it('should ignore a prerelease tag', () => {
    expect(nextPin('v1.26.2', binstall)).toBeUndefined();
  });

  it('should cross a major when the newest stable tag is a new major', () => {
    const withMajor = [...binstall, 'v2.0.0'];
    expect(nextPin('v1.26.2', withMajor)).toBe('v2.0.0');
  });

  it('should move a major pin to the newest major tag', () => {
    expect(nextPin('v5', majors)).toBe('v6');
  });

  it('should not turn a major pin into a patch pin', () => {
    expect(nextPin('v6', majors)).toBeUndefined();
  });

  it('should never move a pin to an older tag', () => {
    expect(nextPin('v7', majors)).toBeUndefined();
  });

  it("should stay within the pin's v or bare tag scheme", () => {
    expect(nextPin('v5', [...majors, '2024'])).toBe('v6');
  });

  it('should advance a two-part pin among two-part tags only', () => {
    expect(nextPin('v5.0', ['v4.4', 'v5.0', 'v5.1', 'v6', 'v5.0.1'])).toBe('v5.1');
  });

  it('should leave a floating ref', () => {
    expect(nextPin('v2.x', majors)).toBeUndefined();
    expect(nextPin('stable', majors)).toBeUndefined();
  });
});

describe('planLine', () => {
  it('should rewrite a workflow pin, including a subpath', () => {
    const planned = planLine('        uses: actions/cache/save@v5', tagsOnly(majors));
    expect(planned.line).toBe('        uses: actions/cache/save@v6');
    expect(planned.change).toMatchObject({ label: 'actions/cache/save', from: 'v5', to: 'v6', major: true });
  });

  it('should keep the releasekit pin for update:releasekit', () => {
    const line = '        uses: goosewobbler/releasekit@v0.43.0';
    expect(planLine(line, tagsOnly(['v0.44.0']))).toEqual({ line });
  });

  it('should ignore a commented example and a local workflow', () => {
    expect(planLine('      #   uses: actions/setup-example@v1', tagsOnly(majors)).change).toBeUndefined();
    expect(planLine('    uses: ./.github/workflows/_ci-build.reusable.yml', tagsOnly(majors)).change).toBeUndefined();
  });

  it('should move a commit pin and its version comment when a newer tag exists', () => {
    const line = `        uses: subosito/flutter-action@${OLD} # v2.23.0`;
    const planned = planLine(line, upstream({ 'v2.23.0': OLD, 'v2.24.0': NEW }));
    expect(planned.line).toBe(`        uses: subosito/flutter-action@${NEW} # v2.24.0`);
    expect(planned.change).toMatchObject({
      label: 'subosito/flutter-action',
      from: 'v2.23.0',
      to: 'v2.24.0',
      fromSha: OLD,
      toSha: NEW,
    });
  });

  it('should move a commit pin with a two-part version comment', () => {
    const line = `      uses: flutter-actions/setup-flutter@${OLD} # v5.0`;
    expect(planLine(line, upstream({ 'v5.0': OLD, 'v5.1': NEW })).line).toBe(
      `      uses: flutter-actions/setup-flutter@${NEW} # v5.1`,
    );
  });

  it('should move a commit pin to the commit its major tag has moved to', () => {
    const line = `      uses: actions/checkout@${OLD} # v4`;
    const planned = planLine(line, upstream({ v4: NEW, 'v4.3.1': NEW }));
    expect(planned.line).toBe(`      uses: actions/checkout@${NEW} # v4`);
    expect(planned.change).toMatchObject({ from: 'v4', to: 'v4', fromSha: OLD, toSha: NEW, major: false });
  });

  it('should leave a commit pin whose major tag still points at it', () => {
    const line = `      uses: actions/checkout@${OLD} # v4`;
    expect(planLine(line, upstream({ v4: OLD }))).toEqual({ line });
  });

  it('should warn about and leave a commit pin without a version comment', () => {
    const line = `        uses: subosito/flutter-action@${OLD}`;
    const planned = planLine(line, upstream({ 'v2.24.0': NEW }));
    expect(planned.line).toBe(line);
    expect(planned.warnings).toEqual([expect.stringContaining('no version comment')]);
  });

  it('should warn about and leave a commit pin whose release tag has moved', () => {
    const line = `        uses: subosito/flutter-action@${OLD} # v2.23.0`;
    const planned = planLine(line, upstream({ 'v2.23.0': NEWER, 'v2.24.0': NEW }));
    expect(planned.line).toBe(line);
    expect(planned.change).toBeUndefined();
    expect(planned.warnings).toEqual([expect.stringContaining(`now points to ${NEWER}, not the pinned ${OLD}`)]);
  });

  it('should warn about and leave a commit pin whose release tag was deleted', () => {
    const line = `        uses: subosito/flutter-action@${OLD} # v2.23.0`;
    const planned = planLine(line, upstream({ 'v2.24.0': NEW }));
    expect(planned.line).toBe(line);
    expect(planned.warnings).toEqual([expect.stringContaining('no longer exists upstream')]);
  });

  it('should keep the releasekit commit pin for update:releasekit', () => {
    const line = `        uses: goosewobbler/releasekit@${OLD} # v0.43.0`;
    expect(planLine(line, upstream({ 'v0.43.0': OLD, 'v0.44.0': NEW }))).toEqual({ line });
  });

  it('should keep surrounding quotes', () => {
    expect(planLine('uses: "cargo-bins/cargo-binstall@v1.25.3"', tagsOnly(binstall)).line).toBe(
      'uses: "cargo-bins/cargo-binstall@v1.26.2"',
    );
  });

  describe('cooldown', () => {
    const line = `        uses: subosito/flutter-action@${OLD} # v2.23.0`;
    const shas = { 'v2.23.0': OLD, 'v2.24.0': NEW, 'v2.25.0': NEWER };

    it('should take the newest tag published before the cooldown, and say which tags it held', () => {
      const planned = planLine(
        line,
        upstream(shas, { 'v2.24.0': '2026-11-01T00:00:00Z', 'v2.25.0': '2026-11-25T00:00:00Z' }),
        cooldown,
      );
      expect(planned.line).toBe(`        uses: subosito/flutter-action@${NEW} # v2.24.0`);
      expect(planned.change?.published).toEqual(new Date('2026-11-01T00:00:00Z'));
      expect(planned.warnings).toEqual([expect.stringContaining('v2.25.0: held, published 2026-11-25')]);
    });

    it('should hold a tag whose publish date is unknown', () => {
      const planned = planLine(line, upstream(shas, { 'v2.24.0': '2026-11-01T00:00:00Z' }), cooldown);
      expect(planned.change?.to).toBe('v2.24.0');
      expect(planned.warnings).toEqual([expect.stringContaining('v2.25.0: held, no GitHub release dates it')]);
    });

    it('should leave the pin when every newer tag is held', () => {
      const planned = planLine(line, upstream(shas, { 'v2.24.0': '2026-11-27T00:00:00Z' }), cooldown);
      expect(planned.line).toBe(line);
      expect(planned.change).toBeUndefined();
      expect(planned.warnings).toHaveLength(2);
    });

    it('should take the newest tag when the cooldown is 0', () => {
      const planned = planLine(line, upstream(shas), { ...cooldown, cooldownDays: 0 });
      expect(planned.change?.to).toBe('v2.25.0');
      expect(planned.warnings).toBeUndefined();
    });
  });
});

describe('releaseTagsFor', () => {
  it('should date a release tag by its own release', () => {
    expect(releaseTagsFor('v2.24.0', NEW, new Map([['v2.24.0', NEW]]))).toEqual(['v2.24.0']);
  });

  it('should date a major tag by the newest release in that major on the same commit', () => {
    const shas = new Map([
      ['v4', NEW],
      ['v4.2.0', OLD],
      ['v4.3.0', NEW],
      ['v4.3.1', NEW],
      ['v5.0.0', NEW],
      ['4.3.1', NEW],
    ]);
    expect(releaseTagsFor('v4', NEW, shas)).toEqual(['v4.3.1', 'v4.3.0']);
  });
});

describe('cooldownDate', () => {
  const publishedAt = '2026-11-01T00:00:00Z';

  it("should date an immutable release's commit by the release alone", () => {
    const committedAt = vi.fn(() => '2026-11-27T00:00:00Z');
    expect(cooldownDate({ publishedAt, immutable: true }, committedAt)).toEqual(new Date(publishedAt));
    expect(committedAt).not.toHaveBeenCalled();
  });

  it("should date a mutable release's commit by its commit when that's newer, since the tag may have moved", () => {
    expect(cooldownDate({ publishedAt, immutable: false }, () => '2026-11-27T00:00:00Z')).toEqual(
      new Date('2026-11-27T00:00:00Z'),
    );
    expect(cooldownDate({ publishedAt, immutable: false }, () => '2026-10-01T00:00:00Z')).toEqual(
      new Date(publishedAt),
    );
  });

  it("should give no date for a mutable release whose commit date can't be read", () => {
    expect(cooldownDate({ publishedAt, immutable: false }, () => undefined)).toBeUndefined();
  });
});

describe('parseCooldownDays', () => {
  it('should default to 7 days and read --cooldown-days', () => {
    expect(parseCooldownDays(['node', 'update-actions.ts'])).toBe(7);
    expect(parseCooldownDays(['--cooldown-days=0'])).toBe(0);
    expect(() => parseCooldownDays(['--cooldown-days=soon'])).toThrow('whole number');
  });
});

describe('updateSource', () => {
  it('should group repeated bumps into one summary line with a count', () => {
    const content = ['uses: cargo-bins/cargo-binstall@v1.25.3', 'uses: cargo-bins/cargo-binstall@v1.25.3', ''].join(
      '\n',
    );
    const updated = updateSource(content, tagsOnly(binstall));
    expect(updated.content).toContain('v1.26.2');
    expect(summarize(updated.changes)).toEqual(['cargo-bins/cargo-binstall v1.25.3 → v1.26.2 (2)']);
  });
});

describe('summarize', () => {
  it("should list a commit pin's publish date and the upstream diff between its commits", () => {
    const changes = updateSource(
      `uses: subosito/flutter-action@${OLD} # v2.23.0`,
      upstream({ 'v2.23.0': OLD, 'v3.0.0': NEW }, { 'v3.0.0': '2026-11-01T00:00:00Z' }),
      cooldown,
    ).changes;
    expect(summarize(changes)).toEqual([
      'subosito/flutter-action v2.23.0 → v3.0.0 (major), published 2026-11-01 (1)',
      `  https://github.com/subosito/flutter-action/compare/${OLD}...${NEW}`,
    ]);
  });
});

describe('isUpdateTarget', () => {
  it('should cover workflow files, composite actions, and docs, not changelogs', () => {
    expect(isUpdateTarget('.github/workflows/ci.yml')).toBe(true);
    expect(isUpdateTarget('.github/workflows/actions/setup-workspace/action.yml')).toBe(true);
    expect(isUpdateTarget('packages/dioxus-service/docs/quick-start.md')).toBe(true);
    expect(isUpdateTarget('packages/dioxus-service/CHANGELOG.md')).toBe(false);
    expect(isUpdateTarget('e2e/wdio.conf.yml')).toBe(false);
  });
});
