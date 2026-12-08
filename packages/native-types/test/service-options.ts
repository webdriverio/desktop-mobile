export {};

// Declare the consumer interface first so tsc checks the merge even when dependency declarations are skipped.
declare global {
  // biome-ignore lint/style/noNamespace: WDIO exposes its configuration through this global namespace.
  namespace WebdriverIO {
    interface ServiceOption {}
  }
}

declare function configure(options: WebdriverIO.ServiceOption): void;

configure({ clearMocks: 'dialog.', resetMocks: 'files:', restoreMocks: '' });
configure({ clearMocks: false, restoreMocks: true, driverProvider: 'crabnebula' });
configure({ driverProvider: 'embedded' });
// @ts-expect-error No service accepts a numeric cleanup setting.
configure({ restoreMocks: 1 });

declare function configureDioxus(options: NonNullable<WebdriverIO.Capabilities['wdio:dioxusServiceOptions']>): void;
configureDioxus({ driverProvider: 'embedded' });
// @ts-expect-error CrabNebula is a Tauri provider.
configureDioxus({ driverProvider: 'crabnebula' });
