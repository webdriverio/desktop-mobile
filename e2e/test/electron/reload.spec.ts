import path from 'node:path';
import url from 'node:url';
import { browser, expect } from '@wdio/globals';
import { waitForLog } from '../../lib/utils.js';

const logBaseDir = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', '..', 'logs');

const getAppName = () => browser.electron.execute((electron) => electron.app.getName());
const getAppPid = () => browser.electron.execute(() => process.pid);
const hasRealSetToolTip = () =>
  browser.electron.execute((electron) => typeof electron.Tray.prototype.setToolTip === 'function');

describe('reloadSession()', () => {
  it('should leave no mocks in the app once they are restored', async () => {
    const realName = await getAppName();
    const mockGetName = await browser.electron.mock('app', 'getName');
    await mockGetName.mockReturnValue('mocked');

    await browser.reloadSession();
    await browser.electron.restoreAllMocks();

    expect(await getAppName()).toBe(realName);
  });

  it('should keep capturing logs', async () => {
    const id = Date.now();

    await browser.reloadSession();
    await browser.electron.execute((_electron, id) => console.info(`main ${id}`), id);
    await browser.execute((id) => console.info(`renderer ${id}`), id);

    expect(await waitForLog(logBaseDir, new RegExp(`\\[Electron:MainProcess\\].*main ${id}`))).toBe(true);
    expect(await waitForLog(logBaseDir, new RegExp(`\\[Electron:Renderer\\].*renderer ${id}`))).toBe(true);
  });

  describe('when the app is packaged', () => {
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
});
