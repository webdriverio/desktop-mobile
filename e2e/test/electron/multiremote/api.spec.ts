import { expect, multiRemoteBrowser } from '@wdio/globals';
import '@wdio/native-types';
import type * as Electron from 'electron';

// Helper function to get the expected app name from globalThis
const getExpectedAppName = (): string => {
  // If running in binary mode, use the package name from globalThis
  if (process.env.BINARY !== 'false' && globalThis.packageJson?.name) {
    return globalThis.packageJson.name;
  }
  // In script mode, the app name will always be "Electron"
  return 'Electron';
};

// Check if we're running in script mode
const isBinary = process.env.BINARY !== 'false';

describe('Electron APIs using Multiremote', () => {
  it('should retrieve app metadata through the electron API', async () => {
    const appName = await multiRemoteBrowser.electron.execute((electron: typeof Electron) => electron.app.getName());
    const expectedName = getExpectedAppName();

    if (isBinary) {
      // In binary mode, expect the app name to match what's in the package.json
      expect(appName[0]).toBe(expectedName);
      expect(appName[1]).toBe(expectedName);
      expect(appName[0]).toBe(appName[1]); // Both instances should have the same name
    } else {
      // In script mode, the name will always be "Electron"
      expect(appName).toStrictEqual(['Electron', 'Electron']);
    }

    const appVersion = await multiRemoteBrowser.electron.execute((electron: typeof Electron) =>
      electron.app.getVersion(),
    );

    if (isBinary) {
      // In binary mode, both browsers should have the same version, and it should match a semantic version pattern
      expect(appVersion[0]).toBe(appVersion[1]); // Both instances should have the same version
      expect(appVersion[0]).toMatch(/^\d+\.\d+\.\d+/); // Should be a semantic version
    } else {
      // In script mode, the app version should match the Electron version
      const electronVersion = await multiRemoteBrowser.electron.execute(
        (_electron: typeof Electron) => process.versions.electron,
      );
      expect(appVersion).toStrictEqual([electronVersion[0], electronVersion[0]]);
    }
  });

  it('should retrieve instance-specific values from a single instance', async () => {
    // Add proper type casting for multiremote browser
    const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;

    const browserA = multi.getInstance('browserA');
    expect(await browserA.electron.execute(() => process.argv.includes('--browser=A'))).toBe(true);
    expect(await browserA.electron.execute(() => process.argv.includes('--browser=B'))).toBe(false);

    const browserB = multi.getInstance('browserB');
    expect(await browserB.electron.execute(() => process.argv.includes('--browser=A'))).toBe(false);
    expect(await browserB.electron.execute(() => process.argv.includes('--browser=B'))).toBe(true);
  });

  it('should mock an API only in the instance that mocked it', async () => {
    const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;
    const browserA = multi.getInstance('browserA');
    const browserB = multi.getInstance('browserB');

    const mockGetNameA = await browserA.electron.mock('app', 'getName');
    await mockGetNameA.mockReturnValue('mocked in A');

    expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe('mocked in A');
    expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe(getExpectedAppName());

    const mockGetNameB = await browserB.electron.mock('app', 'getName');
    await mockGetNameB.mockReturnValue('mocked in B');

    expect(mockGetNameB).not.toBe(mockGetNameA);
    expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe('mocked in B');
    expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe('mocked in A');
    expect(mockGetNameA).toHaveBeenCalledTimes(2);
    expect(mockGetNameB).toHaveBeenCalledTimes(1);

    await browserA.electron.restoreAllMocks();

    expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe(getExpectedAppName());
    expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe('mocked in B');
    // browserB doesn't restore its own mocks, so clean up here.
    await browserB.electron.restoreAllMocks();
  });

  it("should sync only the clicked instance's mock after an element command", async () => {
    const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;
    const browserA = multi.getInstance('browserA');
    const browserB = multi.getInstance('browserB');

    const mockDialogA = await browserA.electron.mock('dialog', 'showOpenDialog');
    await mockDialogA.mockResolvedValue({ canceled: true, filePaths: [] });
    const mockDialogB = await browserB.electron.mock('dialog', 'showOpenDialog');
    await mockDialogB.mockResolvedValue({ canceled: true, filePaths: [] });

    try {
      const showDialogButtonA = await browserA.$('.show-dialog');
      await showDialogButtonA.click();

      expect(mockDialogA).toHaveBeenCalledTimes(1);
      expect(mockDialogB).not.toHaveBeenCalled();
    } finally {
      await browserA.electron.restoreAllMocks();
      await browserB.electron.restoreAllMocks();
    }
  });

  it('should throw when a mock is created on the root', async () => {
    await expect(multiRemoteBrowser.electron.mock('app', 'getName')).rejects.toThrow(/multiremote root/);
    await expect(multiRemoteBrowser.electron.mockAll('app')).rejects.toThrow(/multiremote root/);
    expect(await multiRemoteBrowser.electron.execute((electron) => electron.app.getName())).toEqual([
      getExpectedAppName(),
      getExpectedAppName(),
    ]);
  });

  // Only browserA sets restoreMocks, so before the second test only its mock is restored.
  describe("each instance's restoreMocks", () => {
    it('should mock an API in both instances', async () => {
      const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;
      const browserA = multi.getInstance('browserA');
      const browserB = multi.getInstance('browserB');

      await (await browserA.electron.mock('app', 'getName')).mockReturnValue('mocked in A');
      await (await browserB.electron.mock('app', 'getName')).mockReturnValue('mocked in B');

      expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe('mocked in A');
      expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe('mocked in B');
    });

    it('should restore only the mocks of the instance that sets restoreMocks', async () => {
      const multi = multiRemoteBrowser as WebdriverIO.MultiRemoteBrowser;
      const browserA = multi.getInstance('browserA');
      const browserB = multi.getInstance('browserB');

      expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe(getExpectedAppName());
      expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe('mocked in B');
      await browserB.electron.restoreAllMocks();
    });
  });
});
