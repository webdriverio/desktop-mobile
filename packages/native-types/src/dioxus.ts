import type { Mock } from '@wdio/native-spy';
import type {
  AbstractFn,
  BaseServiceGlobalOptions,
  BaseServiceOptions,
  BrowserBase,
  DriverProviderConfig,
  LogLevel,
  MockOverride,
  MockResult,
  PerInstance,
  ServiceApiTarget,
  ServiceMockContext,
  WithoutMockLifecycle,
} from './shared.js';

// ============================================================================
// Dioxus-Specific Types
// ============================================================================

/**
 * Dioxus driver provider.
 *
 * - `'embedded'` — wdio-dioxus-embedded-driver in-process WebDriver server
 *   (works on all platforms; the default).
 * - `'external'` — wdio-dioxus-driver subprocess. Not implemented yet: the
 *   launcher throws `SevereServiceError` on every platform. Windows and Linux
 *   support is webdriverio/desktop-mobile#713 (Linux also needs an upstream
 *   Dioxus change); macOS can't be supported.
 */
export type DioxusDriverProvider = 'external' | 'embedded';

/**
 * Bridge-installed APIs available inside the Dioxus app's webview. Mirrors
 * the surface `wdio-dioxus-bridge`'s guest-js bundle exposes on
 * `window.__WDIO_DIOXUS__`.
 */
export interface DioxusAPIs {
  /** Invoke a Rust command via the bridge's `wdio://` custom protocol. */
  invoke<T = unknown>(command: string, args?: unknown): Promise<T>;
  /** Optional log helpers — present when the bridge's log_bridge.rs is wired. */
  log?: {
    trace?: (msg: string) => Promise<void>;
    debug?: (msg: string) => Promise<void>;
    info?: (msg: string) => Promise<void>;
    warn?: (msg: string) => Promise<void>;
    error?: (msg: string) => Promise<void>;
  };
  [key: string]: unknown;
}

interface DioxusMockContext extends ServiceMockContext {
  results: MockResult[];
}

export interface DioxusMockInstance extends Omit<Mock, MockOverride> {
  mockImplementation(fn: AbstractFn): Promise<DioxusMock>;
  mockImplementationOnce(fn: AbstractFn): Promise<DioxusMock>;
  mockReturnValue(obj: unknown): Promise<DioxusMock>;
  mockReturnValueOnce(obj: unknown): Promise<DioxusMock>;
  mockResolvedValue(obj: unknown): Promise<DioxusMock>;
  mockResolvedValueOnce(obj: unknown): Promise<DioxusMock>;
  mockRejectedValue(obj: unknown): Promise<DioxusMock>;
  mockRejectedValueOnce(obj: unknown): Promise<DioxusMock>;
  mockClear(): Promise<DioxusMock>;
  mockReset(): Promise<DioxusMock>;
  mockRestore(): Promise<DioxusMock>;
  mockReturnThis(): Promise<DioxusMock>;
  /**
   * Runs `callbackFn` in the app's webview with `implFn` in place, then restores the previous implementation.
   * Resolves with the callback's result once it settles.
   */
  withImplementation<ReturnValue>(
    implFn: AbstractFn,
    callbackFn: (dx: DioxusAPIs) => ReturnValue,
  ): Promise<Awaited<ReturnValue>>;
  mockName(name: string): DioxusMock;
  getMockName(): string;
  getMockImplementation(): AbstractFn | undefined;
  update(): Promise<DioxusMock>;
  __isDioxusMock: boolean;
  mock: DioxusMockContext;
}

export interface DioxusMock<TArgs extends unknown[] = unknown[], TReturns = unknown> extends DioxusMockInstance {
  new (...args: TArgs): TReturns;
  (...args: TArgs): TReturns;
}

/**
 * Public `browser.dioxus.*` surface installed by `@wdio/dioxus-service`.
 *
 * Surface in PR3: `execute`, `mock`, the mock-lifecycle helpers, multi-window
 * APIs (`switchWindow`, `listWindows`), and `triggerDeeplink`. Per-call
 * execute options land in a later PR. `emitEvent` is deferred to v1.1 —
 * Dioxus has no native event bus.
 */
export interface DioxusServiceAPI<Target extends ServiceApiTarget = 'instance'> {
  /** On the multiremote root, runs the script in every instance and resolves with their results, in instance order. */
  execute<R, A extends unknown[]>(
    script: string | ((dx: DioxusAPIs, ...a: A) => R),
    ...args: A
  ): Promise<PerInstance<Awaited<R>, Target>>;

  mock(command: string): Promise<DioxusMock>;
  isMockFunction(target: string): boolean;
  isMockFunction(fn: unknown): fn is DioxusMockInstance;
  clearAllMocks(prefix?: string): Promise<void>;
  resetAllMocks(prefix?: string): Promise<void>;
  restoreAllMocks(prefix?: string): Promise<void>;

  /** Switch the WebDriver session to the window labelled `label`. */
  switchWindow(label: string): Promise<void>;
  /**
   * List all live window labels in registration order.
   * On the multiremote root, resolves with one list per instance, in instance order.
   */
  listWindows(): Promise<PerInstance<string[], Target>>;
  /**
   * Trigger a deeplink (custom-protocol URL) at the OS level so the Dioxus
   * app's registered protocol handler receives it. Use for testing the
   * production protocol-handler code path; rejects http/https/file URLs.
   *
   * @throws Error in a multiremote session where two instances run the same app
   */
  triggerDeeplink(url: string): Promise<void>;
}

export interface DioxusServiceOptions extends BaseServiceOptions, DriverProviderConfig {
  /** Test mode: `'native'` runs against a built Dioxus binary; `'browser'` runs the frontend against a Vite dev server in plain Chrome. */
  mode?: 'native' | 'browser';
  /** When `mode === 'browser'`, the URL of the running dev server. */
  devServerUrl?: string;

  driverProvider?: DioxusDriverProvider;
  /** Base port for the wdio-dioxus-driver process (`'external'` provider, not implemented yet). Defaults to 9515. */
  dioxusDriverPort?: number;
  /** Path override for wdio-dioxus-driver. Reserved for the `'external'` provider; currently ignored. */
  dioxusDriverPath?: string;
  /** Port for the embedded WebDriver server (when provider is 'embedded'). */
  embeddedPort?: number;
  /** Path to the Dioxus app binary. */
  appBinaryPath?: string;
  /** CLI args forwarded to the Dioxus app. A capability's `'dioxus:options'.args` replaces them. */
  appArgs?: string[];
  /** Environment variables for the driver subprocess. */
  env?: Record<string, string>;
  /** Auto-install wdio-dioxus-driver via cargo if missing. Reserved for `'external'`; currently ignored. */
  autoInstallDioxusDriver?: boolean;
  /** Auto-download msedgedriver on Windows. Reserved for the `'external'` provider; currently ignored. */
  autoDownloadEdgeDriver?: boolean;
  /** The window the embedded driver starts the session in. */
  windowLabel?: string;
  /** Backend log capture toggle. */
  captureBackendLogs?: boolean;
  /** Frontend log capture toggle. */
  captureFrontendLogs?: boolean;
  /** Minimum backend log level (default 'info'). */
  backendLogLevel?: LogLevel;
  /** Minimum frontend log level (default 'info'). */
  frontendLogLevel?: LogLevel;
  /** Overall app startup budget in ms for the embedded WebDriver server (default 60000). */
  startTimeout?: number;
  /** Embedded server status-poll timeout in ms (default 2000). */
  statusPollTimeout?: number;
}

export interface DioxusServiceGlobalOptions extends BaseServiceGlobalOptions, DriverProviderConfig {
  mode?: 'native' | 'browser';
  devServerUrl?: string;
  driverProvider?: DioxusDriverProvider;
  dioxusDriverPort?: number;
  dioxusDriverPath?: string;
  embeddedPort?: number;
  autoInstallDioxusDriver?: boolean;
  autoDownloadEdgeDriver?: boolean;
  windowLabel?: string;
  captureBackendLogs?: boolean;
  captureFrontendLogs?: boolean;
  /** Timeout for app startup in ms. A capability-level value takes precedence. */
  startTimeout?: number;
}

/**
 * Capability shape for Dioxus apps. Mirrors `'tauri:options'` /
 * `'wdio:tauriServiceOptions'` from `@wdio/tauri-service`.
 *
 * Intersect with `Capabilities.RequestedStandaloneCapabilities` at the
 * service-level when needed (see `@wdio/dioxus-service`'s session helpers).
 */
export interface DioxusCapabilities {
  browserName?: 'dioxus' | 'wry' | string;
  'dioxus:options'?: {
    application: string;
    /** CLI args for the app. Replaces `appArgs` when set. */
    args?: string[];
  };
  'wdio:dioxusServiceOptions'?: DioxusServiceOptions;
}

/** Every Dioxus service option: a standalone session reads them all from its capability. */
export type DioxusStandaloneServiceOptions = DioxusServiceOptions & DioxusServiceGlobalOptions;

/**
 * A capability for a standalone session, which reads every service option from it, service-level options included.
 */
export interface DioxusStandaloneCapability extends Omit<DioxusCapabilities, 'wdio:dioxusServiceOptions'> {
  'wdio:dioxusServiceOptions'?: WithoutMockLifecycle<DioxusStandaloneServiceOptions>;
}

/**
 * Browser extension for Dioxus service
 */
export interface DioxusBrowserExtension<Target extends ServiceApiTarget = 'instance'> extends BrowserBase {
  /**
   * Access the WebdriverIO Dioxus Service API.
   *
   * - {@link DioxusServiceAPI.clearAllMocks `browser.dioxus.clearAllMocks`} - Clear the Dioxus API mock functions
   * - {@link DioxusServiceAPI.execute `browser.dioxus.execute`} - Execute code in the Dioxus frontend context
   * - {@link DioxusServiceAPI.isMockFunction `browser.dioxus.isMockFunction`} - Check if a value is a Dioxus mock or a command is mocked
   * - {@link DioxusServiceAPI.listWindows `browser.dioxus.listWindows`} - List the labels of all open windows
   * - {@link DioxusServiceAPI.mock `browser.dioxus.mock`} - Mock a function from the Dioxus API
   * - {@link DioxusServiceAPI.resetAllMocks `browser.dioxus.resetAllMocks`} - Reset the Dioxus API mock functions
   * - {@link DioxusServiceAPI.restoreAllMocks `browser.dioxus.restoreAllMocks`} - Restore the original Dioxus API functionality
   * - {@link DioxusServiceAPI.switchWindow `browser.dioxus.switchWindow`} - Switch WebDriver focus to another window
   * - {@link DioxusServiceAPI.triggerDeeplink `browser.dioxus.triggerDeeplink`} - Trigger a deeplink for testing protocol handlers
   */
  dioxus: DioxusServiceAPI<Target>;
}

declare global {
  interface Window {
    __WDIO_DIOXUS__?: {
      invoke?: (cmd: string, args?: unknown) => Promise<unknown>;
      log?: DioxusAPIs['log'];
    };
  }
}
