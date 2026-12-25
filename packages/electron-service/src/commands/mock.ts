import type { ElectronMock } from '@wdio/native-types';
import { createLogger, isMultiremote } from '@wdio/native-utils';
import { createClassMock } from '../classMock.js';
import { createMock } from '../mock.js';
import mockStore from '../mockStore.js';
import type { ElectronServiceContext } from './forEachMock.js';

const log = createLogger('electron-service', 'mock');

// A root mock gets no calls from the apps, so not.toHaveBeenCalled() would always pass
export function multiremoteRootError(command: string, args: string): Error {
  return new Error(
    `browser.electron.${command}() can't be called on the multiremote root. ` +
      `Call it on each instance instead: browser.getInstance('<name>').electron.${command}(${args})`,
  );
}

export function isMultiremoteRootContext(context: ElectronServiceContext | undefined): boolean {
  return context?.browser !== undefined && isMultiremote(context.browser);
}

export function getMockBrowser(context: ElectronServiceContext | undefined): WebdriverIO.Browser | undefined {
  if (
    context?.browser &&
    !isMultiremote(context.browser) &&
    context.browser.electron &&
    typeof context.browser.electron.execute === 'function'
  ) {
    return context.browser;
  }
  if (
    globalThis.browser &&
    (globalThis.browser as WebdriverIO.Browser).electron &&
    typeof (globalThis.browser as WebdriverIO.Browser).electron.execute === 'function'
  ) {
    return globalThis.browser as WebdriverIO.Browser;
  }
  if (globalThis.browser && !isMultiremote(globalThis.browser)) {
    return globalThis.browser as WebdriverIO.Browser;
  }
  if (context?.browser && !isMultiremote(context.browser)) {
    return context.browser;
  }
  return undefined;
}

/**
 * Mock an Electron API method or class.
 *
 * When both apiName and funcName are provided, mocks a specific method.
 * When only apiName is provided (and it's a class like 'Tray'), returns a stub instance
 * with all methods mocked.
 *
 * @example
 * // Mock a method
 * const mockGetName = await browser.electron.mock('app', 'getName');
 *
 * // Mock a class
 * const mockTray = await browser.electron.mock('Tray');
 * expect(mockTray.setImage).toHaveBeenCalled();
 */
export async function mock(
  this: ElectronServiceContext | undefined,
  apiName: string,
  funcName?: string,
): Promise<ElectronMock> {
  const mockTarget = funcName ? `${apiName}.${funcName}` : apiName;
  log.debug(`[${mockTarget}] mock command called`);
  if (isMultiremoteRootContext(this)) {
    throw multiremoteRootError('mock', funcName ? `'${apiName}', '${funcName}'` : `'${apiName}'`);
  }

  const browserContext = getMockBrowser(this);
  if (!browserContext) {
    throw new Error('mock requires a valid browser context');
  }

  if (!funcName) {
    return createClassMock(apiName, browserContext);
  }

  try {
    // retrieve an existing mock from the store
    const existingMock = mockStore.getMock(browserContext, `electron.${apiName}.${funcName}`);
    log.debug(`[${apiName}.${funcName}] Found existing mock, resetting`);
    await existingMock.mockReset();
    return existingMock;
  } catch (_e) {
    // No existing mock, create a new one
    log.debug(`[${apiName}.${funcName}] No existing mock found, creating new mock`);
    const newMock = await createMock(apiName, funcName, browserContext);
    mockStore.setMock(browserContext, newMock);
    return newMock;
  }
}
