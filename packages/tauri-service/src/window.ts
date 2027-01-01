import { AsyncLocalStorage } from 'node:async_hooks';
import type { TauriAPIs, TauriExecuteOptions } from '@wdio/native-types';
import { createLogger } from '@wdio/native-utils';
import { execute } from './commands/execute.js';
import { clearPluginAvailabilityCache } from './pluginCache.js';
import {
  clearSessionWindowState,
  getCurrentWindowLabel,
  getDefaultWindowLabel,
  getSessionProvider,
  setCurrentWindowLabel,
} from './windowState.js';

const log = createLogger('tauri-service', 'window');

interface WindowState {
  label: string;
  title: string;
  is_visible: boolean;
  is_focused: boolean;
}

const lastCommandCache = new Map<string, string>();

const userSwitchedWindowCache = new Set<string>();

const internalWindowSwitchContext = new AsyncLocalStorage<string>();

/** Stop automatic focus recovery from overriding a window the user chose explicitly. */
export function suppressActiveWindowFocus(browser: WebdriverIO.Browser): void {
  userSwitchedWindowCache.add(browser.sessionId || 'default');
}

export function isInternalWindowSwitch(browser: WebdriverIO.Browser): boolean {
  return internalWindowSwitchContext.getStore() === (browser.sessionId || 'default');
}

/** Mark a `switchToWindow` issued by the service itself, so it is not read as user intent. */
export async function withInternalWindowSwitch<T>(
  browser: WebdriverIO.Browser,
  operation: () => Promise<T>,
): Promise<T> {
  return internalWindowSwitchContext.run(browser.sessionId || 'default', operation);
}

// The label of the window the WebDriver session is in, or null when the plugin can't say
function readSessionWindowLabel(browser: WebdriverIO.Browser): Promise<string | null> {
  return browser.executeAsyncScript(
    `var done = arguments[arguments.length - 1];
     try {
       window.__TAURI__.core.invoke('plugin:wdio|get_active_window_label')
         .then(function(l) { done(l); })
         ['catch'](function() { done(null); });
     } catch(e) { done(null); }`,
    [],
  );
}

function setSessionWindow(browser: WebdriverIO.Browser, label: string): void {
  clearPluginAvailabilityCache(browser);
  setCurrentWindowLabel(browser, label);
}

/** Point the service's window label at the window the session moved to. */
export async function followSessionWindow(browser: WebdriverIO.Browser, handle: string): Promise<void> {
  // The embedded driver's handles are window labels
  const label =
    getSessionProvider(browser) === 'embedded' ? handle : await readSessionWindowLabel(browser).catch(() => null);
  if (!label) {
    // On the external providers the default label runs scripts in the session's own window
    log.debug(`Could not read the label of window ${handle}; browser.tauri.execute() runs in the session's window`);
    setSessionWindow(browser, getDefaultWindowLabel());
    return;
  }
  setSessionWindow(browser, label);
}

const LABEL_WINDOW_TIMEOUT = 10_000;

async function waitForWindow(browser: WebdriverIO.Browser, label: string): Promise<boolean> {
  try {
    await browser.waitUntil(
      async () => {
        try {
          return (await browser.getWindowHandles()).includes(label);
        } catch {
          return false;
        }
      },
      { timeout: LABEL_WINDOW_TIMEOUT, interval: 250 },
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Move a new session to its label's window. The embedded driver starts it in whichever window Tauri lists first, which
 * varies by launch, and the label's window may open late, such as after a splash screen.
 */
export async function startSessionInLabelWindow(browser: WebdriverIO.Browser): Promise<void> {
  // The embedded driver's handles are window labels
  if (getSessionProvider(browser) !== 'embedded') {
    return;
  }
  const label = getCurrentWindowLabel(browser);
  const handle = await browser.getWindowHandle();
  if (handle === label) {
    return;
  }
  if (await waitForWindow(browser, label)) {
    log.debug(`Session started in window ${handle}; moving it to window ${label}`);
    await withInternalWindowSwitch(browser, () => browser.switchToWindow(label));
    return;
  }
  log.warn(
    `No window labelled ${label} opened; scripts and new mocks run in window ${handle}. Set windowLabel to pick another.`,
  );
  setSessionWindow(browser, handle);
}

/** Make a user's `switchToWindow(handle)` on this session point the window label at the window it moves to. */
export function followSwitchToWindow(browser: WebdriverIO.Browser): void {
  const originalSwitchToWindow = browser.switchToWindow.bind(browser);
  Object.defineProperty(browser, 'switchToWindow', {
    value: async (handle: string) => {
      const result = await originalSwitchToWindow(handle);
      if (!isInternalWindowSwitch(browser)) {
        await followSessionWindow(browser, handle).catch((error: unknown) => {
          log.warn('Failed to follow the window switchToWindow() moved the session to:', error);
        });
      }
      return result;
    },
    writable: true,
    configurable: true,
  });
}

async function resolveLabelToHandle(browser: WebdriverIO.Browser, targetLabel: string): Promise<string> {
  const handles = await browser.getWindowHandles();
  const discovered = new Map<string, string>();

  for (const handle of handles) {
    try {
      await browser.switchToWindow(handle);
      const handleLabel = await readSessionWindowLabel(browser);
      if (handleLabel) {
        discovered.set(handleLabel, handle);
        if (handleLabel === targetLabel) {
          return handle;
        }
      }
    } catch {
      log.debug(`Handle ${handle.substring(0, 8)}... is stale or unreachable, skipping`);
    }
  }

  const discoveredLabels = [...discovered.keys()].join(', ');
  throw new Error(
    `No window with label "${targetLabel}" found after checking all handles. Discovered: ${discoveredLabels || 'none'}`,
  );
}

export async function switchWindowByLabel(browser: WebdriverIO.Browser, label: string): Promise<void> {
  try {
    const availableWindows = await listWindowLabels(browser);
    if (!availableWindows.includes(label)) {
      throw new Error(`Window label "${label}" not found. Available windows: ${availableWindows.join(', ')}`);
    }
  } catch (validationError) {
    if (validationError instanceof Error && validationError.message.startsWith('Window label')) {
      throw validationError;
    }
    log.warn(`Could not validate window label "${label}" via IPC, attempting switch directly:`, validationError);
  }

  const sessionKey = browser.sessionId || 'default';
  const provider = getSessionProvider(browser);

  // Suppress auto-focus BEFORE any switching or iteration to prevent focus-change races
  // during handle discovery (ensureActiveWindowFocus checks this flag first).
  suppressActiveWindowFocus(browser);

  try {
    const originalHandle = await browser.getWindowHandle();

    // Internal, so the switchToWindow wrapper doesn't read a label for each handle tried; the label is set below
    await withInternalWindowSwitch(browser, async () => {
      try {
        if (provider === 'embedded') {
          await browser.switchToWindow(label);
        } else {
          const handle = await resolveLabelToHandle(browser, label);
          await browser.switchToWindow(handle);
        }
      } catch (switchError) {
        await browser.switchToWindow(originalHandle).catch(() => {});
        throw new Error(
          `Failed to switch to window with label "${label}": ${switchError instanceof Error ? switchError.message : String(switchError)}`,
        );
      }
    });
  } catch (error) {
    userSwitchedWindowCache.delete(sessionKey);
    throw error;
  }

  setSessionWindow(browser, label);
  log.debug(`Successfully switched to window: ${label}`);
}

export async function getActiveWindowLabel(browser: WebdriverIO.Browser): Promise<string> {
  try {
    const result = await execute(browser, ({ core }) => core.invoke('plugin:wdio|get_active_window_label'));
    return result as string;
  } catch (error) {
    log.warn('Failed to get active window label:', error);
    return 'main';
  }
}

export async function listWindowLabels(browser: WebdriverIO.Browser): Promise<string[]> {
  const result = await execute(browser, ({ core }) => core.invoke('plugin:wdio|list_windows'));
  if (!Array.isArray(result)) {
    throw new Error(`Expected array but got ${typeof result}`);
  }
  return result as string[];
}

export async function getCurrentDevtoolsPort(browser: WebdriverIO.Browser): Promise<number | undefined> {
  const caps = browser.capabilities as Record<string, unknown>;
  const chromeOpts = caps['goog:chromeOptions'] as Record<string, unknown> | undefined;

  if (chromeOpts?.debuggerAddress) {
    const match = (chromeOpts.debuggerAddress as string).match(/localhost:(\d+)/);
    return match ? parseInt(match[1], 10) : undefined;
  }

  return undefined;
}

async function sessionWindowHandle(browser: WebdriverIO.Browser): Promise<string | undefined> {
  try {
    return await browser.getWindowHandle();
  } catch {
    return undefined;
  }
}

// The embedded driver still returns a closed window's handle, which is missing from the open ones; the external
// drivers throw instead
async function sessionWindowClosed(browser: WebdriverIO.Browser): Promise<boolean> {
  const handle = await sessionWindowHandle(browser);
  return handle === undefined || !(await browser.getWindowHandles()).includes(handle);
}

// Returns the handle the session ends up in, or undefined when it's back in the window it started in
async function switchToWindowByTitle(browser: WebdriverIO.Browser, targetTitle: string): Promise<string | undefined> {
  log.debug(`Switching to window with title containing "${targetTitle}"`);

  try {
    const originalHandle = await sessionWindowHandle(browser);
    const handles = await browser.getWindowHandles();
    log.debug(`Available handles: ${JSON.stringify(handles)}`);

    // Build a mapping from title to handle by checking each window once
    const titleToHandle = new Map<string, string>();
    let lastHandle: string | undefined;

    for (const handle of handles) {
      try {
        await browser.switchToWindow(handle);
        lastHandle = handle;
        const title = await browser.getTitle();
        log.debug(`Handle ${handle.substring(0, 8)}... has title: "${title}"`);
        titleToHandle.set(title, handle);
      } catch {
        log.debug(`Handle ${handle.substring(0, 8)}... is stale, skipping`);
      }
    }

    // Find the handle with matching title from our cached mapping
    for (const [title, handle] of titleToHandle.entries()) {
      if (targetTitle.length > 0 && title.trim() === targetTitle.trim()) {
        log.debug(`Found target window with handle ${handle.substring(0, 8)}...`);
        await browser.switchToWindow(handle);
        return handle;
      }
    }

    log.warn(`Could not find window with title containing "${targetTitle}"`);
    // Common, as a window's native title can differ from its document.title. Go back to the session's window, or
    // stay in the last one read if it has closed.
    if (originalHandle !== undefined && handles.includes(originalHandle)) {
      await browser.switchToWindow(originalHandle);
      return undefined;
    }
    return lastHandle;
  } catch (error) {
    log.error('Failed to switch window by title:', error);
    return undefined;
  }
}

async function readWindowStates(browser: WebdriverIO.Browser, windowLabel?: string): Promise<WindowState[]> {
  const read = ({ core }: TauriAPIs) => core.invoke<WindowState[]>('plugin:wdio|get_window_states');
  if (!windowLabel) {
    return execute(browser, read);
  }
  const options = { windowLabel, __wdioOptions__: true } as TauriExecuteOptions;
  return execute<Promise<WindowState[]>, [TauriExecuteOptions]>(browser, read, options);
}

// External handles are opaque. Move the session before asking the plugin for the new window's label.
async function recoverExternalWindow(browser: WebdriverIO.Browser): Promise<WindowState[] | undefined> {
  if (!(await sessionWindowClosed(browser))) {
    return undefined;
  }
  for (const handle of await browser.getWindowHandles()) {
    try {
      await withInternalWindowSwitch(browser, () => browser.switchToWindow(handle));
    } catch {
      continue;
    }
    await followSessionWindow(browser, handle);
    try {
      return await readWindowStates(browser);
    } catch {
      // This window can't answer either (for example, it is still loading); try the next one.
    }
  }
  return undefined;
}

async function getWindowStates(browser: WebdriverIO.Browser): Promise<WindowState[]> {
  // CrabNebula's macOS driver hangs on a script for a closed window instead of failing it, so check for one first
  if (getSessionProvider(browser) === 'crabnebula' && process.platform === 'darwin') {
    const states = await recoverExternalWindow(browser);
    if (states) {
      return states;
    }
  }
  try {
    return await readWindowStates(browser);
  } catch (error) {
    if (getSessionProvider(browser) !== 'embedded') {
      const states = await recoverExternalWindow(browser);
      if (states) {
        return states;
      }
      throw error;
    }
    let lastError = error;
    // A window can't answer when it has closed, is still loading or is outside the app's capabilities
    const label = getCurrentWindowLabel(browser);
    for (const openWindow of await browser.getWindowHandles().catch(() => [])) {
      if (openWindow === label) {
        continue;
      }
      try {
        return await readWindowStates(browser, openWindow);
      } catch (retryError) {
        lastError = retryError;
      }
    }
    log.warn('Failed to get window states:', lastError);
    return [];
  }
}

function findActiveWindow(states: WindowState[]): WindowState | undefined {
  // For testing, the "active" window is the one that should receive interactions.
  // Priority: 1) Visible AND focused, 2) Visible, 3) Focused, 4) First available
  // This handles platform differences (Windows webview2 vs Linux WebKit)

  // First, try to find a window that is BOTH visible AND focused
  const visibleAndFocusedWindow = states.find((w) => w.is_visible && w.is_focused);
  if (visibleAndFocusedWindow) {
    return visibleAndFocusedWindow;
  }

  // Second, find the first VISIBLE window (prioritize visibility over focus)
  // This is critical for Windows where focused window may not be visible initially
  const visibleWindow = states.find((w) => w.is_visible);
  if (visibleWindow) {
    return visibleWindow;
  }

  // Third, find any focused window (even if not visible - fallback)
  const focusedWindow = states.find((w) => w.is_focused);
  if (focusedWindow) {
    return focusedWindow;
  }

  // Fallback: return the first window (for consistency)
  return states[0];
}

/**
 * Ensure the WebDriver session is focused on the active window
 * Mirrors Electron's ensureActiveWindowFocus() - completely generic
 *
 * @param browser WebdriverIO browser instance
 * @param commandName Name of the command being executed
 * @returns Promise that resolves when focus is ensured
 */
export async function ensureActiveWindowFocus(browser: WebdriverIO.Browser, commandName: string): Promise<void> {
  // Skip auto-focus if the user has explicitly set a window label via switchWindow()
  // This prevents the auto-focus logic from silently undoing explicit switches.
  // Only skip when the label is a non-default value (user explicitly switched, not just initialized).
  if (userSwitchedWindowCache.has(browser.sessionId || 'default')) {
    log.debug('Skipping auto-focus: user has explicitly switched windows');
    return;
  }

  // Only check for focus on certain commands (like Electron)
  const focusCommands = ['getTitle', 'findElement', 'findElements', '$', '$$', 'elementClick'];
  if (!focusCommands.includes(commandName)) {
    return;
  }

  try {
    // Get all window states from Tauri (like Electron's puppeteer.targets())
    const states = await getWindowStates(browser);

    if (states.length === 0) {
      log.debug('No window states available, skipping focus check');
      return;
    }

    log.debug(`Window states: ${JSON.stringify(states)}`);

    // Find the currently active window (focused or visible)
    const activeWindow = findActiveWindow(states);

    if (!activeWindow) {
      log.debug('No active window found');
      return;
    }

    log.debug(
      `Active window: ${activeWindow.label} (title: "${activeWindow.title}", visible: ${activeWindow.is_visible}, focused: ${activeWindow.is_focused})`,
    );

    // Get current browser title to see if we're already on the right window
    let currentTitle: string | undefined;
    try {
      currentTitle = await browser.getTitle();
    } catch (error) {
      // The session's window has closed, so it isn't on the active window. Give up on any other error, such as an
      // open alert.
      if (!(await sessionWindowClosed(browser))) {
        throw error;
      }
    }
    log.debug(`Current browser title: "${currentTitle}"`);

    // If we're already on the active window, no need to switch
    if (currentTitle !== undefined && currentTitle.trim() === activeWindow.title.trim()) {
      log.debug('Already on active window, no switch needed');
      return;
    }

    // Switch to the active window
    log.debug(`[SERVICE] Switching to active window: ${activeWindow.title}`);
    // Marked internal: this switch is the service recovering focus, not the user
    // choosing a window. Without the marker the service's own `switchToWindow`
    // would look like an explicit selection and permanently disable recovery.
    const switchedHandle = await withInternalWindowSwitch(browser, () =>
      switchToWindowByTitle(browser, activeWindow.title),
    );

    if (switchedHandle) {
      // Windows can share a title, so the label comes from the window switched to, not from activeWindow
      await followSessionWindow(browser, switchedHandle);
      log.debug(`[SERVICE] Switched to window ${switchedHandle}`);
      // Verify the switch worked
      const newTitle = await browser.getTitle();
      log.debug(`[SERVICE] Title after switch: "${newTitle}"`);
    } else {
      log.warn(`[SERVICE] Failed to switch to active window: ${activeWindow.title}`);
    }
  } catch (error) {
    log.warn('Failed to ensure window focus:', error);
  }
}

export function updateLastCommand(browser: WebdriverIO.Browser, commandName: string): void {
  lastCommandCache.set(browser.sessionId || 'default', commandName);
}

export function getLastCommand(browser: WebdriverIO.Browser): string | undefined {
  return lastCommandCache.get(browser.sessionId || 'default');
}

export function clearWindowState(sessionId?: string): void {
  clearSessionWindowState(sessionId);
  if (sessionId) {
    lastCommandCache.delete(sessionId);
    userSwitchedWindowCache.delete(sessionId);
  } else {
    lastCommandCache.clear();
    userSwitchedWindowCache.clear();
  }
}
