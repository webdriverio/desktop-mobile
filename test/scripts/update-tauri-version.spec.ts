import { describe, expect, it, vi } from 'vitest';
import {
  type CrateVersion,
  parseTauriMajor,
  type Registry,
  requirementFloor,
  resolveFloorPins,
  resolveTauriVersions,
  rewriteTauriConfSchema,
  setCrateDriftFloors,
  stableCrateVersions,
  stableNpmVersions,
} from '../../scripts/update-tauri-version.ts';

const crate = (num: string, yanked = false): CrateVersion => ({ num, yanked });

const NPM: Record<string, string[]> = {
  '@tauri-apps/api': ['2.7.0', '2.11.0', '2.12.0', '2.12.1', '2.13.0-beta.1', '3.0.0-alpha.0'],
  '@tauri-apps/cli': ['2.9.0', '2.12.1', '3.0.0-alpha.0'],
  '@tauri-apps/plugin-fs': ['2.6.0', '2.7.1', '3.0.0-alpha.0'],
  '@tauri-apps/plugin-log': ['2.10.0', '2.10.1', '3.0.0-alpha.0'],
};

const CRATES: Record<string, CrateVersion[]> = {
  tauri: [crate('2.11.0'), crate('2.12.0'), crate('2.12.1', true), crate('3.0.0-alpha.0')],
  'tauri-build': [crate('2.6.0'), crate('2.7.0'), crate('3.0.0-alpha.0')],
  'tauri-plugin-fs': [crate('2.6.0'), crate('2.7.1'), crate('3.0.0-alpha.0')],
  'tauri-plugin-log': [crate('2.10.0'), crate('2.10.1'), crate('3.0.0-alpha.0')],
};

function fakeRegistry(): Registry {
  return {
    npmVersions: vi.fn((name: string) => NPM[name]),
    crateVersions: vi.fn((name: string) => CRATES[name]),
  };
}

describe('stableNpmVersions', () => {
  it('should drop prereleases', () => {
    expect(stableNpmVersions(['2.12.1', '2.13.0-beta.1', '3.0.0-alpha.0'])).toEqual(['2.12.1']);
  });
});

describe('stableCrateVersions', () => {
  it('should drop prereleases and yanked versions', () => {
    expect(stableCrateVersions([crate('2.12.0'), crate('2.12.1', true), crate('3.0.0-alpha.0')])).toEqual(['2.12.0']);
  });
});

describe('resolveTauriVersions', () => {
  it('should pick the newest stable version published on both registries', () => {
    expect(resolveTauriVersions(fakeRegistry())).toEqual({
      'npm:@tauri-apps/api': '2.12.0',
      'npm:@tauri-apps/cli': '2.12.1',
      'npm:@tauri-apps/plugin-fs': '2.7.1',
      'npm:@tauri-apps/plugin-log': '2.10.1',
      'cargo:tauri': '2.12.0',
      'cargo:tauri-build': '2.7.0',
      'cargo:tauri-plugin-fs': '2.7.1',
      'cargo:tauri-plugin-log': '2.10.1',
    });
  });

  it('should throw when the only common versions are prereleases', () => {
    const registry: Registry = {
      npmVersions: () => ['3.0.0-alpha.0'],
      crateVersions: () => [crate('3.0.0-alpha.0')],
    };
    expect(() => resolveTauriVersions(registry)).toThrow(/No common version found/);
  });

  it('should pin every package to an explicit version without querying the registries', () => {
    const registry = fakeRegistry();
    const versions = resolveTauriVersions(registry, '3.0.0-alpha.0');

    expect(new Set(Object.values(versions))).toEqual(new Set(['3.0.0-alpha.0']));
    expect(registry.npmVersions).not.toHaveBeenCalled();
    expect(registry.crateVersions).not.toHaveBeenCalled();
  });
});

describe('parseTauriMajor', () => {
  const cargoToml = (tauriVersion: string) => `[build-dependencies]
tauri-build = { version = "9.9.9", features = [] }

[dependencies]
tauri = { version = "${tauriVersion}", features = ["tray-icon"] }
tauri-plugin-fs = "9.9.9"
`;

  it('should read the major version of the tauri dependency, not tauri-build', () => {
    expect(parseTauriMajor(cargoToml('2.12.4'))).toBe(2);
    expect(parseTauriMajor(cargoToml('3.0.0'))).toBe(3);
  });

  it('should return undefined when there is no tauri dependency', () => {
    expect(parseTauriMajor('[dependencies]\nserde = "1"\n')).toBeUndefined();
  });
});

describe('rewriteTauriConfSchema', () => {
  it('should point the $schema URL at the new major version', () => {
    const conf = '{\n  "$schema": "https://schema.tauri.app/config/2",\n  "version": "0.1.0"\n}\n';
    expect(rewriteTauriConfSchema(conf, 3)).toBe(
      '{\n  "$schema": "https://schema.tauri.app/config/3",\n  "version": "0.1.0"\n}\n',
    );
  });

  it('should return undefined when the config has no Tauri $schema URL', () => {
    expect(rewriteTauriConfSchema('{\n  "version": "0.1.0"\n}\n', 3)).toBeUndefined();
  });
});

describe('requirementFloor', () => {
  it.each([
    ['2.13.0', '2.13.0'],
    ['^2.13', '2.13.0'],
    ['2', '2.0.0'],
    ['~2.8.0', '2.8.0'],
    ['= 2.8.1', '2.8.1'],
    [{ version: '2.5.3' }, '2.5.3'],
    [undefined, undefined],
  ])('should read the floor of %j as %s', (requirement, floor) => {
    expect(requirementFloor(requirement)).toBe(floor);
  });

  it.each(['>=2.10', '>=2.10, <3', '*', '2.0.0-rc.1'])('should throw for %j', (requirement) => {
    expect(() => requirementFloor(requirement)).toThrow(`Can't read a floor from the requirement "${requirement}"`);
  });
});

describe('resolveFloorPins', () => {
  const dependencies: Record<string, { crate_id: string; req: string; kind: string }[]> = {
    'tauri@2.13.0': [
      { crate_id: 'tauri-runtime-wry', req: '~2.13.0', kind: 'normal' },
      { crate_id: 'tauri-runtime', req: '~2.13.0', kind: 'normal' },
      { crate_id: 'tauri-macros', req: '~2.8.0', kind: 'normal' },
      { crate_id: 'tauri-build', req: '^2.8.0', kind: 'build' },
    ],
    'tauri-macros@2.8.0': [{ crate_id: 'tauri-codegen', req: '~2.8.0', kind: 'normal' }],
  };
  const registry = { crateDependencies: (name: string, version: string) => dependencies[`${name}@${version}`] ?? [] };

  it("should pin the tauri family to what shipped with the floor's tauri", () => {
    expect(resolveFloorPins(registry, '2.13.0', '2.8.0')).toBe(
      'tauri=2.13.0 tauri-runtime-wry=2.13.0 tauri-runtime=2.13.0 tauri-macros=2.8.0 tauri-codegen=2.8.0 tauri-plugin=2.8.0',
    );
  });

  it('should throw when a release lacks a dependency the pins need', () => {
    expect(() => resolveFloorPins(registry, '2.10.0', '2.5.3')).toThrow('tauri@2.10.0 has no normal dependency');
  });
});

describe('setCrateDriftFloors', () => {
  const workflow = [
    '      FLOORS: |',
    '        packages/tauri-plugin: tauri=2.10.0 tauri-plugin=2.5.3',
    '        packages/tauri-plugin-webdriver: tauri=2.10.0 tauri-plugin=2.5.3',
    '    steps: []',
    '',
  ].join('\n');

  it("should rewrite only the named crate's pins", () => {
    expect(
      setCrateDriftFloors(workflow, { 'packages/tauri-plugin-webdriver': 'tauri=2.13.0 tauri-plugin=2.8.0' }),
    ).toBe(
      workflow.replace('webdriver: tauri=2.10.0 tauri-plugin=2.5.3', 'webdriver: tauri=2.13.0 tauri-plugin=2.8.0'),
    );
  });

  it('should throw for a crate the workflow does not pin', () => {
    expect(() => setCrateDriftFloors(workflow, { 'packages/tauri-plugin-other': 'tauri=2.13.0' })).toThrow(
      'no FLOORS line',
    );
  });
});
