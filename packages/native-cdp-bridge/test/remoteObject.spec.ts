import { describe, expect, it } from 'vitest';

import { remoteObjectValue } from '../src/remoteObject.js';

describe('remoteObjectValue', () => {
  it('should return the value of a serialisable result', () => {
    expect(remoteObjectValue({ value: { a: 1 } })).toEqual({ a: 1 });
    expect(remoteObjectValue({ value: null })).toBeNull();
    expect(remoteObjectValue({})).toBeUndefined();
  });

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['-0', -0],
    ['10n', 10n],
    ['-9007199254740993n', -9007199254740993n],
  ])('should convert an unserialisable %s', (unserializableValue, expected) => {
    expect(remoteObjectValue({ unserializableValue })).toBe(expected);
  });
});
