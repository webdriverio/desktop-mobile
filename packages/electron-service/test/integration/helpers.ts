import type { ElectronFunctionMock } from '@wdio/native-types';
import { vi } from 'vitest';

export type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

export function defer<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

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
  electron: Record<string, unknown>;
  overrides: Map<string, OverrideFn>;
  /**
   * Invoke a registered command override. The optional `ownerBrowser` is set
   * as `this.browser` inside the override — use this to simulate WDIO's
   * multiremote behaviour where the override fires on a root-installed
   * registration but `this.browser` is the per-instance owning session.
   */
  triggerCommand: (name: string, ownerBrowser?: WebdriverIO.Browser) => Promise<unknown>;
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
      // hence overwriteCommand) replaces it, calling through to the original. Element commands
      // like click are exercised via triggerCommand instead, so only url needs live wiring here.
      if (name === 'url') {
        const original = browser.url as unknown as (...args: readonly unknown[]) => Promise<unknown>;
        browser.url = vi.fn((...args: readonly unknown[]) => fn.call(browser, original, ...args));
      }
    }),
    electron: {} as Record<string, unknown>,
    overrides,
    triggerCommand: (name: string, ownerBrowser?: WebdriverIO.Browser) => {
      const fn = overrides.get(name);
      if (!fn) {
        throw new Error(`No override registered for command "${name}"`);
      }
      const originalCommand = vi.fn().mockResolvedValue(undefined);
      const ctx = ownerBrowser ? { browser: ownerBrowser } : {};
      return fn.call(ctx, originalCommand);
    },
  };
  return browser;
}

export interface FakeMultiremoteBrowser extends FakeBrowser {
  isMultiremote: true;
  instances: string[];
  getInstance: (name: string) => FakeBrowser;
}

/** A multiremote root and its instances, each requested with the given capabilities. */
export function createFakeMultiremoteBrowser(
  instanceCaps: Record<string, WebdriverIO.Capabilities>,
  { isBidi = false }: { isBidi?: boolean } = {},
): {
  root: FakeMultiremoteBrowser;
  instances: Map<string, FakeBrowser>;
} {
  const instances = new Map<string, FakeBrowser>();
  for (const [name, caps] of Object.entries(instanceCaps)) {
    instances.set(name, Object.assign(createFakeBrowser({ isBidi }), { requestedCapabilities: caps }));
  }
  const root = Object.assign(createFakeBrowser({ isBidi }), {
    isMultiremote: true as const,
    instances: [...instances.keys()],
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

export interface FakeMock {
  mock: ElectronFunctionMock;
  update: ReturnType<typeof vi.fn>;
}

/**
 * Create a fake mock whose `update()` resolves immediately by default. Tests
 * that need controllable timing can override via `.mockImplementationOnce`,
 * `.mockResolvedValueOnce`, or `.mockRejectedValueOnce`.
 */
export function createFakeMock(name: string): FakeMock {
  const update = vi.fn(async () => undefined);
  const mock = {
    getMockName: () => name,
    update,
  } as unknown as ElectronFunctionMock;
  return { mock, update };
}

/**
 * Flush the microtask queue. Two `setImmediate` flushes cover .then().then() chains.
 */
export async function flushMicrotasks(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
  await new Promise<void>((resolve) => setImmediate(resolve));
}
