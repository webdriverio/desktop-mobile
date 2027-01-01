/**
 * Throws if `value` is a function or symbol. JSON.stringify drops those without throwing, so the app would get
 * `undefined` or `null` instead.
 *
 * @param label - what the value is, to open the error message.
 */
export function assertSerialisable(value: unknown, label: string): void {
  if (typeof value === 'function' || typeof value === 'symbol') {
    throw new Error(`${label} is not JSON-serialisable (a ${typeof value} can't be sent to the app).`);
  }
}

/** Runs `assertSerialisable` on each argument of `command`, naming the index of the one that fails. */
export function assertSerialisableArgs(args: readonly unknown[], command: string): void {
  args.forEach((arg, index) => {
    assertSerialisable(arg, `${command} argument at index ${index}`);
  });
}
