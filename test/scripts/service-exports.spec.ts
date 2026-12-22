import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const PACKAGES_DIR = fileURLToPath(new URL('../../packages/', import.meta.url));

interface Surface {
  values: string[];
  types: string[];
}

// A change here changes a service's public API, so match it across the services where it applies.
const SURFACES: Record<string, Surface> = {
  'dioxus-service': {
    values: [
      'default',
      'launcher',
      'startWdioSession',
      'cleanupWdioSession',
      'createDioxusCapabilities',
      'SevereServiceError',
      'linuxExternalProviderUnsupported',
    ],
    types: ['DioxusCapabilities', 'DioxusDriverProvider', 'DioxusServiceGlobalOptions', 'DioxusServiceOptions'],
  },
  'electrobun-service': {
    values: [
      'default',
      'launcher',
      'startWdioSession',
      'cleanupWdioSession',
      'createElectrobunCapabilities',
      'SevereServiceError',
      'cefRendererRequired',
      'deeplinkUnsupportedOnPlatform',
    ],
    types: ['ElectrobunCapabilities', 'ElectrobunServiceGlobalOptions', 'ElectrobunServiceOptions'],
  },
  'electron-service': {
    values: [
      'default',
      'launcher',
      'startWdioSession',
      'cleanupWdioSession',
      'createElectronCapabilities',
      'getAppBuildInfo',
      'getBinaryPath',
      'getElectronBinaryPath',
      'getElectronVersion',
    ],
    types: [
      'ElectronCapabilities',
      'ElectronServiceCapabilities',
      'ElectronServiceGlobalOptions',
      'ElectronServiceOptions',
    ],
  },
  'flutter-service': {
    values: ['default', 'launcher', 'startWdioSession', 'cleanupWdioSession', 'createFlutterCapabilities'],
    types: ['FlutterCapabilities', 'FlutterServiceGlobalOptions', 'FlutterServiceOptions'],
  },
  'react-native-service': {
    values: [
      'default',
      'launcher',
      'startWdioSession',
      'cleanupWdioSession',
      'createReactNativeCapabilities',
      'withExecuteOptions',
    ],
    types: ['ReactNativeCapabilities', 'ReactNativeServiceGlobalOptions', 'ReactNativeServiceOptions'],
  },
  'tauri-service': {
    values: [
      'default',
      'launcher',
      'startWdioSession',
      'cleanupWdioSession',
      'createTauriCapabilities',
      'withExecuteOptions',
    ],
    types: ['TauriCapabilities', 'TauriServiceGlobalOptions', 'TauriServiceOptions'],
  },
};

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined)?.some((m) => m.kind === kind) ?? false;
}

function surfaceOf(file: string): Surface {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  const values = new Set<string>();
  const types = new Set<string>();

  for (const statement of source.statements) {
    if (ts.isExportAssignment(statement)) {
      values.add('default');
    } else if (ts.isExportDeclaration(statement)) {
      if (!statement.exportClause || !ts.isNamedExports(statement.exportClause)) {
        throw new Error(`${file} uses \`export *\`; name the exports so this check can list them`);
      }
      for (const element of statement.exportClause.elements) {
        (statement.isTypeOnly || element.isTypeOnly ? types : values).add(element.name.text);
      }
    } else if (hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
        types.add(statement.name.text);
      } else if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          values.add(declaration.name.getText(source));
        }
      } else if (hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) {
        values.add('default');
      } else if (
        (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) &&
        statement.name
      ) {
        values.add(statement.name.text);
      } else {
        throw new Error(`${file} has an export this check can't list: ${statement.getText(source).split('\n')[0]}`);
      }
    }
  }

  return { values: [...values].sort(), types: [...types].sort() };
}

const services = readdirSync(PACKAGES_DIR)
  .filter((dir) => dir.endsWith('-service'))
  .sort();

describe('service exports', () => {
  it('should list every service', () => {
    expect(Object.keys(SURFACES).sort()).toEqual(services);
  });

  it.each(services)('%s should export exactly the listed names', (dir) => {
    const listed = SURFACES[dir];
    expect(surfaceOf(join(PACKAGES_DIR, dir, 'src', 'index.ts'))).toEqual({
      values: [...(listed?.values ?? [])].sort(),
      types: [...(listed?.types ?? [])].sort(),
    });
  });
});
