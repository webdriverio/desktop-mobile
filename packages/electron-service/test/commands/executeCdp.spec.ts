import type { ElectronFunctionMock } from '@wdio/native-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ElectronCdpBridge } from '../../src/bridge.js';
import { clearParsedFunctionCache, execute } from '../../src/commands/executeCdp.js';
import mockStore from '../../src/mockStore.js';
import { createFakeMultiremote } from './multiremoteFakes.js';

vi.mock('../../src/mockStore.js', () => {
  const mockStore = {
    getMocks: vi.fn().mockReturnValue([]),
  };
  return {
    default: mockStore,
  };
});

describe('execute Command', () => {
  beforeEach(async () => {
    globalThis.browser = {} as WebdriverIO.Browser;
    globalThis.mrBrowser = {
      isMultiremote: true,
      instances: ['browserA', 'browserB'],
      getInstance: vi.fn().mockReturnValue({
        electron: {
          execute: vi.fn(),
        },
      } as unknown as WebdriverIO.Browser),
    } as unknown as WebdriverIO.MultiRemoteBrowser;
    vi.clearAllMocks();
    clearParsedFunctionCache();
  });
  const client = {
    contextId: 9999,
    connect: vi.fn(),
    on: vi.fn(),
    send: vi.fn().mockResolvedValue({ result: { result: { value: 6 } } }),
  } as unknown as ElectronCdpBridge;

  const declaration = (index: number): string =>
    (vi.mocked(client.send).mock.calls[index][1] as { functionDeclaration: string }).functionDeclaration;
  const lastDeclaration = (): string => declaration(vi.mocked(client.send).mock.calls.length - 1);
  // Runs the sent declaration as the bridge would, with the global `electron` it defines
  const callDeclaration = (index: number, ...args: unknown[]): unknown => {
    const scope = globalThis as { electron?: unknown };
    const previous = scope.electron;
    scope.electron = { tag: 'eb' };
    try {
      return new Function(`return (${declaration(index)})`)()(...args);
    } finally {
      scope.electron = previous;
    }
  };

  it('should throw an error when called with a script argument of the wrong type', async () => {
    await expect(() => execute(globalThis.browser, client, {} as string)).rejects.toThrowError(
      new Error('Expecting script to be type of "string" or "function"'),
    );
  });

  it('should throw an error when called without a script argument', async () => {
    // @ts-expect-error no script argument
    await expect(() => execute(globalThis.browser, {})).rejects.toThrowError(
      new Error('Expecting script to be type of "string" or "function"'),
    );
  });

  it('should return undefined when called without client', async () => {
    const result = await execute(globalThis.browser, undefined, '() => {}');
    expect(result).toBeUndefined();
  });

  it('should throw an error when the browser is not initialised', async () => {
    await expect(() =>
      execute(undefined as unknown as typeof globalThis.browser, client, '() => 1 + 2 + 3'),
    ).rejects.toThrowError(new Error('WDIO browser is not yet initialised'));
  });

  it('should execute a function', async () => {
    await execute(globalThis.browser, client, (_electron, a, b, c) => a + b + c, 1, 2, 3);
    expect(client.send).toHaveBeenCalledWith('Runtime.callFunctionOn', {
      arguments: [{ value: 1 }, { value: 2 }, { value: 3 }],
      awaitPromise: true,
      executionContextId: 9999,
      functionDeclaration: expect.any(String),
      returnByValue: true,
    });
    expect(callDeclaration(0, 1, 2, 3)).toBe(6);
  });

  it.each([
    ['function', () => 1],
    ['symbol', Symbol('s')],
  ])('should reject a %s argument without running the script', async (type, arg) => {
    await expect(execute(globalThis.browser, client, 'return arguments[1]', 'ok', arg)).rejects.toThrow(
      `browser.electron.execute argument at index 1 is not JSON-serialisable (a ${type}`,
    );
    expect(client.send).not.toHaveBeenCalled();
  });

  it('should leave the arguments of internal commands alone', async () => {
    await execute(globalThis.browser, client, '() => {}', () => 1, { internal: true });
    expect(client.send).toHaveBeenCalledTimes(1);
  });

  it('should return NaN as it is', async () => {
    vi.mocked(client.send).mockResolvedValueOnce({ result: { type: 'number', unserializableValue: 'NaN' } });

    await expect(execute(globalThis.browser, client, () => Number.NaN)).resolves.toBeNaN();
  });

  it('should strip a first parameter named electron', async () => {
    await execute(globalThis.browser, client, (electron) => electron.app.getName());
    expect(lastDeclaration()).toBe('() => electron.app.getName()');
  });

  it.each([
    ['a function whose first parameter has another name', (e: { tag: string }, n: number) => e.tag + n],
    ['a function that destructures its first parameter', ({ tag }: { tag: string }, n: number) => tag + n],
    ['a single-parameter arrow string', 'e => e.tag + 1'],
    ['a function source string with another parameter name', 'function (e, n) { return e.tag + n; }'],
  ])('should pass the electron module to %s', async (_name, script) => {
    await execute(globalThis.browser, client, script as never, 1);
    expect(callDeclaration(0, 1)).toBe('eb1');
  });

  it('should execute a stringified function', async () => {
    await execute(globalThis.browser, client, '(electron) => 1 + 2 + 3');
    expect(client.send).toHaveBeenCalledWith('Runtime.callFunctionOn', {
      arguments: [],
      awaitPromise: true,
      executionContextId: 9999,
      functionDeclaration: '() => 1 + 2 + 3\n',
      returnByValue: true,
    });
  });

  it('should execute a function when multi remote browser', async () => {
    const mockElectron = globalThis.mrBrowser.getInstance('browserA');
    await execute(globalThis.mrBrowser, client, (_electron, a, b, c) => a + b + c, 1, 2, 3);

    expect(mockElectron.electron.execute).toHaveBeenCalledTimes(2); // Because mrBrowser has 2 browser instance
  });

  it('should reject naming the instance the script failed in, with its error as the cause', async () => {
    const { root, browserA, browserB } = createFakeMultiremote();
    const cause = new Error('script error');
    vi.mocked(browserA.electron.execute).mockResolvedValue('a');
    vi.mocked(browserB.electron.execute).mockRejectedValue(cause);

    await expect(execute(root, client, () => 1)).rejects.toMatchObject({
      message: 'execute failed on browserB: script error',
      cause,
    });
  });

  it('should execute a function declaration', async () => {
    await execute(
      globalThis.browser,
      client,
      function test(_electron, a: number, b: number, c: number) {
        return a + b + c;
      },
      1,
      2,
      3,
    );

    expect(client.send).toHaveBeenCalledWith('Runtime.callFunctionOn', {
      arguments: [{ value: 1 }, { value: 2 }, { value: 3 }],
      awaitPromise: true,
      executionContextId: 9999,
      functionDeclaration: expect.stringContaining('function test(_electron, a, b, c)'),
      returnByValue: true,
    });
  });

  it('should wrap statement-style string scripts in async IIFE', async () => {
    // Statements like 'const a = 1' are now wrapped and executed properly (no longer throw)
    await execute(globalThis.browser, client, 'const a = 1');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringContaining('async function() { const a = 1\n}'),
      }),
    );
  });

  it('should wrap string scripts with comments and leading newlines into valid JS', async () => {
    const evalWrapped = async (script: string): Promise<unknown> => {
      vi.mocked(client.send).mockClear();
      await execute(globalThis.browser, client, script);
      const decl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
      return new Function(`return (${decl})()`)();
    };

    expect(await evalWrapped('1 + 1 // note')).toBe(2);
    expect(await evalWrapped('return 1 + 1 // note')).toBe(2);
    expect(await evalWrapped('\n  1 + 2\n')).toBe(3);
    expect(await evalWrapped('// heading\n1 + 2')).toBe(3);
    expect(await evalWrapped('1 + 2 // a; b')).toBe(3);
    expect(await evalWrapped('// heading\nreturn 42')).toBe(42);
    expect(await evalWrapped('(1 + 2) // =>')).toBe(3);
    expect(await evalWrapped('function foo() { return 42 }\nreturn foo()')).toBe(42);
  });

  it('should end a function source with a newline, so a trailing // comment closes before the wrapper', async () => {
    vi.mocked(client.send).mockClear();
    await execute(globalThis.browser, client, '(electron, a) => a + 1 // note', 41);

    const decl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
    expect(new Function(`return (${decl})`)()(41)).toBe(42);
  });

  it('should treat semicolon after escaped backslash as real (not skip it)', async () => {
    // "foo\\";bar" — the backslash is itself escaped, so the " closes the string
    // and the ; is outside quotes. Single-char prevChar check wrongly skips the ;.
    await execute(globalThis.browser, client, '"foo\\\\";bar');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringContaining('async function() {'),
      }),
    );
  });

  it('should handle arrow functions calling methods with "function" in the name', async () => {
    // Arrow function that calls a helper method — should pass through to recast
    // (not be falsely excluded by old guard that checked !includes('function'))
    await execute(globalThis.browser, client, '(electron) => electron.getFunction().call()');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: '() => electron.getFunction().call()\n',
      }),
    );
  });

  it('should handle arrow functions with "function" in property/method names', async () => {
    // Arrow function with methods named containing 'function' — should NOT be wrapped
    await execute(globalThis.browser, client, '(electron) => helpers.functionHelper(electron)');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        // Should pass through recast (parenthesized arrow with =>), electron param injected
        functionDeclaration: expect.stringMatching(/^\(.*\)\s*=>/),
      }),
    );
  });

  it('should route async arrow function strings through recast and strip the electron param', async () => {
    await execute(globalThis.browser, client, 'async (electron, x) => x * 2');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringMatching(/^async\s+\(?x\)?\s*=>/),
      }),
    );
  });

  it('should route named function declaration strings through recast and strip the electron param', async () => {
    await execute(globalThis.browser, client, 'async function test(electron) { return 42; }');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringContaining('async function test()'),
      }),
    );
  });

  it('should route a named function with a comment after the function keyword through recast', async () => {
    await execute(globalThis.browser, client, 'function/* note */ named(electron) { return 42; }');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringMatching(/named\(\)/),
      }),
    );
  });

  it('should route an anonymous function with a comment after the function keyword through recast', async () => {
    await execute(globalThis.browser, client, 'function/* note */(electron) { return 42; }');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: expect.stringContaining('(function() {'),
      }),
    );
  });

  it('should run a called anonymous function with a comment after the function keyword as an expression', async () => {
    await execute(globalThis.browser, client, 'function/* note */() { return 42 }()');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        functionDeclaration: 'async function() { return (function/* note */() { return 42 }()\n);}',
      }),
    );
  });

  it('should run a called anonymous function as an expression instead of a function source', async () => {
    await execute(globalThis.browser, client, 'function () { return 42 }()');
    const decl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
    expect(decl).toBe('async function() { return (function () { return 42 }()\n);}');
    expect(await new Function(`return (${decl})()`)()).toBe(42);
  });

  it('should route single-param arrow function strings through recast and strip the electron param', async () => {
    await execute(globalThis.browser, client, 'electron => 42');
    const decl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
    expect(decl).toBe('() => 42\n');
    expect(new Function(`return (${decl})`)()()).toBe(42);
  });

  it('should route async single-param arrow function strings through recast and strip the electron param', async () => {
    await execute(globalThis.browser, client, 'async electron => 42');
    const decl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
    expect(decl).toBe('async () => 42\n');
    expect(await new Function(`return (${decl})`)()()).toBe(42);
  });

  it('should route function sources with leading comments through recast', async () => {
    await execute(globalThis.browser, client, '// helper\n(electron, a) => a + 1', 41);
    const arrowDecl = (vi.mocked(client.send).mock.calls[0][1] as { functionDeclaration: string }).functionDeclaration;
    expect(new Function(`return (${arrowDecl})`)()(41)).toBe(42);

    vi.mocked(client.send).mockClear();
    await execute(globalThis.browser, client, '// helper\nfunction (electron, a) { return a + 1; }', 41);
    const fnDecl = lastDeclaration();
    expect(fnDecl).toMatch(/^\(\/\/ helper\r?\nfunction\(a\)/);
    expect(new Function(`return (${fnDecl})`)()(41)).toBe(42);

    vi.mocked(client.send).mockClear();
    await execute(globalThis.browser, client, '/* helper */\nasync function (electron, a) { return a + 1; }', 41);
    const asyncFnDecl = lastDeclaration();
    expect(asyncFnDecl).toMatch(/^\(\/\* helper \*\/\r?\nasync function\(a\)/);
    expect(await new Function(`return (${asyncFnDecl})`)()(41)).toBe(42);
  });

  it.each([
    ['a numeric separator', '(electron, a) => a + 1_000', 1_001],
    ['a BigInt', '(electron, a) => BigInt(a) + 1n', 2n],
    ['a private field', '(electron, a) => new (class { #value = a; get() { return this.#value; } })().get()', 1],
    ['a regular expression with the v flag', '(electron, a) => /[a--b]/v.test("a") && a', 1],
  ])('should run a function that contains %s', async (_name, source, expected) => {
    await execute(globalThis.browser, client, source, 1);

    expect(new Function(`return (${lastDeclaration()})`)()(1)).toBe(expected);
  });

  it('should not wrap an arrow parameter starting with `function` (e.g. `function$ => 1`) in extra parens', async () => {
    await execute(globalThis.browser, client, 'function$ => 1');
    const decl = lastDeclaration();
    expect(decl).toBe('function () { return (function$ => 1\n)(globalThis.electron, ...arguments); }\n');
    expect(callDeclaration(0)).toBe(1);
  });

  it('should route anonymous function expression strings through recast and strip the electron param', async () => {
    await execute(globalThis.browser, client, 'function(electron) { return 42; }');
    expect(client.send).toHaveBeenCalledWith(
      'Runtime.callFunctionOn',
      expect.objectContaining({
        // Wrapped in parens for expression-context parsing; electron param stripped
        functionDeclaration: expect.stringContaining('(function() {'),
      }),
    );
  });

  it('should call `mock.update()` when mockStore has some mocks', async () => {
    const updateMock = vi.fn();
    vi.mocked(mockStore.getMocks).mockReturnValue([
      ['dummy', { update: updateMock } as unknown as ElectronFunctionMock],
    ]);
    await execute(globalThis.browser, client, (_electron, a, b, c) => a + b + c, 1, 2, 3);

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(mockStore.getMocks).toHaveBeenCalledWith(globalThis.browser);
  });

  it("should update only the executing browser's mocks", async () => {
    const browserA = { sessionId: 'session-a' } as unknown as WebdriverIO.Browser;
    const updateA = vi.fn();
    const updateOther = vi.fn();
    vi.mocked(mockStore.getMocks).mockImplementation((owner) => [
      [
        'electron.app.getName',
        { update: owner === browserA ? updateA : updateOther } as unknown as ElectronFunctionMock,
      ],
    ]);

    try {
      await execute(browserA, client, () => 1);
    } finally {
      vi.mocked(mockStore.getMocks).mockReset().mockReturnValue([]);
    }

    expect(updateA).toHaveBeenCalledOnce();
    expect(updateOther).not.toHaveBeenCalled();
  });

  it('should update every mock, then throw an error listing each failed read', async () => {
    const errorA = new Error('Native read failed for mock "electron.app.getName": boom');
    const errorB = new Error('Native read failed for mock "electron.app.getPath": bang');
    vi.mocked(mockStore.getMocks).mockReturnValue([
      ['electron.app.getName', { update: vi.fn().mockRejectedValue(errorA) } as unknown as ElectronFunctionMock],
      ['electron.app.getPath', { update: vi.fn().mockRejectedValue(errorB) } as unknown as ElectronFunctionMock],
    ]);

    try {
      await expect(execute(globalThis.browser, client, () => 1)).rejects.toMatchObject({
        message: `Mock updates failed: ${errorA.message}; ${errorB.message}`,
        errors: [errorA, errorB],
      });
    } finally {
      vi.mocked(mockStore.getMocks).mockReset().mockReturnValue([]);
    }
  });

  it("should throw the script's error, not a mock update's, when both fail", async () => {
    const failingUpdate = vi.fn().mockRejectedValue(new Error('Native read failed for mock "electron.app.getName"'));
    const healthyUpdate = vi.fn();
    vi.mocked(mockStore.getMocks).mockReturnValue([
      ['electron.app.getName', { update: failingUpdate } as unknown as ElectronFunctionMock],
      ['electron.app.getPath', { update: healthyUpdate } as unknown as ElectronFunctionMock],
    ]);
    vi.mocked(client.send).mockResolvedValueOnce({
      result: {},
      exceptionDetails: { text: 'Uncaught', exception: { description: 'TypeError: x is undefined' } },
    } as never);

    try {
      await expect(execute(globalThis.browser, client, () => 1)).rejects.toMatchObject({
        message: 'TypeError: x is undefined',
      });
    } finally {
      vi.mocked(mockStore.getMocks).mockReset().mockReturnValue([]);
    }

    expect(failingUpdate).toHaveBeenCalledOnce();
    expect(healthyUpdate).toHaveBeenCalledOnce();
  });
});

describe('parsed function cache', () => {
  const client = {
    contextId: 9999,
    connect: vi.fn(),
    on: vi.fn(),
    send: vi.fn().mockResolvedValue({ result: { result: { value: 6 } } }),
  } as unknown as ElectronCdpBridge;

  beforeEach(() => {
    globalThis.browser = {} as WebdriverIO.Browser;
    clearParsedFunctionCache();
    vi.clearAllMocks();
  });

  it('should cache parsed function strings', async () => {
    const script = (_electron: unknown, a: number, b: number) => a + b;

    await execute(globalThis.browser, client, script, 1, 2);
    await execute(globalThis.browser, client, script, 3, 4);

    const calls = vi.mocked(client.send).mock.calls;
    const firstDecl = calls[0][1] as { functionDeclaration: string };
    const secondDecl = calls[1][1] as { functionDeclaration: string };

    expect(secondDecl.functionDeclaration).toBe(firstDecl.functionDeclaration);
  });

  it('should clear cache when clearParsedFunctionCache is called', async () => {
    const script = (_electron: unknown, a: number) => a * 2;

    await execute(globalThis.browser, client, script, 5);
    clearParsedFunctionCache();
    await execute(globalThis.browser, client, script, 10);

    expect(client.send).toHaveBeenCalledTimes(2);
  });
});
