export type Feature =
  | 'execute'
  | 'mocking'
  | 'windows'
  | 'deeplink'
  | 'emitEvent'
  | 'logging'
  | 'browserMode'
  | 'standalone'
  | 'multiremote';

interface Gap {
  /** The open issue that tracks the gap. */
  issue: number;
  missing: string;
}

/**
 * `specs` are paths under `e2e/test/` that prove the feature works, not only that a call doesn't throw.
 * A feature that works only in part has both `specs` and a `gap`.
 */
export type Coverage =
  | { specs: [string, ...string[]]; gap?: Gap }
  | { gap: Gap }
  /** Why the framework has no such concept. */
  | { notApplicable: string };

/** What each service covers of the shared API. service-parity.spec.ts checks it against the E2E specs and CI. */
export const SERVICE_PARITY: Record<string, Record<Feature, Coverage>> = {
  electron: {
    execute: { specs: ['electron/api.spec.ts'] },
    mocking: { specs: ['electron/mocking.spec.ts'] },
    windows: {
      specs: ['electron/window.spec.ts'],
      gap: { issue: 1308, missing: 'Follows the active window, but has no switchWindow() or listWindows()' },
    },
    deeplink: { specs: ['electron/deeplink.spec.ts'] },
    emitEvent: {
      specs: ['electron-browser/mock.spec.ts'],
      gap: { issue: 1150, missing: 'Tested only in browser mode, not in a real app' },
    },
    logging: { specs: ['electron/logging.spec.ts'] },
    browserMode: { specs: ['electron-browser/mock.spec.ts'] },
    standalone: { specs: ['electron/standalone/api.spec.ts'] },
    multiremote: { specs: ['electron/multiremote/api.spec.ts'] },
  },
  tauri: {
    execute: { specs: ['tauri/api.spec.ts'] },
    mocking: { specs: ['tauri/mocking.spec.ts'] },
    windows: { specs: ['tauri/window.spec.ts'] },
    deeplink: { specs: ['tauri/deeplink.spec.ts'] },
    emitEvent: { specs: ['tauri/api.spec.ts'] },
    logging: { specs: ['tauri/logging.spec.ts', 'tauri/logging.embedded.spec.ts'] },
    browserMode: { specs: ['tauri-browser/mock.spec.ts'] },
    standalone: { specs: ['tauri/standalone/api.spec.ts'] },
    multiremote: { specs: ['tauri/multiremote/api.spec.ts'] },
  },
  dioxus: {
    execute: { specs: ['dioxus/api.spec.ts'] },
    mocking: { specs: ['dioxus/mocking.spec.ts'] },
    windows: {
      specs: ['dioxus/window.spec.ts'],
      gap: { issue: 722, missing: "switchWindow() can't leave the session's own window" },
    },
    deeplink: { gap: { issue: 1308, missing: "The test checks only that triggerDeeplink() doesn't throw" } },
    emitEvent: { notApplicable: 'Dioxus has no event bus' },
    logging: { specs: ['dioxus/logging.spec.ts', 'dioxus/logging.embedded.spec.ts'] },
    browserMode: { specs: ['dioxus-browser/mock.spec.ts'] },
    standalone: { specs: ['dioxus/standalone/api.spec.ts'] },
    multiremote: { specs: ['dioxus/multiremote/api.spec.ts'] },
  },
  electrobun: {
    execute: { specs: ['electrobun/execute.spec.ts'] },
    mocking: { specs: ['electrobun/mock.spec.ts'] },
    windows: {
      specs: ['electrobun/window.spec.ts'],
      gap: { issue: 320, missing: 'Unreliable on macOS until CEF profile isolation is fixed upstream' },
    },
    deeplink: {
      gap: { issue: 320, missing: 'Electrobun routes no URLs on Windows or Linux, and not reliably on macOS' },
    },
    emitEvent: { notApplicable: "Bun's event bus can't be reached from the test" },
    logging: {
      specs: ['electrobun/logging.spec.ts'],
      gap: { issue: 1166, missing: 'No frontend logs on macOS or Windows, and no backend logs on Linux' },
    },
    browserMode: { gap: { issue: 997, missing: 'No E2E test' } },
    standalone: { gap: { issue: 999, missing: 'No E2E test' } },
    multiremote: {
      specs: ['electrobun/multiremote/api.spec.ts'],
      gap: { issue: 320, missing: 'Not possible on macOS until CEF profile isolation is fixed upstream' },
    },
  },
  'react-native': {
    execute: { specs: ['react-native/execute.spec.ts'] },
    mocking: { specs: ['react-native/mocking.spec.ts'] },
    windows: {
      specs: ['react-native/contexts.spec.ts'],
      gap: { issue: 1308, missing: 'switchContext() is untested, because the fixture app has only the native context' },
    },
    deeplink: { gap: { issue: 457, missing: "The test checks only that triggerDeeplink() doesn't throw, outside CI" } },
    emitEvent: { specs: ['react-native/logging.spec.ts'] },
    logging: {
      specs: ['react-native/logging.spec.ts'],
      gap: { issue: 941, missing: 'Device logs are untested, and their log levels have no effect' },
    },
    browserMode: { notApplicable: "The UI isn't a web page" },
    standalone: { gap: { issue: 445, missing: 'No E2E test' } },
    multiremote: { gap: { issue: 446, missing: 'Every instance gets the same device' } },
  },
  flutter: {
    execute: { specs: ['flutter/execute.spec.ts'] },
    mocking: { specs: ['flutter/mocking.spec.ts'] },
    windows: { specs: ['flutter/contexts.spec.ts'] },
    deeplink: { gap: { issue: 457, missing: "The test checks only that triggerDeeplink() doesn't throw, outside CI" } },
    emitEvent: { specs: ['flutter/emitEvent.spec.ts'] },
    logging: { gap: { issue: 942, missing: 'The frontend log options do nothing, and device logs are untested' } },
    browserMode: { notApplicable: "The UI isn't a web page" },
    standalone: { gap: { issue: 445, missing: 'No E2E test' } },
    multiremote: { gap: { issue: 446, missing: 'Every instance gets the same device' } },
  },
};
