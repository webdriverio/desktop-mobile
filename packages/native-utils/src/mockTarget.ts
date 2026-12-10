/**
 * The names a bulk mock method's target covers. A target without `*` matches a name equal to it, or starting with it
 * and a `.`. A `*` matches any characters, and every other character matches literally.
 */
export function targetPattern(target: string): RegExp {
  const parts = target.split('*').map(escapeRegExp);
  return new RegExp(parts.length > 1 ? `^${parts.join('[\\s\\S]*')}$` : `^${parts[0]}(?:\\.[\\s\\S]*)?$`);
}

/**
 * A `runBulkMockOp` matcher for `target`, or `undefined`, which matches every mock, when there's no target. With a
 * `namespace`, mock names start with `<namespace>.` and the target matches the rest.
 */
export function targetMatcher(target: string | undefined, namespace?: string): ((name: string) => boolean) | undefined {
  if (!target) {
    return undefined;
  }
  const pattern = targetPattern(target);
  if (!namespace) {
    return (name) => pattern.test(name);
  }
  const prefix = `${namespace}.`;
  return (name) => name.startsWith(prefix) && pattern.test(name.slice(prefix.length));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
