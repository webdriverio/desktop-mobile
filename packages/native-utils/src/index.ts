import { createLogger } from './log.js';

export { installMockSyncOverride } from './commandOverride.js';
export { readConfig } from './config/read.js';
export {
  type DiagnosticResult,
  describeDisplay,
  diagnoseBinary,
  diagnoseDiskSpace,
  diagnoseDisplay,
  diagnoseLinuxDependencies,
  diagnosePlatform,
  diagnoseSharedLibraries,
  formatDiagnosticResults,
  type LinuxLibrary,
} from './diagnostics.js';
export { getEnv, mergeEnv } from './env.js';
export { errorMessage, severeServiceError } from './errors.js';
export type { LogArea } from './log.js';
export { MockCleanup, type MockCleanupPhase, mockCleanupSteps, widestMockOp } from './mockCleanup.js';
export { type BulkMockOpOptions, type MockLifecycleOp, runBulkMockOp, runThenSync } from './mockLifecycle.js';
export { targetMatcher, targetPattern } from './mockTarget.js';
export { isMultiremote } from './multiremote.js';
export { type NormalizedReadResult, readPackageUp, readPackageUpSync } from './package.js';
export {
  Err,
  isErr,
  isOk,
  map,
  mapErr,
  Ok,
  type Result,
  unwrap,
  unwrapOr,
  wrapAsync,
} from './result.js';
export {
  hasSemicolonOutsideQuotes,
  hasTopLevelArrow,
  isFunctionSource,
  type ScriptDetectOptions,
  startsWithFunctionKeyword,
  wrapStringScriptBody,
} from './script-detect.js';
export { selectExecutable, validateBinaryPaths } from './selectExecutable.js';
export { assertSerialisable, assertSerialisableArgs } from './serialisable.js';
export { standaloneRequestTimeout, standaloneServiceOptions } from './standalone.js';
export {
  BENIGN_TEARDOWN_ERROR_PATTERNS,
  boundedOnComplete,
  DEFAULT_TEARDOWN_TIMEOUT_MS,
  failStartup,
  isBenignTeardownError,
  PROCESS_TEARDOWN_TIMEOUT_MS,
  runBounded,
  safeDeleteSession,
} from './teardown.js';
export { getWebKitWebDriverInstallCommand, WEBKIT_WEBDRIVER_INSTALL_HINT } from './webkitWebDriver.js';
export { waitUntilWindowAvailable } from './window.js';
export { createLogger };
