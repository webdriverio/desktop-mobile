// browser.dioxus.execute implementation.
//
// Two entry points for browser-side JS:
//
//   - `execute`: the user-facing API. Accepts a function or a raw string
//     script. A function, or a string holding a function's source, is wrapped
//     so the user's callback receives `dx = window.__WDIO_DIOXUS__` as its
//     first arg. Any other string runs as an async function body, with the
//     args in `arguments`, and returns the value of a single expression.
//
//   - `runInterceptorScript`: calls DioxusAdapter's mock scripts, which are
//     function literals, with `window.__WDIO_DIOXUS__` as `dx`.
//
// No per-call windowLabel option yet (#722): scripts run in the current window.

import { runOnEachInstance } from '@wdio/native-core';
import type { DioxusAPIs } from '@wdio/native-types';
import { isFunctionSource, isMultiremote, wrapStringScriptBody } from '@wdio/native-utils';

// Sessions on the embedded driver, where execute() results come back in the envelope.
const embeddedBrowsers = new WeakSet<WebdriverIO.Browser>();

export function markAsEmbedded(browser: WebdriverIO.Browser): void {
  embeddedBrowsers.add(browser);
}

export async function execute<ReturnValue, InnerArguments extends unknown[] = unknown[]>(
  browser: WebdriverIO.Browser,
  script: string | ((dx: DioxusAPIs, ...args: InnerArguments) => ReturnValue),
  ...args: InnerArguments
): Promise<Awaited<ReturnValue>> {
  // The root's own execute would return every instance's envelope unopened, so each instance runs it instead
  if (isMultiremote(browser)) {
    return (await runOnEachInstance(browser as unknown as WebdriverIO.MultiRemoteBrowser, 'execute', (instance) =>
      execute(instance, script, ...args),
    )) as Awaited<ReturnValue>;
  }

  args.forEach((arg, index) => {
    // JSON.stringify drops these without throwing, so the script would get undefined or null.
    if (typeof arg === 'function' || typeof arg === 'symbol') {
      throw new Error(
        `[wdio-dioxus-service] browser.dioxus.execute argument at index ${index} is not JSON-serialisable ` +
          `(a ${typeof arg} can't be passed to a script).`,
      );
    }
  });

  let fnSource: string | undefined;
  if (typeof script === 'function') {
    fnSource = script.toString();
  } else if (isFunctionSource(script)) {
    fnSource = script;
  }

  const isEmbedded = embeddedBrowsers.has(browser);

  if (fnSource !== undefined) {
    // Inline the args as JSON literals rather than relying on `arguments`.
    // WDIO's exact wrapping of the string script is not contractually fixed
    // (older versions used `function() { ... }`, but modern wrappers may
    // emit arrow functions — and arrow functions have no own `arguments`
    // binding). Inlining keeps the call-site portable.
    //
    // The wrapper body itself stays synchronous (no top-level `await`), but
    // returns a Promise. Both driver paths await it before delivering the
    // result: the embedded driver via guest-js's AsyncFunction polling loop,
    // and the external driver via the W3C WebDriver executeScript spec which
    // requires drivers to resolve a returned promise before completing.
    const argsLiteral = args
      .map((a, i) => {
        try {
          return JSON.stringify(a) ?? 'undefined';
        } catch (err) {
          throw new Error(
            `[wdio-dioxus-service] browser.dioxus.execute argument at index ${i} is not JSON-serialisable ` +
              `(args are inlined into the script source via JSON.stringify). ` +
              `This typically means the value contains a circular reference or a BigInt. ` +
              `Underlying error: ${(err as Error).message}`,
          );
        }
      })
      .join(', ');
    // For the embedded driver the guest-js AsyncFunction loop awaits the
    // returned Promise. We resolve with {__wdio_value__: r} so undefined
    // (key absent in JSON.stringify) is distinguishable from null (key
    // present). External WebDriver resolves Promises natively; no envelope.
    const thenResolve = isEmbedded ? 'function(__r){resolve({__wdio_value__:__r});}' : 'resolve';
    const wrapped = `
      const userFn = (${fnSource}\n);
      const dx = window.__WDIO_DIOXUS__;
      if (!dx || typeof dx.invoke !== 'function') {
        throw new Error(
          '[wdio-dioxus-service] window.__WDIO_DIOXUS__.invoke is not installed. ' +
          'Did you forget to call wdio_dioxus::install(config) in your Dioxus main.rs?'
        );
      }
      return new Promise(function (resolve, reject) {
        try {
          Promise.resolve(userFn(dx, ${argsLiteral})).then(${thenResolve}, reject);
        } catch (e) {
          reject(e);
        }
      });
    `;
    const raw = await browser.execute(wrapped);
    return isEmbedded ? unwrapEnvelope<Awaited<ReturnValue>>(raw) : (raw as Awaited<ReturnValue>);
  }

  const envelope = isEmbedded ? '.then(function (r) { return { __wdio_value__: r }; })' : '';
  // The args go through the driver, which turns element references into nodes.
  const raw = await browser.execute(
    `return (async function () { ${wrapStringScriptBody(script as string)}}).apply(null, arguments)${envelope};`,
    ...args,
  );
  return isEmbedded ? unwrapEnvelope<Awaited<ReturnValue>>(raw) : (raw as Awaited<ReturnValue>);
}

// Errors come back in the envelope too, or a rejected script would surface as a
// WebDriver error quoting the whole script.
export async function runInterceptorScript<T>(browser: WebdriverIO.Browser, script: string): Promise<T> {
  const raw = await browser.execute(
    `return Promise.resolve().then(function () { return (${script})(window.__WDIO_DIOXUS__); }).then(` +
      'function (r) { return { __wdio_value__: r }; }, ' +
      'function (e) { return { __wdio_error__: e instanceof Error ? e.message : String(e) }; })',
  );
  // The multiremote root runs the script in every instance and returns one envelope each.
  return (Array.isArray(raw) ? raw.map(unwrapOrThrow) : unwrapOrThrow(raw)) as T;
}

function unwrapOrThrow(envelope: unknown): unknown {
  if (envelope !== null && typeof envelope === 'object' && '__wdio_error__' in envelope) {
    throw new Error(String(envelope.__wdio_error__));
  }
  return unwrapEnvelope(envelope);
}

// The envelope tells undefined from null: JSON drops an undefined property, so `{}` means undefined.
function unwrapEnvelope<T>(raw: unknown): T {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const envelope = raw as Record<string, unknown>;
    if ('__wdio_value__' in envelope) {
      return envelope.__wdio_value__ as T;
    }
    return undefined as unknown as T;
  }
  return raw as T;
}
