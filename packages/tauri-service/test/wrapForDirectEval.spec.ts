import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wrapScriptForDirectEval, wrapScriptForPluginIpc, wrapScriptForWebDriver } from '../src/wrapForDirectEval.js';

describe('wrapScriptForDirectEval', () => {
  describe('function-like scripts', () => {
    it('should wrap an arrow function', () => {
      const result = wrapScriptForDirectEval('(tauri, x) => x * 2', '[21]');
      expect(result).toContain('var __cb = arguments[arguments.length - 1]');
      expect(result).toContain(': [21];');
      expect(result).toContain('__wdio_tauri = { core: { invoke: __wdio_invoke } }');
      expect(result).toContain('await ((tauri, x) => x * 2\n)(__wdio_tauri, ...__wdio_args)');
      expect(result).toContain('__cb({ ok: true,');
      expect(result).toContain('__cb({ ok: false,');
    });

    it('should wrap a named function expression', () => {
      const result = wrapScriptForDirectEval('function myFn(tauri) { return 1; }', '[]');
      expect(result).toContain('var __cb = arguments[arguments.length - 1]');
      expect(result).toContain('await (function myFn(tauri) { return 1; }\n)(__wdio_tauri, ...__wdio_args)');
    });

    it('should wrap an async function', () => {
      const result = wrapScriptForDirectEval('async function fn(tauri) { return await fetch(); }', '[]');
      expect(result).toContain('await (async function fn(tauri) { return await fetch(); }\n)(__wdio_tauri');
    });

    it('should wrap an async arrow function', () => {
      const result = wrapScriptForDirectEval('async (tauri) => 42', '[]');
      expect(result).toContain('await (async (tauri) => 42\n)(__wdio_tauri');
    });

    it('should wrap a bare identifier arrow function', () => {
      const result = wrapScriptForDirectEval('x => x + 1', '[5]');
      expect(result).toContain('await (x => x + 1\n)(__wdio_tauri');
    });

    it('should wrap a bare identifier arrow function containing $', () => {
      const result = wrapScriptForDirectEval('t$ => t$.core', '[]');
      expect(result).toContain('await (t$ => t$.core\n)(__wdio_tauri');
    });

    it('should include mock-routing invoke block', () => {
      const result = wrapScriptForDirectEval('(tauri) => 1', '[]');
      expect(result).toContain('window.__wdio_mocks__');
      expect(result).toContain('mocks[cmd]');
      expect(result).toContain('__wdio_invoke_real');
    });

    it('should include __wdio_original_core__ wait loop', () => {
      const result = wrapScriptForDirectEval('(tauri) => 1', '[]');
      expect(result).toContain('window.__wdio_original_core__');
      expect(result).toContain('5s timeout');
    });

    it('should embed args JSON correctly', () => {
      const result = wrapScriptForDirectEval('(tauri, a, b) => a + b', '[1,"hello"]');
      expect(result).toContain(': [1,"hello"];');
    });

    it('should pass undef=true for undefined results', () => {
      const result = wrapScriptForDirectEval('(tauri) => 1', '[]');
      expect(result).toContain('undef: __result === undefined');
      expect(result).toContain('value: __result === undefined ? null : __result');
    });
  });

  describe('string expression scripts', () => {
    it('should wrap a simple expression', () => {
      const result = wrapScriptForDirectEval('1 + 2', '[]');
      expect(result).toContain('var __cb = arguments[arguments.length - 1]');
      expect(result).toContain('(async function() { return (1 + 2\n);}).apply(null, __wdio_args)');
      expect(result).toContain('__cb({ ok: true,');
    });

    it('should wrap a property access expression', () => {
      const result = wrapScriptForDirectEval('document.title', '[]');
      expect(result).toContain('(async function() { return (document.title\n);}).apply(null, __wdio_args)');
    });

    it('should embed args JSON', () => {
      const result = wrapScriptForDirectEval('arguments[0] * 2', '[21]');
      expect(result).toContain(': [21];');
    });
  });

  describe('string statement scripts', () => {
    it('should wrap a const declaration', () => {
      const result = wrapScriptForDirectEval('const x = 1; return x;', '[]');
      expect(result).toContain('(async function() { const x = 1; return x;\n}).apply(null, __wdio_args)');
    });

    it('should wrap a let declaration', () => {
      const result = wrapScriptForDirectEval('let x = 2; return x;', '[]');
      expect(result).toContain('(async function() { let x = 2; return x;\n}).apply(null, __wdio_args)');
    });

    it('should wrap an if statement', () => {
      const result = wrapScriptForDirectEval('if (true) { return 1; }', '[]');
      expect(result).toContain('(async function() { if (true) { return 1; }\n}).apply(null, __wdio_args)');
    });

    it('should wrap a script with semicolons as statement', () => {
      const result = wrapScriptForDirectEval('var x = 1; var y = 2; return x + y;', '[]');
      expect(result).toContain('(async function() { var x = 1; var y = 2; return x + y;\n}).apply(null, __wdio_args)');
    });

    it('should wrap a return statement', () => {
      const result = wrapScriptForDirectEval('return document.title', '[]');
      expect(result).toContain('(async function() { return document.title\n}).apply(null, __wdio_args)');
    });

    it('should NOT wrap return statement as expression', () => {
      const result = wrapScriptForDirectEval('return 42', '[]');
      expect(result).not.toContain('return return 42');
      expect(result).toContain('(async function() { return 42\n}).apply(null');
    });
  });

  describe('arguments', () => {
    // Runs a wrapped script as the plugin does: its arguments, then the done callback
    function run(wrapped: string, ...args: unknown[]): Promise<unknown> {
      return new Promise((resolve) => {
        new Function(wrapped).apply(null, [...args, resolve]);
      });
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('should use the arguments the plugin passes, such as an element it resolved from a reference', async () => {
      vi.stubGlobal('window', { __wdio_original_core__: { invoke: vi.fn() } });
      const element = { tagName: 'BUTTON' };

      const result = await run(
        wrapScriptForDirectEval('(tauri, el) => el', '[{"element-6066-11e4-a52e-4f735466cecf":"p-0"}]'),
        element,
      );

      expect(result).toEqual({ ok: true, value: element, undef: false });
      expect((result as { value: unknown }).value).toBe(element);
    });

    it('should use the inlined arguments when the plugin passes only the callback', async () => {
      vi.stubGlobal('window', { __wdio_original_core__: { invoke: vi.fn() } });

      await expect(run(wrapScriptForDirectEval('(tauri, a, b) => a + b', '[1,2]'))).resolves.toEqual({
        ok: true,
        value: 3,
        undef: false,
      });
    });

    it('should do the same for string scripts', async () => {
      const wrapped = wrapScriptForDirectEval('arguments[0] * 2', '[21]');

      await expect(run(wrapped)).resolves.toMatchObject({ value: 42 });
      await expect(run(wrapped, 5)).resolves.toMatchObject({ value: 10 });
    });

    it('should pass InvokeOptions through to real invoke for unmocked commands', async () => {
      const realInvoke = vi.fn().mockResolvedValue('ok');
      vi.stubGlobal('window', { __wdio_original_core__: { invoke: realInvoke } });

      const result = await run(
        wrapScriptForDirectEval(
          '(tauri) => tauri.core.invoke("get_secret", { id: 1 }, { headers: { "x-token": "abc" } })',
          '[]',
        ),
      );

      expect(result).toEqual({ ok: true, value: 'ok', undef: false });
      expect(realInvoke).toHaveBeenCalledWith('get_secret', { id: 1 }, { headers: { 'x-token': 'abc' } });
    });

    it('should pass only args to mocked commands even when InvokeOptions are provided', async () => {
      const realInvoke = vi.fn();
      const mockCmd = vi.fn().mockResolvedValue('mocked');
      vi.stubGlobal('window', {
        __wdio_original_core__: { invoke: realInvoke },
        __wdio_mocks__: { get_secret: mockCmd },
      });

      const result = await run(
        wrapScriptForDirectEval(
          '(tauri) => tauri.core.invoke("get_secret", { id: 1 }, { headers: { "x-token": "abc" } })',
          '[]',
        ),
      );

      expect(result).toEqual({ ok: true, value: 'mocked', undef: false });
      expect(mockCmd).toHaveBeenCalledWith({ id: 1 });
      expect(realInvoke).not.toHaveBeenCalled();
    });
  });

  describe('callback contract', () => {
    it('should always set up the __cb callback', () => {
      for (const script of ['(tauri) => 1', '1 + 1', 'return 1']) {
        const result = wrapScriptForDirectEval(script, '[]');
        expect(result).toContain('var __cb = arguments[arguments.length - 1]');
      }
    });

    it('should always call __cb on success', () => {
      for (const script of ['(tauri) => 1', '1 + 1', 'return 1']) {
        const result = wrapScriptForDirectEval(script, '[]');
        expect(result).toContain('__cb({ ok: true,');
      }
    });

    it('should always call __cb on error', () => {
      for (const script of ['(tauri) => 1', '1 + 1', 'return 1']) {
        const result = wrapScriptForDirectEval(script, '[]');
        expect(result).toContain('__cb({ ok: false,');
      }
    });
  });
});

// Runs a script as Execute Async Script does: a function body whose last argument is the callback.
function runInPage(
  { script, args }: { script: string; args: unknown[] },
  window: Record<string, unknown>,
  globals: Record<string, unknown> = {},
): Promise<{ ok: boolean; value?: unknown; undef?: boolean; message?: string }> {
  return new Promise((resolve) => {
    vm.runInNewContext(`(function () { ${script} }).apply(null, __args.concat([__done]))`, {
      window,
      __args: args,
      __done: resolve,
      setTimeout,
      ...globals,
    });
  });
}

function tauriWindow(label: string | undefined, ipcResult: () => Promise<unknown>) {
  return {
    __TAURI_INTERNALS__: label === undefined ? {} : { metadata: { currentWebview: { label } } },
    __wdio_original_core__: { invoke: vi.fn(async (cmd: string) => `real:${cmd}`) },
    __wdio_mocks__: { mocked_cmd: vi.fn(async () => 'mocked') },
    wdioTauri: { execute: vi.fn(ipcResult) },
  };
}

describe('wrapScriptForWebDriver', () => {
  // The driver turns element references in the arguments into elements, so they have to arrive as arguments
  it("should run the script in the page with the user's args as the script's own arguments", async () => {
    const wrapped = wrapScriptForWebDriver('(tauri, a, b) => a * b', [21, 2]);

    expect(wrapped.args).toEqual([[21, 2]]);
    expect(
      await runInPage(
        wrapped,
        tauriWindow('main', async () => 'ipc'),
      ),
    ).toEqual({ ok: true, value: 42, undef: false });
  });

  it('should route mocked and real commands, as on the other routes', async () => {
    const window = tauriWindow('main', async () => 'ipc');

    const outcome = await runInPage(
      wrapScriptForWebDriver('async ({ core }) => [await core.invoke("mocked_cmd"), await core.invoke("x")]', []),
      window,
    );

    expect(outcome).toEqual({ ok: true, value: ['mocked', 'real:x'], undef: false });
    expect(window.wdioTauri.execute).not.toHaveBeenCalled();
  });

  it('should run a string script in the page', async () => {
    expect(
      await runInPage(
        wrapScriptForWebDriver('return arguments[0] + 1', [41]),
        tauriWindow('main', async () => 'ipc'),
      ),
    ).toEqual({ ok: true, value: 42, undef: false });
  });

  it('should run a string script that ends in a line comment', async () => {
    const window = { ...tauriWindow('main', async () => 'ipc'), title: 'My App' };

    expect((await runInPage(wrapScriptForWebDriver('window.title // the title', []), window)).value).toBe('My App');
    expect((await runInPage(wrapScriptForWebDriver('return window.title // the title', []), window)).value).toBe(
      'My App',
    );
  });

  it("should run the script in the page when the chosen window is the page's own", async () => {
    const window = tauriWindow('main', async () => 'ipc');

    const outcome = await runInPage(wrapScriptForWebDriver('(tauri, a) => a * 2', [21], 'main'), window);

    expect(outcome).toEqual({ ok: true, value: 42, undef: false });
    expect(window.wdioTauri.execute).not.toHaveBeenCalled();
  });

  it('should send the script to another window through the plugin, with its args as JSON', async () => {
    const window = tauriWindow('main', async () => ({ from: 'popup' }));

    const outcome = await runInPage(wrapScriptForWebDriver('(tauri, a) => a', [1], 'popup'), window);

    expect(outcome).toEqual({ ok: true, value: { from: 'popup' }, undef: false });
    expect(window.wdioTauri.execute).toHaveBeenCalledWith(
      expect.stringContaining('(tauri, a) => a'),
      { windowLabel: 'popup' },
      '[1]',
    );
  });

  it('should use the plugin when the page has no webview metadata', async () => {
    expect(
      await runInPage(
        wrapScriptForWebDriver('() => 1', [], 'main'),
        tauriWindow(undefined, async () => 'ipc'),
      ),
    ).toEqual({ ok: true, value: 'ipc', undef: false });
  });

  it("should send the label and the plugin's inputs as data, ahead of the user's args", () => {
    expect(wrapScriptForWebDriver('(tauri, a) => a', ['</script>'], 'po"pup').args).toEqual([
      { label: 'po"pup', script: expect.stringContaining('(tauri, a) => a'), argsJson: '["</script>"]' },
      ['</script>'],
    ]);
  });

  it('should run a string script that starts with a newline or comment, or has a semicolon in a comment', async () => {
    const window = { ...tauriWindow('main', async () => 'ipc'), title: 'My App' };

    expect((await runInPage(wrapScriptForWebDriver('\n  window.title\n', []), window)).value).toBe('My App');
    expect((await runInPage(wrapScriptForWebDriver('// the title\nwindow.title', []), window)).value).toBe('My App');
    expect((await runInPage(wrapScriptForWebDriver('window.title // a; b', []), window)).value).toBe('My App');
  });

  it('should run a function source that ends in a line comment', async () => {
    expect(
      (
        await runInPage(
          wrapScriptForWebDriver('() => 42 // the answer', []),
          tauriWindow('main', async () => 'ipc'),
        )
      ).value,
    ).toBe(42);
  });

  it('should send the result as JSON would, leaving DOM nodes for the driver', async () => {
    const node = { nodeType: 1, id: 'counter' };
    const list = { 0: node, length: 1, [Symbol.iterator]: () => [node].values() };

    const outcome = await runInPage(
      wrapScriptForWebDriver(
        '() => ({ when: new Date(0), fn: () => 1, gone: undefined, nan: NaN, typed: new Uint8Array([1, 2]), el: window.el, list: window.list })',
        [],
      ),
      { ...tauriWindow('main', async () => 'ipc'), el: node, list },
    );

    const value = outcome.value as { el: unknown; list: unknown[] };
    expect(value).toEqual({
      when: '1970-01-01T00:00:00.000Z',
      nan: null,
      typed: [1, 2],
      el: node,
      list: [node],
    });
    expect(value.el).toBe(node);
    expect(value.list[0]).toBe(node);
  });

  it('should keep a key named __proto__, as JSON does', async () => {
    const outcome = await runInPage(
      wrapScriptForWebDriver('() => JSON.parse(\'{"__proto__":{"a":1},"b":2}\')', []),
      tauriWindow('main', async () => 'ipc'),
    );

    expect(Object.keys(outcome.value as object)).toEqual(['__proto__', 'b']);
  });

  it('should leave a result JSON rejects, such as a cycle, for the driver to report', async () => {
    const outcome = await runInPage(
      wrapScriptForWebDriver('() => { const a = { x: 1 }; a.self = a; return a; }', []),
      tauriWindow('main', async () => 'ipc'),
    );

    const value = outcome.value as { self: unknown };
    expect(value.self).toBe(value);
  });

  it("should report the script's error", async () => {
    expect(
      await runInPage(
        wrapScriptForWebDriver('() => { throw new Error("boom"); }', []),
        tauriWindow('main', async () => 'ipc'),
      ),
    ).toEqual({ ok: false, message: 'boom' });
  });

  it('should name the plugin and withGlobalTauri when core.invoke never appears', async () => {
    const window = { ...tauriWindow('main', async () => 'ipc'), __wdio_original_core__: undefined };
    let now = 0;
    // Each check of the clock moves it on a second, so the 5 s wait ends without waiting.
    const clock = { now: () => (now += 1000) };

    const outcome = await runInPage(wrapScriptForWebDriver('({ core }) => core.invoke("x")', []), window, {
      Date: clock,
      setTimeout: (fn: () => void) => fn(),
    });

    expect(outcome).toEqual({
      ok: false,
      message:
        'Tauri core.invoke not available after 5s timeout. Make sure the page loads @wdio/tauri-plugin and withGlobalTauri is enabled in tauri.conf.json',
    });
  });
});

describe('wrapScriptForPluginIpc', () => {
  it('should send the script, the window label and the args to the plugin as data, not source', async () => {
    const userScript = `() => "a${String.fromCharCode(0x2028)}b</script>"`;
    const window = tauriWindow('main', async () => ({ from: 'popup' }));

    const wrapped = wrapScriptForPluginIpc(userScript, '["</script>"]', 'po"pup');
    const outcome = await runInPage(wrapped, window);

    expect(wrapped.args).toEqual([
      { label: 'po"pup', script: expect.stringContaining(userScript), argsJson: '["</script>"]' },
    ]);
    expect(outcome).toEqual({ ok: true, value: { from: 'popup' }, undef: false });
    expect(window.wdioTauri.execute).toHaveBeenCalledWith(
      expect.stringContaining(userScript),
      { windowLabel: 'po"pup' },
      '["</script>"]',
    );
  });

  it('should send every script as an async function source, which the plugin recognises without compiling', async () => {
    const window = { title: 'My App', ...tauriWindow('main', async () => undefined) };

    await runInPage(wrapScriptForPluginIpc('window.title // a; b', '[]'), window);
    await runInPage(wrapScriptForPluginIpc('return arguments[0] + 1', '[41]'), window);
    await runInPage(wrapScriptForPluginIpc('(tauri, a, b) => [typeof tauri.core, a * b]', '[21, 2]'), window);

    const sent = window.wdioTauri.execute.mock.calls.map(([script]) => script as string);
    const callAsPlugin = (script: string, ...args: unknown[]) =>
      vm.runInNewContext(`(${script}\n)`, { window })({ core: {} }, ...args);
    expect(sent.every((script) => script.startsWith('async function'))).toBe(true);
    expect(await callAsPlugin(sent[0])).toBe('My App');
    expect(await callAsPlugin(sent[1], 41)).toBe(42);
    expect(await callAsPlugin(sent[2], 21, 2)).toEqual(['object', 42]);
  });

  it('should leave the window to the plugin when none is chosen', async () => {
    const window = tauriWindow('main', async () => 'ipc');

    await runInPage(wrapScriptForPluginIpc('() => 1', '[]'), window);

    expect(window.wdioTauri.execute).toHaveBeenCalledWith(expect.stringContaining('() => 1'), {}, '[]');
  });

  it("should report undefined from the plugin's marker", async () => {
    const outcome = await runInPage(
      wrapScriptForPluginIpc('() => undefined', '[]', 'popup'),
      tauriWindow('main', async () => ({ __wdio_undefined__: true })),
    );

    expect(outcome).toEqual({ ok: true, value: null, undef: true });
  });

  it.each([
    ['Failed to execute script: Execute error: boom', 'boom'],
    ['Failed to execute script: Window error: boom', 'Window error: boom'],
    ['boom', 'boom'],
  ])("should report the plugin's error without its prefix: %s", async (error, message) => {
    const outcome = await runInPage(
      wrapScriptForPluginIpc('() => 1', '[]', 'popup'),
      tauriWindow('main', async () => {
        throw new Error(error);
      }),
    );

    expect(outcome).toEqual({ ok: false, message });
  });

  it('should fail at once in a page without the plugin', async () => {
    expect(await runInPage(wrapScriptForPluginIpc('() => 1', '[]'), {})).toEqual({
      ok: false,
      message: 'window.wdioTauri is undefined',
    });
  });
});

// CrabNebula's macOS driver runs this on each argument, which throws on `null`
function crabNebulaMapArg(arg: unknown) {
  return typeof arg === 'object' && '__selector__' in (arg as object) && '__position__' in (arg as object);
}

describe('arguments sent to the driver', () => {
  it.each([
    ['the plugin, with no window chosen', wrapScriptForPluginIpc('(tauri, a) => a', '[null]')],
    ['the page', wrapScriptForWebDriver('(tauri, a) => a', [null])],
    ['the page, with a window chosen', wrapScriptForWebDriver('(tauri, a) => a', [null], 'main')],
  ])('should include no null on the way to %s', (_route, wrapped) => {
    // WebdriverIO sends the arguments as JSON, where undefined becomes null
    const sent: unknown[] = JSON.parse(JSON.stringify(wrapped.args));

    expect(() => sent.map(crabNebulaMapArg)).not.toThrow();
  });
});
