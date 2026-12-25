import { browser, expect } from '@wdio/globals';

describe('Dioxus execute — advanced', () => {
  it('should execute expression string', async () => {
    expect(await browser.dioxus.execute('1 + 2 + 3')).toBe(6);
  });

  it('should pass positional args to a string script as `arguments`', async () => {
    expect(await browser.dioxus.execute('return arguments[0] + arguments[1]', 2, 3)).toBe(5);
  });

  it('should await in a string script that ends in a comment', async () => {
    expect(await browser.dioxus.execute('return await Promise.resolve(42); // note')).toBe(42);
  });

  it('should pass an element to a string script as its node', async () => {
    const body = await browser.$('body');
    expect(await browser.dioxus.execute('arguments[0].tagName', body)).toBe('BODY');
  });

  it('should execute multi-statement string', async () => {
    const r = await browser.dioxus.execute(`
      const x = 10;
      const y = 20;
      return x + y;
    `);
    expect(r).toBe(30);
  });

  it('should receive dioxus APIs even with no user args', async () => {
    const r = await browser.dioxus.execute((dx) => ({ hasInvoke: typeof dx?.invoke === 'function' }));
    expect(r.hasInvoke).toBe(true);
  });

  it('should forward multiple user args', async () => {
    const r = await browser.dioxus.execute((_dx, a, b, c) => [a, b, c], 'x', 'y', 'z');
    expect(r).toEqual(['x', 'y', 'z']);
  });

  it('should handle null / undefined return', async () => {
    expect(await browser.dioxus.execute('return null')).toBeNull();
    expect(await browser.dioxus.execute('return undefined')).toBeUndefined();
    expect(await browser.dioxus.execute(() => undefined)).toBeUndefined();
  });

  it('should throw for bridge errors surfaced in functions', async () => {
    await expect(
      browser.dioxus.execute((_dx, msg) => {
        throw new Error(msg as string);
      }, 'test-error'),
    ).rejects.toThrow('test-error');
  });

  it('should run later commands after a script that never settles times out', async () => {
    const { script } = await browser.getTimeouts();
    await browser.setTimeout({ script: 1000 });
    try {
      await expect(browser.dioxus.execute(() => new Promise(() => {}))).rejects.toThrow(/timed out/);

      expect(await browser.dioxus.execute('return 42')).toBe(42);
    } finally {
      await browser.setTimeout({ script });
    }
  });
});
