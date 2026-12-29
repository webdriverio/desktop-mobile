import { describe, expect, it, vi } from 'vitest';

import { execute, markAsEmbedded, runInterceptorScript } from '../../src/commands/execute.js';
import { makeWebviewBrowser } from '../fakeWebview.js';
import { createFakeMultiremote } from './multiremoteFakes.js';

function browserStub(returnValue: unknown = undefined): WebdriverIO.Browser {
  const execute = vi.fn().mockResolvedValue(returnValue);
  return { execute } as unknown as WebdriverIO.Browser;
}

function embeddedBrowserStub(returnValue: unknown = undefined): WebdriverIO.Browser {
  const browser = browserStub(returnValue);
  markAsEmbedded(browser);
  return browser;
}

describe('execute command', () => {
  it('should run other string scripts as an async function body with the args in `arguments`', async () => {
    const run = async (script: string, ...args: unknown[]): Promise<unknown> => {
      const browser = browserStub();
      vi.mocked(browser.execute).mockImplementation(async (source, ...forwarded) =>
        new Function(source as string)(...forwarded),
      );
      return execute(browser, script, ...args);
    };

    expect(await run('return arguments[0] + arguments[1]', 2, 3)).toBe(5);
    expect(await run('arguments[0] * 2', 21)).toBe(42);
    expect(await run('const n = arguments[0]; return n * 2; // note', 21)).toBe(42);
    expect(await run('await Promise.resolve(arguments[0])', 42)).toBe(42);
  });

  it('should call string function sources with dx and the positional args', async () => {
    const run = async (script: string, ...args: unknown[]): Promise<unknown> => {
      const browser = browserStub();
      await execute(browser, script, ...args);
      const [wrapped, ...forwarded] = vi.mocked(browser.execute).mock.calls[0] as [string, ...unknown[]];
      expect(forwarded).toEqual([]);
      const dx = { invoke: (_cmd: string, n: number) => n + 1 };
      return new Function('window', wrapped)({ __WDIO_DIOXUS__: dx });
    };

    expect(await run('(dx, n) => dx.invoke("echo", n)', 41)).toBe(42);
    expect(await run('dx => dx.invoke("echo", 41)')).toBe(42);
    expect(await run('// note\nfunction (dx, n) { return dx.invoke("echo", n); }', 41)).toBe(42);
    expect(await run('async (dx) => dx.invoke("echo", 41) // done')).toBe(42);
  });

  it('should wrap a function script with the dx-injection scaffold', async () => {
    const browser = browserStub('value');

    await execute(
      browser,
      function userFn(dx, x: number) {
        return dx.invoke('echo', x);
      },
      42,
    );

    const [wrappedScript, ...forwardedArgs] = vi.mocked(browser.execute).mock.calls[0] as [string, ...unknown[]];
    expect(typeof wrappedScript).toBe('string');
    expect(wrappedScript).toContain('window.__WDIO_DIOXUS__');
    expect(wrappedScript).toContain('userFn');
    expect(wrappedScript).toContain('dx.invoke');
    // Args are inlined into the wrapper script as JSON literals — no extra
    // positional args are forwarded to browser.execute. This keeps the
    // wrapper portable across WDIO versions that may wrap the script body
    // in an arrow function (where `arguments` would be unavailable).
    expect(forwardedArgs).toEqual([]);
    expect(wrappedScript).toContain('userFn(dx, 42)');
  });

  it('should embed an error message when the bridge is not installed', async () => {
    const browser = browserStub();
    await execute(browser, (dx) => dx.invoke('__ping'));

    const [wrappedScript] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(wrappedScript).toContain('window.__WDIO_DIOXUS__.invoke is not installed');
    expect(wrappedScript).toContain('wdio_dioxus::install(config)');
  });

  it('should unwrap the embedded envelope for function-form scripts', async () => {
    const browser = embeddedBrowserStub({ __wdio_value__: { hello: 'world' } });
    await expect(execute(browser, (_dx) => ({ hello: 'world' }))).resolves.toEqual({ hello: 'world' });
  });

  it('should return a plain object as-is on the external driver path (string-form)', async () => {
    const browser = browserStub({ hello: 'world' });
    await expect(execute(browser, 'return {}')).resolves.toEqual({ hello: 'world' });
  });

  it('should return a plain object as-is on the external driver path (function-form)', async () => {
    const browser = browserStub({ hello: 'world' });
    await expect(execute(browser, (_dx) => ({ hello: 'world' }))).resolves.toEqual({ hello: 'world' });
  });

  it('should return undefined when embedded function-form returns undefined', async () => {
    const browser = embeddedBrowserStub({});
    await expect(execute(browser, (_dx) => undefined)).resolves.toBeUndefined();
  });

  it('should return null when embedded function-form returns null', async () => {
    const browser = embeddedBrowserStub({ __wdio_value__: null });
    await expect(execute(browser, (_dx) => null)).resolves.toBeNull();
  });

  it('should tell undefined from null in string scripts on the embedded driver', async () => {
    const browser = embeddedBrowserStub();
    vi.mocked(browser.execute).mockImplementation(async (source, ...forwarded) => {
      const result = await new Function(source as string)(...forwarded);
      return JSON.parse(JSON.stringify(result ?? null));
    });

    await expect(execute(browser, 'return undefined')).resolves.toBeUndefined();
    await expect(execute(browser, 'const n = 1;')).resolves.toBeUndefined();
    await expect(execute(browser, 'return null')).resolves.toBeNull();
    await expect(execute(browser, '({ a: arguments[0] })', 1)).resolves.toEqual({ a: 1 });
    await expect(execute(browser, 'throw new Error("boom")')).rejects.toThrow('boom');
  });

  it('should inline multiple positional args as JSON into the wrapper', async () => {
    const browser = browserStub();
    await execute(browser, (_dx, _a: number, _b: string, _c: boolean) => null, 1, 'two', true);

    const [wrappedScript, ...forwarded] = vi.mocked(browser.execute).mock.calls[0] as [string, ...unknown[]];
    // No forwarded positional args — they're inlined into the wrapper.
    expect(forwarded).toEqual([]);
    expect(wrappedScript).toContain('userFn(dx, 1, "two", true)');
  });

  it('should JSON-serialise complex args inline', async () => {
    const browser = browserStub();
    await execute(browser, (_dx, _payload: { greeting: string }) => null, { greeting: 'hello' });

    const [wrappedScript] = vi.mocked(browser.execute).mock.calls[0] as [string];
    expect(wrappedScript).toContain('userFn(dx, {"greeting":"hello"})');
  });

  it('should throw a service-attributed error when an arg is not JSON-serialisable', async () => {
    const browser = browserStub();
    const circular: { self?: unknown } = {};
    circular.self = circular;

    await expect(execute(browser, (_dx, _p: unknown) => null, 'ok', circular)).rejects.toThrow(
      /\[wdio-dioxus-service\].*argument at index 1 is not JSON-serialisable/,
    );
    expect(browser.execute).not.toHaveBeenCalled();
  });

  it.each([
    ['function', () => 1],
    ['symbol', Symbol('s')],
  ])('should reject a %s argument for function and string scripts', async (type, arg) => {
    const browser = browserStub();
    const message = `argument at index 1 is not JSON-serialisable (a ${type}`;

    await expect(execute(browser, (_dx, _a: unknown, _b: unknown) => null, 'ok', arg)).rejects.toThrow(message);
    await expect(execute(browser, 'return arguments[1]', 'ok', arg)).rejects.toThrow(message);
    expect(browser.execute).not.toHaveBeenCalled();
  });
});

describe('execute on the multiremote root', () => {
  it("should run a function script in each instance and unwrap each instance's result", async () => {
    const { root, browserA, browserB } = createFakeMultiremote();
    markAsEmbedded(browserA);
    markAsEmbedded(browserB);
    vi.mocked(browserA.execute).mockResolvedValue({ __wdio_value__: { id: 'a' } });
    vi.mocked(browserB.execute).mockResolvedValue({});

    const result = await execute(root as unknown as WebdriverIO.Browser, (_dx, n: number) => n, 1);

    expect(result).toEqual([{ id: 'a' }, undefined]);
    expect(root.execute).not.toHaveBeenCalled();
    expect(vi.mocked(browserB.execute).mock.calls[0][0]).toContain('userFn(dx, 1)');
  });

  it('should pass a string script to each instance', async () => {
    const { root, browserA, browserB } = createFakeMultiremote();
    vi.mocked(browserA.execute).mockResolvedValue('a');
    vi.mocked(browserB.execute).mockResolvedValue('b');

    await expect(execute(root as unknown as WebdriverIO.Browser, 'return 1', 'arg')).resolves.toEqual(['a', 'b']);
    expect(browserA.execute).toHaveBeenCalledWith(expect.stringContaining('return 1'), 'arg');
    expect(browserB.execute).toHaveBeenCalledWith(expect.stringContaining('return 1'), 'arg');
  });

  it('should reject naming the instance the script failed in, with its error as the cause', async () => {
    const { root, browserA, browserB } = createFakeMultiremote();
    const cause = new Error('script error');
    vi.mocked(browserA.execute).mockResolvedValue('a');
    vi.mocked(browserB.execute).mockRejectedValue(cause);

    await expect(execute(root as unknown as WebdriverIO.Browser, 'return 1')).rejects.toMatchObject({
      message: 'execute failed on browserB: script error',
      cause,
    });
  });

  it('should wait for every instance and name each one the script failed in', async () => {
    const { root, browserA, browserB } = createFakeMultiremote();
    const slow = Promise.withResolvers<never>();
    vi.mocked(browserA.execute).mockRejectedValue(new Error('a broke'));
    vi.mocked(browserB.execute).mockReturnValue(slow.promise);
    const onRejected = vi.fn();
    const result = execute(root as unknown as WebdriverIO.Browser, 'return 1').catch(onRejected);

    await new Promise((resolve) => setImmediate(resolve));
    expect(onRejected).not.toHaveBeenCalled();
    slow.reject(new Error('b broke'));
    await result;

    const error = onRejected.mock.calls[0][0] as AggregateError;
    expect(error).toBeInstanceOf(AggregateError);
    expect(error.message).toBe('execute failed on browserA: a broke; browserB: b broke');
  });
});

describe('runInterceptorScript', () => {
  it('should call the script with dx and resolve with its settled result', async () => {
    const browser = makeWebviewBrowser({ __WDIO_DIOXUS__: { platform: 'test' } });

    await expect(
      runInterceptorScript(browser, 'async (dx) => { await Promise.resolve(); return dx.platform; }'),
    ).resolves.toBe('test');
  });

  it("should reject with the script's error message when it rejects", async () => {
    const browser = makeWebviewBrowser({});

    await expect(runInterceptorScript(browser, 'async () => { throw new Error("boom"); }')).rejects.toMatchObject({
      message: 'boom',
    });
  });

  it("should reject with the script's error message when it throws synchronously", async () => {
    const browser = makeWebviewBrowser({});

    await expect(runInterceptorScript(browser, '() => { throw new Error("boom"); }')).rejects.toMatchObject({
      message: 'boom',
    });
  });

  it('should resolve with one result per instance on the multiremote root', async () => {
    const browser = browserStub([{ __wdio_value__: 'a' }, {}]);

    await expect(runInterceptorScript(browser, '() => "a"')).resolves.toEqual(['a', undefined]);
  });

  it('should reject when the script rejects in any instance on the multiremote root', async () => {
    const browser = browserStub([{ __wdio_value__: 'a' }, { __wdio_error__: 'boom' }]);

    await expect(runInterceptorScript(browser, '() => "a"')).rejects.toMatchObject({ message: 'boom' });
  });

  it("should resolve with the envelope's value", async () => {
    const browser = browserStub({ __wdio_value__: { calls: [['a']], results: [], invocationCallOrder: [1] } });
    const result = await runInterceptorScript(browser, '(_dx) => ({ calls: [["a"]] })');
    expect(result).toEqual({ calls: [['a']], results: [], invocationCallOrder: [1] });
  });

  it('should resolve with undefined when the envelope is empty', async () => {
    const browser = browserStub({});
    await expect(runInterceptorScript(browser, '() => undefined')).resolves.toBeUndefined();
  });
});
