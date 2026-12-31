// Multi-window helpers for `@wdio/dioxus-service`.
//
// The Dioxus bridge auto-labels windows in creation order — first is 'main',
// subsequent are 'window-1', 'window-2', .... This module exposes:
//
//   - `listWindowLabels`, which asks the bridge for the open windows via
//     `dx.invoke('__list_windows')`.
//   - `switchWindowByLabel`, which checks the label exists and resolves it to a
//     WebDriver handle. The embedded driver can't switch windows yet, so it
//     throws for any window but the session's own.

import { createLogger } from '@wdio/native-utils';

import { execute } from './commands/execute.js';

const log = createLogger('dioxus-service', 'window');

/**
 * Live windows, in registration order. The bridge filters out windows
 * whose `Weak<Window>` has been dropped (closed).
 */
export async function listWindowLabels(browser: WebdriverIO.Browser): Promise<string[]> {
  const result = await execute(browser, (dx) => dx.invoke('__list_windows'));
  if (!Array.isArray(result)) {
    throw new Error(`[@wdio/dioxus-service] expected __list_windows to return an array, got ${typeof result}`);
  }
  // Validate item shape: a bridge protocol drift could return `[null]` or
  // `[42]`, which the rest of the service would silently misinterpret
  // (e.g. `includes()` returning false where a downstream caller expects
  // a missing-label error). Catch the mismatch here at the boundary.
  if (!result.every((item) => typeof item === 'string')) {
    const types = result.map((item) => (item === null ? 'null' : typeof item)).join(', ');
    throw new Error(`[@wdio/dioxus-service] __list_windows returned non-string items: [${types}]`);
  }
  return result as string[];
}

/**
 * Walk WebDriver's window handles, asking each one which Dioxus window
 * label it corresponds to. Returns the handle string for the matching
 * label, or throws if no handle reports that label.
 */
async function resolveLabelToHandle(
  browser: WebdriverIO.Browser,
  targetLabel: string,
  handles: string[],
): Promise<string> {
  const discovered = new Map<string, string>();

  for (const handle of handles) {
    try {
      await browser.switchToWindow(handle);
      const handleLabel = await execute(browser, (dx) => dx.invoke('__active_window'));
      if (typeof handleLabel === 'string' && handleLabel.length > 0) {
        discovered.set(handleLabel, handle);
        if (handleLabel === targetLabel) {
          return handle;
        }
      }
    } catch {
      log.debug(`Handle ${handle.slice(0, 8)}... unreachable, skipping`);
    }
  }

  const labels = [...discovered.keys()].join(', ') || 'none';
  throw new Error(
    `[@wdio/dioxus-service] no window with label "${targetLabel}" found after checking all handles. Discovered: ${labels}`,
  );
}

/**
 * Switch the session to the window labelled `label`.
 * On the embedded driver this resolves only for the session's own window;
 * elsewhere it walks the handles, and restores the original one if that fails.
 */
export async function switchWindowByLabel(browser: WebdriverIO.Browser, label: string): Promise<void> {
  const available = await listWindowLabels(browser);
  if (!available.includes(label)) {
    throw new Error(
      `[@wdio/dioxus-service] window label "${label}" not found. Available: ${available.join(', ') || '(none)'}`,
    );
  }

  const handles = await browser.getWindowHandles();
  const originalHandle = await browser.getWindowHandle();
  // The embedded driver's handles are the window labels. Workaround for #722: every window takes
  // scripts from one queue, so the session can't move to another window. Drop once scripts are routed per window.
  if (handles.includes(label)) {
    if (label !== originalHandle) {
      throw new Error(
        `[@wdio/dioxus-service] the embedded driver can't switch windows, so the session stays in window "${originalHandle}"`,
      );
    }
    return;
  }

  try {
    // Leaves the driver on the matching handle.
    await resolveLabelToHandle(browser, label, handles);
  } catch (switchError) {
    await browser.switchToWindow(originalHandle).catch(() => undefined);
    // The inner error already carries the package prefix and the labels it found.
    throw switchError;
  }

  log.debug(`switched to window: ${label}`);
}
