import { executeDeeplinkCommand, getPlatformCommand, validateDeeplinkUrl } from '@wdio/native-core';
import type { ElectronServiceGlobalOptions } from '@wdio/native-types';
import { createLogger, isMultiremote } from '@wdio/native-utils';

const log = createLogger('electron-service', 'service');

/**
 * Context interface for the triggerDeeplink command.
 * Provides access to service configuration and state.
 */
interface ServiceContext {
  browser?: WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;
  globalOptions: ElectronServiceGlobalOptions;
  userDataDir?: string;
  instancesShareApp?: boolean;
}

/**
 * Appends the user data directory as a query parameter to the deeplink URL.
 * This is required on Windows to ensure the deeplink reaches the test instance.
 *
 * @param url - The deeplink URL
 * @param userDataDir - The user data directory path
 * @returns The modified URL with userData parameter
 *
 * @example
 * ```ts
 * appendUserDataDir('myapp://test', '/tmp/user-data');
 * // Returns 'myapp://test?userData=/tmp/user-data'
 *
 * appendUserDataDir('myapp://test?foo=bar', '/tmp/user-data');
 * // Returns 'myapp://test?foo=bar&userData=/tmp/user-data'
 * ```
 */
export function appendUserDataDir(url: string, userDataDir: string): string {
  const parsedUrl = new URL(url);

  // Check if userData parameter already exists
  if (parsedUrl.searchParams.has('userData')) {
    log.warn(`URL already contains a userData parameter. It will be overwritten with: ${userDataDir}`);
  }

  // Append or overwrite the userData parameter
  parsedUrl.searchParams.set('userData', userDataDir);

  return parsedUrl.toString();
}

/**
 * Triggers a deeplink to the Electron application for testing protocol handlers.
 *
 * On Windows, this automatically appends the test instance's user-data-dir to ensure
 * the deeplink reaches the correct instance. On macOS and Linux, it works transparently.
 *
 * @param this - Service context with access to browser and options
 * @param url - The deeplink URL to trigger (e.g., 'myapp://open?path=/test')
 * @returns A promise that resolves when the deeplink has been triggered
 * @throws Error if appBinaryPath is not configured (Windows only)
 * @throws Error if the URL is invalid or uses http/https/file protocols
 * @throws Error on macOS when two multiremote instances run the same app
 *
 * @example
 * ```ts
 * await browser.electron.triggerDeeplink('myapp://open?file=test.txt');
 * ```
 */
export async function triggerDeeplink(this: ServiceContext, url: string): Promise<void> {
  log.debug(`triggerDeeplink called with URL: ${url}`);

  // Validate the URL format and reject disallowed protocols
  const validatedUrl = validateDeeplinkUrl(url);

  // Extract service configuration
  const { appBinaryPath, appEntryPoint } = this.globalOptions;
  let userDataDir = this.userDataDir;
  const platform = process.platform;

  if (platform === 'darwin' && this.instancesShareApp) {
    throw new Error(
      "triggerDeeplink() can't reach a multiremote instance on macOS when two instances run the same app. " +
        "It opens the URL with `open`, which can't tell the copies apart. " +
        'In script mode (`appEntryPoint`), every instance runs Electron itself, so they always count as the same app. ' +
        'Test deeplinks on macOS without multiremote.',
    );
  }

  // Auto-detect user data directory if not already configured
  // Critical for Windows/Linux: ensures second instance matches the test instance via single-instance lock
  // Only an instance gets here, as the root's triggerDeeplink calls each instance's.
  // The check narrows the type for execute.
  if (!userDataDir && this.browser && !isMultiremote(this.browser)) {
    try {
      log.debug('Fetching user data directory from running app...');
      userDataDir = await this.browser.electron.execute((electron: typeof import('electron')) => {
        return electron.app.getPath('userData');
      });
      this.userDataDir = userDataDir; // Cache for future calls
      log.debug(`Detected user data directory: ${userDataDir}`);
    } catch (error) {
      log.warn(
        `Failed to fetch user data directory from app: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  let finalUrl = validatedUrl;

  if (platform === 'win32') {
    if (appEntryPoint && !appBinaryPath) {
      log.warn(
        'Using appEntryPoint with protocol handlers on Windows may not work correctly for deeplink testing. ' +
          'Consider using appBinaryPath for protocol handler tests on Windows.',
      );
    }
    if (!appBinaryPath) {
      throw new Error(
        'triggerDeeplink requires appBinaryPath to be configured on Windows. ' +
          'Please set appBinaryPath in your wdio:electronServiceOptions.',
      );
    }
  }

  // For Windows and Linux: append userData to URL so second instance can match the test instance
  // The app reads this parameter and sets its userData before requesting the single-instance lock
  if (platform === 'win32' || platform === 'linux') {
    if (!userDataDir) {
      log.warn(
        'No user data directory detected. The deeplink may launch a new instance instead of reaching the test instance. ' +
          'Consider explicitly setting --user-data-dir in appArgs.',
      );
    } else {
      finalUrl = appendUserDataDir(validatedUrl, userDataDir);
      log.debug(`Appended user data directory to URL: ${finalUrl}`);
    }
  }

  // Generate the OS-specific command to trigger the deeplink
  const { command, args } = getPlatformCommand(finalUrl, platform);
  log.debug(`Executing deeplink command: ${command} ${args.join(' ')}`);

  // Execute the command (fire-and-forget, runs in background)
  try {
    await executeDeeplinkCommand(command, args);
    log.debug('Deeplink triggered successfully');
  } catch (error) {
    log.error(`Failed to trigger deeplink: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}
