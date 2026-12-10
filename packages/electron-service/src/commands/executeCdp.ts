import * as babelParser from '@babel/parser';
import { runOnEachInstance } from '@wdio/native-core';
import { createLogger, isMultiremote } from '@wdio/native-utils';

const log = createLogger('electron-service', 'service');

import { isFunctionSource, wrapStringScriptBody } from '@wdio/native-utils';
import { parse, print } from 'recast';
import type { ElectronCdpBridge } from '../bridge';
import mockStore from '../mockStore.js';
import { isInternalCommand } from '../utils.js';

const CACHE_MAX_SIZE = 100;
const cache = new Map<string, string>();

export function clearParsedFunctionCache(): void {
  cache.clear();
}

export async function execute<ReturnValue, InnerArguments extends unknown[]>(
  browser: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser,
  cdpBridge: ElectronCdpBridge | undefined,
  script: string | ((electron: typeof Electron.CrossProcessExports, ...innerArgs: InnerArguments) => ReturnValue),
  ...args: InnerArguments
): Promise<ReturnValue | ReturnValue[] | undefined> {
  if (typeof script !== 'string' && typeof script !== 'function') {
    throw new Error('Expecting script to be type of "string" or "function"');
  }

  if (!browser) {
    throw new Error('WDIO browser is not yet initialised');
  }

  if (isMultiremote(browser)) {
    return await runOnEachInstance(browser, 'execute', (instance) => instance.electron.execute(script, ...args));
  }

  if (!cdpBridge) {
    log.error('CDP Bridge is not available - browser.electron.execute() cannot access the main process');
    log.error('This may occur if the EnableNodeCliInspectArguments fuse is disabled in your Electron binary');
    log.error('See: https://www.electronjs.org/docs/latest/tutorial/fuses#nodecliinspect');
    return undefined;
  }

  let functionDeclaration: string;
  if (typeof script === 'string') {
    if (isFunctionSource(script)) {
      // Babel rejects an anonymous function at statement level, even after a comment, so function sources
      // parse in parens; arrows parse as they are
      const needsParens = startsWithFunctionKeyword(script);
      // The newline ends a `//` comment at the end of the source, which recast keeps
      functionDeclaration = `${getCachedOrParse(needsParens ? `(${script.trim()}\n)` : script)}\n`;
    } else {
      functionDeclaration = wrapStringScriptForCdp(script);
    }
  } else {
    functionDeclaration = getCachedOrParse(script.toString());
  }

  const argsArray = args.map((arg) => ({ value: arg }));

  log.debug('Executing script length:', Buffer.byteLength(functionDeclaration, 'utf-8'));

  const result = await cdpBridge.send('Runtime.callFunctionOn', {
    functionDeclaration,
    arguments: argsArray,
    awaitPromise: true,
    returnByValue: true,
    executionContextId: cdpBridge.contextId,
  });

  let executionError: Error | undefined;
  if (!isInternalCommand(args) && result.exceptionDetails) {
    const message =
      result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'Script execution failed';
    executionError = new Error(message);
  }

  if (executionError) {
    // The script's error explains the failure better; a failed read throws again at the next sync
    await syncMockStatus(browser, args).catch((error) => log.warn('Mock update failed after the script threw:', error));
    throw executionError;
  }

  await syncMockStatus(browser, args);

  return result.result.value as ReturnValue;
}

function startsWithFunctionKeyword(script: string): boolean {
  let i = 0;
  while (i < script.length) {
    if (/\s/.test(script[i])) {
      i++;
    } else if (script.startsWith('//', i)) {
      const end = script.slice(i).search(/[\n\r\u2028\u2029]/);
      i = end === -1 ? script.length : i + end;
    } else if (script.startsWith('/*', i)) {
      const end = script.indexOf('*/', i + 2);
      i = end === -1 ? script.length : end + 2;
    } else {
      break;
    }
  }
  return /^(?:async\s+)?function\b/.test(script.slice(i));
}

function wrapStringScriptForCdp(script: string): string {
  return `async function() { ${wrapStringScriptBody(script)}}`;
}

async function syncMockStatus(browser: WebdriverIO.Browser, args: unknown[]) {
  const mocks = mockStore.getMocks(browser);
  if (mocks.length > 0 && !isInternalCommand(args)) {
    // Settle every update before throwing, so no read lands after the command has rejected
    const results = await Promise.allSettled(mocks.map(([, mock]) => mock.update()));
    const failures = results.flatMap((result, i) =>
      result.status === 'rejected' ? [{ mockId: mocks[i][0], error: result.reason }] : [],
    );
    if (failures.length > 0) {
      throw new AggregateError(
        failures.map((f) => f.error),
        `Mock updates failed for: ${failures.map((f) => f.mockId).join(', ')}`,
      );
    }
  }
}

function getCachedOrParse(funcStr: string): string {
  const cached = cache.get(funcStr);
  if (cached) {
    return cached;
  }

  const result = stripElectronParameter(funcStr);

  if (cache.size >= CACHE_MAX_SIZE) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) {
      cache.delete(oldestKey);
    }
  }
  cache.set(funcStr, result);

  return result;
}

function stripElectronParameter(funcStr: string): string {
  const ast = parse(funcStr, {
    parser: {
      parse: (source: string) =>
        babelParser.parse(source, {
          sourceType: 'module',
          plugins: ['typescript'],
        }),
    },
  });

  const topLevelNode = ast.program.body[0];
  let funcNode = null;

  if (topLevelNode.type === 'ExpressionStatement') {
    // Arrow function
    funcNode = topLevelNode.expression;
  } else if (topLevelNode.type === 'FunctionDeclaration') {
    // Function declaration
    funcNode = topLevelNode;
  }

  if (!funcNode) {
    throw new Error('Unsupported function type');
  }

  if (!('params' in funcNode) || !Array.isArray(funcNode.params) || funcNode.params.length === 0) {
    return print(ast).code;
  }

  const [first] = funcNode.params;
  if (first.type === 'Identifier' && first.name === 'electron') {
    // The bridge defines a global `electron`, so the parameter can go
    funcNode.params.shift();
    return print(ast).code;
  }

  // Any other first parameter (`e`, `_electron`, `{ app }`) gets the module passed in
  return `function () { return (${funcStr}\n)(globalThis.electron, ...arguments); }`;
}
