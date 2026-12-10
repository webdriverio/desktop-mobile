import { escapeUnsafeJsChars } from './injection.js';

export interface SerializedHandler {
  source: string;
  label?: string;
}

export function serializeHandler(fn: (...args: unknown[]) => unknown): SerializedHandler {
  return { source: fn.toString() };
}

// Returns JS source for a page script, so escape what could break out of it
export function safeJson(value: unknown): string {
  if (value instanceof Error) {
    return escapeUnsafeJsChars(JSON.stringify({ __wdioError: true, message: value.message }));
  }
  try {
    const json = JSON.stringify(value);
    return json === undefined ? 'undefined' : escapeUnsafeJsChars(json);
  } catch {
    return '"[unserializable]"';
  }
}
