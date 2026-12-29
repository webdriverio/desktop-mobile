// biome-ignore-all lint/correctness/noUnusedVariables: the driver puts this file in each script it runs
// Replaces the W3C references in a script's arguments with their nodes, at any depth, as chromedriver does.
// `vars` maps each reference ID to the name on `window` that holds its node.
function __wdioScriptArgs(args, vars) {
  const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';
  const SHADOW_KEY = 'shadow-6066-11e4-a52e-4f735466cecf';

  function resolve(arg) {
    if (arg === null || typeof arg !== 'object') {
      return arg;
    }
    if (Array.isArray(arg)) {
      return arg.map(resolve);
    }
    if (ELEMENT_KEY in arg) {
      const element = window[vars[arg[ELEMENT_KEY]]];
      if (!element?.isConnected) {
        throw '__wdio_stale__';
      }
      return element;
    }
    if (SHADOW_KEY in arg) {
      const root = window[vars[arg[SHADOW_KEY]]];
      if (!root?.isConnected) {
        throw '__wdio_detached__';
      }
      return root;
    }
    return Object.fromEntries(Object.entries(arg).map(([key, value]) => [key, resolve(value)]));
  }

  return args.map(resolve);
}
