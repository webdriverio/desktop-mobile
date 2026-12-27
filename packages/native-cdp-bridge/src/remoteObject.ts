/** CDP sends `NaN`, infinities, `-0` and BigInts as text in `unserializableValue`, because JSON can't hold them. */
export function remoteObjectValue(object: { value?: unknown; unserializableValue?: string }): unknown {
  const { value, unserializableValue } = object;
  if (unserializableValue === undefined) {
    return value;
  }
  return unserializableValue.endsWith('n') ? BigInt(unserializableValue.slice(0, -1)) : Number(unserializableValue);
}
