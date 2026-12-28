// Shared Appium-mobile plumbing consumed by @wdio/react-native-service and
// @wdio/flutter-service. The framework-specific JS-realm channel (RN's Hermes/CDP,
// Flutter's Dart VM Service) stays in each service package; everything here is the
// framework-agnostic Appium layer.

export type {
  AppiumDriverInstallResult,
  AppiumDriverInstallSuccess,
  EnsureAppiumDriverOptions,
} from './appiumDriverManager.js';
export {
  ensureAppiumDriver,
  getAppiumVersion,
  installAppiumDriver,
  isAppiumAvailable,
  listInstalledDrivers,
  resetInstalledCache,
} from './appiumDriverManager.js';
export type { MobileCapabilityConfig, MobileCapabilityOptions, MutableMobileCapability } from './capabilities.js';
export { prepareMobileCapability } from './capabilities.js';
export type { LogEntry } from './deviceLogs.js';
export { collectDeviceLogs, forwardDeviceLogs } from './deviceLogs.js';
export type { DeviceDescriptor } from './deviceManager.js';
export { applyBootCapDefaults, DeviceManager } from './deviceManager.js';
export type { DoctorCheck, DoctorConfig, DoctorOptions, Severity } from './doctor.js';
export {
  checkAppiumServiceConfigured,
  checkBuildIsDebug,
  checkCommandOnPath,
  checkPathExists,
  resolveDoctor,
  runDoctor,
} from './doctor.js';
export { SevereServiceError, unsupportedPlatform } from './errors.js';
export type { PrebuildWdaOptions } from './iosSetup.js';
export { pickIosUdid, prebuildWda, resolveIosUdid, resolveWdaProject, warmUpXcodeToolchain } from './iosSetup.js';
export type { MobileLauncherOptions } from './launcher.js';
export { flattenCaps, MobileBaseLauncher } from './launcher.js';
export { rejectMultiremote } from './multiremote.js';
export { getServiceOptionsFromCapability, mergeServiceOptions } from './serviceConfig.js';
export type { AppiumServerConnection, MobileSession, MobileSessionDeps, MobileSessionOptions } from './session.js';
export { createMobileSession } from './session.js';
export { listContexts, switchContext } from './switchContext.js';
export type { DeeplinkCapKeys } from './triggerDeeplink.js';
export { triggerDeeplink } from './triggerDeeplink.js';
export type { AppiumCompat, DriverSpec } from './versionMatrix.js';
export { APPIUM_MATRIX, driverSpecFor, supportedAppiumMajors } from './versionMatrix.js';
