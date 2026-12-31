/** Makes `browser.<apiName>` throw on the multiremote root and on each instance. */
export function rejectMultiremote(browser: WebdriverIO.MultiRemoteBrowser, apiName: string): void {
  const instances = browser.instances.map((name) => browser.getInstance(name));
  for (const target of [browser, ...instances]) {
    Object.defineProperty(target, apiName, {
      configurable: true,
      get() {
        throw new Error(
          `browser.${apiName} doesn't support multiremote yet. See https://github.com/webdriverio/desktop-mobile/issues/446`,
        );
      },
    });
  }
}
