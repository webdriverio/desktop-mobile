import { browser, expect } from '@wdio/globals';

const getAppPid = () => browser.electron.execute(() => process.pid);
const hasRealSetToolTip = () =>
  browser.electron.execute((electron) => typeof electron.Tray.prototype.setToolTip === 'function');

describe('reloadSession()', () => {
  before(function () {
    // In script mode chromedriver stops Electron's launcher script but not the app, which keeps the debugger port
    if (process.env.BINARY === 'false') {
      this.skip();
    }
  });

  it('should run scripts and mocks in the new app', async () => {
    const oldPid = await getAppPid();
    await browser.electron.mock('Tray');

    await browser.reloadSession();

    expect(await getAppPid()).not.toBe(oldPid);
    expect(browser.electron.isMockFunction('Tray')).toBe(false);

    const mockTray = await browser.electron.mock('Tray');
    await browser.electron.execute((electron) => new electron.Tray('/path/to/icon.png').setToolTip('new app'));
    expect(mockTray.setToolTip).toHaveBeenCalledWith('new app');

    await browser.electron.restoreAllMocks();
    expect(await hasRealSetToolTip()).toBe(true);
  });

  it("should keep the new app's methods when a mock from before the reload is restored", async () => {
    const oldTray = await browser.electron.mock('Tray');

    await browser.reloadSession();
    await oldTray.setToolTip.mockRestore();
    await oldTray.mockRestore();

    expect(await hasRealSetToolTip()).toBe(true);
  });
});
