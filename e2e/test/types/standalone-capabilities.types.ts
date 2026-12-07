// Checked by the E2E typecheck; no WDIO config runs it.
import * as dioxus from '@wdio/dioxus-service';
import * as electrobun from '@wdio/electrobun-service';
import * as electron from '@wdio/electron-service';
import * as flutter from '@wdio/flutter-service';
import type { TauriServiceOptions } from '@wdio/native-types';
import * as reactNative from '@wdio/react-native-service';
import * as tauri from '@wdio/tauri-service';

// A builder result with a mock option written inline suits a testrunner config, not a standalone session
export async function mockOptionsAreRejectedStandalone(): Promise<void> {
  // @ts-expect-error
  await tauri.startWdioSession(tauri.createTauriCapabilities({ appBinaryPath: 'app', clearMocks: true }));
  // @ts-expect-error
  await dioxus.startWdioSession(dioxus.createDioxusCapabilities({ appBinaryPath: 'app', resetMocks: true }));
  // @ts-expect-error
  await electron.startWdioSession(electron.createElectronCapabilities({ appBinaryPath: 'app', restoreMocks: true }));
  await electrobun.startWdioSession(
    // @ts-expect-error
    electrobun.createElectrobunCapabilities({ appBinaryPath: 'app', clearMocks: true }),
  );
  // @ts-expect-error
  await reactNative.startWdioSession(reactNative.createReactNativeCapabilities('iOS', { resetMocks: true }));
  // @ts-expect-error
  await flutter.startWdioSession(flutter.createFlutterCapabilities('iOS', { restoreMocks: true }));
}

export async function otherOptionsAreAcceptedStandalone(
  options: TauriServiceOptions,
  clearMocks: boolean,
): Promise<void> {
  await tauri.startWdioSession(tauri.createTauriCapabilities({ appBinaryPath: 'app', clearMocks: false }));
  // The value of a mock option can't be known from these, so the runtime warning covers them
  await tauri.startWdioSession(tauri.createTauriCapabilities(options));
  await tauri.startWdioSession(tauri.createTauriCapabilities({ appBinaryPath: 'app', clearMocks }));
  await dioxus.startWdioSession(dioxus.createDioxusCapabilities({ appBinaryPath: 'app' }));
  await electron.startWdioSession(electron.createElectronCapabilities({ appBinaryPath: 'app' }));
  await electrobun.startWdioSession(electrobun.createElectrobunCapabilities({ appBinaryPath: 'app' }));
  await reactNative.startWdioSession(reactNative.createReactNativeCapabilities('iOS'));
  await flutter.startWdioSession(flutter.createFlutterCapabilities('Android', {}));
}

export const testrunnerCapabilities: WebdriverIO.Capabilities[] = [
  tauri.createTauriCapabilities({ appBinaryPath: 'app', clearMocks: true }),
  dioxus.createDioxusCapabilities({ appBinaryPath: 'app', clearMocks: true }),
  electron.createElectronCapabilities({ appBinaryPath: 'app', clearMocks: true }),
];
