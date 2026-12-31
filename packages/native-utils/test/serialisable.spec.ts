import { describe, expect, it } from 'vitest';
import { assertSerialisableArgs } from '../src/serialisable.js';

describe('assertSerialisableArgs', () => {
  it.each([
    ['function', () => 1],
    ['symbol', Symbol('s')],
  ])('should name the command, index and type of a %s argument', (type, arg) => {
    expect(() => assertSerialisableArgs(['ok', arg], 'browser.x.execute')).toThrow(
      `browser.x.execute argument at index 1 is not JSON-serialisable (a ${type}`,
    );
  });

  it('should accept every other type of argument', () => {
    expect(() =>
      assertSerialisableArgs([undefined, null, 0, '', false, [1], { a: 1 }], 'browser.x.execute'),
    ).not.toThrow();
  });
});
