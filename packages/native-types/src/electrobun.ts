import type { Mock } from '@wdio/native-spy';
import type {
  AbstractFn,
  BaseServiceGlobalOptions,
  BaseServiceOptions,
  BrowserBase,
  MockOverride,
  MockResult,
  PerInstance,
  ServiceApiTarget,
  ServiceMockContext,
} from './shared.js';

// ============================================================================
// Electrobun-Specific Types
// ============================================================================

/**
 * Surface installed inside the Electrobun app's webview and injected as the
 * first argument of `browser.electrobun.execute()` callbacks. Electrobun is a
 * CDP-attach framework, so `execute` runs in a webview JS context via CDP
 * `Runtime.callFunctionOn`; this is the in-page handle exposed on
 * `window.__WDIO_ELECTROBUN__`.
 *
 * Kept intentionally open: the service currently injects an empty surface
 * (`{}`); in-page handles are added here as they are exposed.
 */
export interface ElectrobunAPIs {
  /** Optional log helpers, present when frontend log forwarding is wired. */
  log?: {
    trace?: (msg: string) => void;
    debug?: (msg: string) => void;
    info?: (msg: string) => void;
    warn?: (msg: string) => void;
    error?: (msg: string) => void;
  };
  [key: string]: unknown;
}

interface ElectrobunMockContext extends ServiceMockContext {
  results: MockResult[];
}

export interface ElectrobunMockInstance extends Omit<Mock, MockOverride> {
  mockImplementation(fn: AbstractFn): Promise<ElectrobunMock>;
  mockImplementationOnce(fn: AbstractFn): Promise<ElectrobunMock>;
  mockReturnValue(obj: unknown): Promise<ElectrobunMock>;
  mockReturnValueOnce(obj: unknown): Promise<ElectrobunMock>;
  mockResolvedValue(obj: unknown): Promise<ElectrobunMock>;
  mockResolvedValueOnce(obj: unknown): Promise<ElectrobunMock>;
  mockRejectedValue(obj: unknown): Promise<ElectrobunMock>;
  mockRejectedValueOnce(obj: unknown): Promise<ElectrobunMock>;
  mockClear(): Promise<ElectrobunMock>;
  mockReset(): Promise<ElectrobunMock>;
  mockRestore(): Promise<ElectrobunMock>;
  mockReturnThis(): Promise<ElectrobunMock>;
  /**
   * Runs `callbackFn` in the app's webview with `implFn` in place, then restores the previous implementation.
   * Resolves with the callback's result once it settles.
   */
  withImplementation<ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (eb: ElectrobunAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>>;
  mockName(name: string): ElectrobunMock;
  getMockName(): string;
  getMockImplementation(): AbstractFn | undefined;
  update(): Promise<ElectrobunMock>;
  __isElectrobunMock: boolean;
  mock: ElectrobunMockContext;
}

export interface ElectrobunMock<TArgs extends unknown[] = unknown[], TReturns = unknown>
  extends ElectrobunMockInstance {
  new (...args: TArgs): TReturns;
  (...args: TArgs): TReturns;
}

/**
 * Public `browser.electrobun.*` surface installed by `@wdio/electrobun-service`.
 *
 * Matches the shared cross-service surface (see the convergence standard in
 * AGENTS.md / the add-native-service skill). `emitEvent` is omitted in 0.x —
 * Electrobun's event bus lives in the Bun backend, which is not reachable over
 * CDP (routable in principle via the in-webview RPC socket; deferred).
 * `mockAll`/class-mock are Electron-only (no enumerable main-process API).
 */
export interface ElectrobunServiceAPI<Target extends ServiceApiTarget = 'instance'> {
  execute<R, A extends unknown[]>(
    script: string | ((eb: ElectrobunAPIs, ...a: A) => R),
    ...args: A
  ): Promise<PerInstance<Awaited<R>, Target>>;

  mock(target: string): Promise<ElectrobunMock>;
  isMockFunction(target: string): boolean;
  isMockFunction(fn: unknown): fn is ElectrobunMockInstance;
  /**
   * Clear the Electrobun mocks.
   *
   * @param target clear only this path, such as `'api'`, `'api.saveFile'` or `'api.save*'`
   */
  clearAllMocks(target?: string): Promise<void>;
  /**
   * Reset the Electrobun mocks.
   *
   * @param target reset only this path, such as `'api'`, `'api.saveFile'` or `'api.save*'`
   */
  resetAllMocks(target?: string): Promise<void>;
  /**
   * Restore the Electrobun mocks.
   *
   * @param target restore only this path, such as `'api'`, `'api.saveFile'` or `'api.save*'`
   */
  restoreAllMocks(target?: string): Promise<void>;

  /** Switch the active CDP target (window/webview) to the one labelled `label`. */
  switchWindow(label: string): Promise<void>;
  /**
   * List all live window/webview labels in registration order.
   * On the multiremote root, resolves with one list per instance, in instance order.
   */
  listWindows(): Promise<PerInstance<string[], Target>>;
  /**
   * Trigger a deeplink (custom-protocol URL) at the OS level so the Electrobun
   * app's registered `open-url` handler receives it. Use for testing the
   * production protocol-handler code path; rejects http/https/file URLs.
   *
   * macOS-only in 0.x — Electrobun registers URL schemes via `Info.plist`; the
   * Windows/Linux deeplink path is not yet supported upstream and rejects with
   * a documented-gap error.
   */
  triggerDeeplink(url: string): Promise<void>;
}

// Shared options Electrobun can't honour: Bun's backend output has no levels to filter on, and the service
// has no startup wait to time out.
type UnsupportedBaseOptions = 'backendLogLevel' | 'startTimeout';

/**
 * Electrobun-specific options merged from the shared base. Electrobun is a
 * CDP-attach framework (like Electron, unlike the Wry-based Tauri/Dioxus), so
 * there is no driver-provider config — the launcher spawns the app binary and
 * the worker attaches over CDP.
 */
export interface ElectrobunServiceOptions extends Omit<BaseServiceOptions, UnsupportedBaseOptions> {
  /** Test mode: `'native'` runs against a built Electrobun binary; `'browser'` runs the frontend against a dev server in plain Chrome. */
  mode?: 'native' | 'browser';
  /** When `mode === 'browser'`, the URL of the running dev server. */
  devServerUrl?: string;
  /** Extra environment variables to set on the spawned app process (native mode). */
  env?: Record<string, string>;
  /**
   * Force a specific CEF remote-debugging port. Normally unnecessary: the launcher
   * allocates a free port per worker and **pins** it by writing it into that
   * worker's bundle `build.json` (CEF reads the port from build.json, not from a
   * launch arg). Parallel/multiremote runs each get a distinct auto-allocated,
   * pinned port — set this only to force one instance onto a known fixed port.
   */
  remoteDebuggingPort?: number;
  /** Per-instance timeout in ms for the CDP port to open, and for each CDP request. @default 10000 */
  cdpConnectionTimeout?: number;
  /** Number of times to retry connecting once the CDP port is open. @default 3 */
  cdpConnectionRetryCount?: number;
  /** Interval in ms between CDP connection retries once the port is open. @default 100 */
  cdpConnectionRetryInterval?: number;
}

export interface ElectrobunServiceGlobalOptions extends Omit<BaseServiceGlobalOptions, 'backendLogLevel'> {
  mode?: 'native' | 'browser';
  devServerUrl?: string;
  env?: Record<string, string>;
  remoteDebuggingPort?: number;
  cdpConnectionTimeout?: number;
  cdpConnectionRetryCount?: number;
  cdpConnectionRetryInterval?: number;
}

/**
 * Capability shape for Electrobun apps. As a CDP-attach service the launcher
 * drives the app through Chromedriver attached to the CEF debugger port, so the
 * effective capability is `browserName: 'chrome'` + `goog:chromeOptions`; there
 * is no `electrobun:options` capability (CDP frameworks have no in-app plumbing).
 *
 * Declared as a plain interface — do NOT extend
 * `Capabilities.RequestedStandaloneCapabilities` (Rollup's TS plugin can't
 * extend dynamic-member interfaces). Intersect at the service level instead.
 */
export interface ElectrobunCapabilities {
  browserName?: 'chrome' | 'electrobun' | string;
  'goog:chromeOptions'?: Record<string, unknown>;
  'wdio:electrobunServiceOptions'?: ElectrobunServiceOptions;
}

/**
 * Browser extension for Electrobun service
 */
export interface ElectrobunBrowserExtension<Target extends ServiceApiTarget = 'instance'> extends BrowserBase {
  /**
   * Access the WebdriverIO Electrobun Service API.
   *
   * - {@link ElectrobunServiceAPI.clearAllMocks `browser.electrobun.clearAllMocks`} - Clear the Electrobun API mock functions
   * - {@link ElectrobunServiceAPI.execute `browser.electrobun.execute`} - Execute code in the Electrobun webview context
   * - {@link ElectrobunServiceAPI.isMockFunction `browser.electrobun.isMockFunction`} - Check if a value is an Electrobun mock or a command is mocked
   * - {@link ElectrobunServiceAPI.listWindows `browser.electrobun.listWindows`} - List the labels of all open windows
   * - {@link ElectrobunServiceAPI.mock `browser.electrobun.mock`} - Mock a function from the Electrobun API
   * - {@link ElectrobunServiceAPI.resetAllMocks `browser.electrobun.resetAllMocks`} - Reset the Electrobun API mock functions
   * - {@link ElectrobunServiceAPI.restoreAllMocks `browser.electrobun.restoreAllMocks`} - Restore the original Electrobun API functionality
   * - {@link ElectrobunServiceAPI.switchWindow `browser.electrobun.switchWindow`} - Switch WebDriver focus to another window
   * - {@link ElectrobunServiceAPI.triggerDeeplink `browser.electrobun.triggerDeeplink`} - Trigger a deeplink for testing protocol handlers
   */
  electrobun: ElectrobunServiceAPI<Target>;
}

declare global {
  interface Window {
    __WDIO_ELECTROBUN__?: {
      log?: ElectrobunAPIs['log'];
      [key: string]: unknown;
    };
  }
}
