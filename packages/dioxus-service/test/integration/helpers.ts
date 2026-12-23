import { vi } from 'vitest';

export type OverrideFn = (
  this: unknown,
  originalCommand: (...args: readonly unknown[]) => Promise<unknown>,
  ...args: readonly unknown[]
) => Promise<unknown>;

export interface FakeBrowser {
  url: ReturnType<typeof vi.fn>;
  execute: ReturnType<typeof vi.fn>;
  overwriteCommand: ReturnType<typeof vi.fn>;
  /** Mirrors webdriverio's browser.isBidi — gates the BiDi preload path in browser mode. */
  isBidi: boolean;
  /** Mirrors the BiDi script.addPreloadScript command; resolves with a fake preload id. */
  scriptAddPreloadScript: ReturnType<typeof vi.fn>;
  /** Mirrors the BiDi script.removePreloadScript command. */
  scriptRemovePreloadScript: ReturnType<typeof vi.fn>;
  isMultiremote: boolean;
  dioxus: Record<string, unknown>;
  overrides: Map<string, OverrideFn>;
  /**
   * Invoke a registered command override (e.g. the patched `url`). The optional
   * `ownerBrowser` is set as `this.browser` inside the override.
   */
  triggerCommand: (name: string, ...args: readonly unknown[]) => Promise<unknown>;
}

export function createFakeBrowser({ isBidi = false }: { isBidi?: boolean } = {}): FakeBrowser {
  const overrides = new Map<string, OverrideFn>();
  const browser = {
    url: vi.fn().mockResolvedValue(undefined),
    execute: vi.fn().mockResolvedValue(undefined),
    isBidi,
    scriptAddPreloadScript: vi.fn().mockResolvedValue({ script: 'preload-id' }),
    scriptRemovePreloadScript: vi.fn().mockResolvedValue(undefined),
    overwriteCommand: vi.fn((name: string, fn: OverrideFn, options?: unknown) => {
      // overwriteCommand rejects a boolean third argument.
      if (typeof options === 'boolean') {
        throw new Error("overwriteCommand doesn't take a boolean third argument.");
      }
      overrides.set(name, fn);
      // Mirror webdriverio: overwriting a browser command (e.g. url — read-only in wdio >=9.27,
      // hence overwriteCommand) replaces it, calling through to the original.
      if (name === 'url') {
        const original = browser.url as unknown as (...args: readonly unknown[]) => Promise<unknown>;
        browser.url = vi.fn((...args: readonly unknown[]) => fn.call(browser, original, ...args));
      }
    }),
    isMultiremote: false,
    dioxus: {} as Record<string, unknown>,
    overrides,
    triggerCommand: (name: string, ...args: readonly unknown[]) => {
      const fn = overrides.get(name);
      if (!fn) {
        throw new Error(`No override registered for command "${name}"`);
      }
      const originalCommand = vi.fn().mockResolvedValue(undefined);
      return fn.call(browser, originalCommand, ...args);
    },
  };
  return browser;
}

export function createFakeMultiremoteBrowser(
  instanceNames: string[],
  { isBidi = false }: { isBidi?: boolean } = {},
): {
  root: FakeBrowser;
  instances: Map<string, FakeBrowser>;
} {
  const instances = new Map<string, FakeBrowser>();
  for (const name of instanceNames) {
    instances.set(name, createFakeBrowser({ isBidi }));
  }
  const root = Object.assign(createFakeBrowser({ isBidi }), {
    isMultiremote: true,
    instances: instanceNames,
    getInstance: (name: string) => {
      const instance = instances.get(name);
      if (!instance) {
        throw new Error(`No multiremote instance "${name}"`);
      }
      return instance;
    },
  });
  return { root, instances };
}
