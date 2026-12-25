import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { discoverServices } from '../scripts/detect-changes.ts';

const REPO_ROOT = new URL('../', import.meta.url);

// Every service except Flutter, whose mocks can only return values sent as JSON.
const JAVASCRIPT_SERVICES = ['dioxus', 'electrobun', 'electron', 'react-native', 'tauri'];

/** Methods that belong to only some services, because of how their frameworks work. */
const FRAMEWORK_SPECIFIC: Record<string, string[]> = {
  'browser.byText': ['flutter'],
  'browser.byValueKey': ['flutter'],
  'browser.emitEvent': ['electron', 'flutter', 'react-native', 'tauri'],
  'browser.listContexts': ['flutter', 'react-native'],
  'browser.mockAll': ['electron', 'react-native'],
  'browser.switchContext': ['flutter', 'react-native'],
  'browser.windowHandle': ['electron'],
  'mock.mockImplementation': JAVASCRIPT_SERVICES,
  'mock.mockImplementationOnce': JAVASCRIPT_SERVICES,
  'mock.mockReturnThis': JAVASCRIPT_SERVICES,
  'mock.withImplementation': JAVASCRIPT_SERVICES,
};

/** Methods that a service still has to add. */
const GAPS: Record<string, { in: string[]; issue: number }> = {
  'browser.listWindows': { in: ['dioxus', 'electrobun', 'tauri'], issue: 1308 },
  'browser.switchWindow': { in: ['dioxus', 'electrobun', 'tauri'], issue: 1308 },
};

const services = discoverServices(fileURLToPath(REPO_ROOT));

function declaredMembers(service: string): string[] {
  const path = `packages/native-types/src/${service}.ts`;
  const source = ts.createSourceFile(path, readFileSync(new URL(path, REPO_ROOT), 'utf8'), ts.ScriptTarget.Latest);
  const prefix = service.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());
  const members = (name: string, owner: string) => {
    const declaration = source.statements.find((node) => ts.isInterfaceDeclaration(node) && node.name.text === name);
    if (!declaration) {
      throw new Error(`${path} has no ${name} interface`);
    }
    return (declaration as ts.InterfaceDeclaration).members.flatMap(({ name: member }) =>
      member && ts.isIdentifier(member) && !member.text.startsWith('__is') ? [`${owner}.${member.text}`] : [],
    );
  };
  return [...members(`${prefix}ServiceAPI`, 'browser'), ...members(`${prefix}MockInstance`, 'mock')];
}

it('should give every service the same methods, apart from the listed exceptions', () => {
  const servicesByMember: Record<string, string[]> = {};
  for (const service of services) {
    for (const member of new Set(declaredMembers(service))) {
      servicesByMember[member] = [...(servicesByMember[member] ?? []), service];
    }
  }
  const partial = Object.fromEntries(
    Object.entries(servicesByMember).filter(([, having]) => having.length < services.length),
  );
  const gaps = Object.fromEntries(Object.entries(GAPS).map(([member, gap]) => [member, gap.in]));

  expect(
    partial,
    'Add the method to the other services, or update FRAMEWORK_SPECIFIC or GAPS in this file to match',
  ).toEqual({ ...FRAMEWORK_SPECIFIC, ...gaps });
});
