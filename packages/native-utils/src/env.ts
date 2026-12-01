/**
 * Merge environment variables, each layer over the ones before it. On Windows variable names ignore case,
 * so a later `Path` replaces an earlier `PATH` rather than sitting beside it, where a child process would
 * pick whichever sorts first.
 */
export function mergeEnv(...layers: Array<Record<string, string | undefined> | undefined>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const keys = new Map<string, string>();
  const ignoreCase = process.platform === 'win32';
  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer ?? {})) {
      if (ignoreCase) {
        // Upper case, as Node compares the names when it drops duplicates from a child's environment
        const folded = key.toUpperCase();
        const existing = keys.get(folded);
        if (existing !== undefined && existing !== key) {
          delete env[existing];
        }
        keys.set(folded, key);
      }
      env[key] = value;
    }
  }
  return env;
}

/** Read an environment variable, ignoring the case of its name on Windows as `mergeEnv` does. */
export function getEnv(env: Record<string, string | undefined>, name: string): string | undefined {
  if (process.platform !== 'win32') {
    return env[name];
  }
  const folded = name.toUpperCase();
  return Object.entries(env).find(([key]) => key.toUpperCase() === folded)?.[1];
}
