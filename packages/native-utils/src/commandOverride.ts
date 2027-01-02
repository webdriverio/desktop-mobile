/**
 * Overrides an element command so that mocks are synced after it runs. If the user has overridden the command too,
 * WebdriverIO chains the two, so chaining them here would run the user's override twice.
 *
 * @param browser - the browser (or multiremote instance) to register on
 * @param commandName - the element command to override (e.g. `'click'`)
 * @param syncMocks - re-syncs mocks; receives the element the command ran on
 */
export function installMockSyncOverride(
  browser: WebdriverIO.Browser,
  commandName: string,
  syncMocks: (element: WebdriverIO.Element) => Promise<void>,
): void {
  const override = async function (
    this: WebdriverIO.Element,
    originalCommand: (...args: readonly unknown[]) => Promise<unknown>,
    ...args: readonly unknown[]
  ): Promise<unknown> {
    const result = await Reflect.apply(originalCommand, this, args);
    await syncMocks(this);
    return result;
  } as Parameters<typeof browser.overwriteCommand>[1];

  // The third argument is `true` in v9 and `{ attachToElement: true }` in v10, which throws on a boolean.
  // v9 only checks that it's truthy, so the object works on both; the cast gets it past v9's boolean type.
  const overwriteCommand = browser.overwriteCommand as unknown as (
    name: string,
    fn: typeof override,
    options: { attachToElement: true },
  ) => void;
  overwriteCommand.call(browser, commandName, override, { attachToElement: true });
}
