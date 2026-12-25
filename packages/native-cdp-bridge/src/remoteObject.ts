/**
 * The JavaScript value of a CDP result sent by value. CDP can't put `NaN`, `Infinity`, `-0` or a BigInt in JSON,
 * so it sends their source text in `unserializableValue` instead.
 */
export function remoteObjectValue(object: { value?: unknown; unserializableValue?: string }): unknown {
  const { value, unserializableValue } = object;
  if (unserializableValue === undefined) {
    return value;
  }
  return unserializableValue.endsWith('n') ? BigInt(unserializableValue.slice(0, -1)) : Number(unserializableValue);
}
