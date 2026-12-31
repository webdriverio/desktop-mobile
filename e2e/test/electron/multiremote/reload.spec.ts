import { expect, multiRemoteBrowser } from '@wdio/globals';

describe('reloadSession() using Multiremote', () => {
  before(function () {
    // In script mode chromedriver stops Electron's launcher script but not the app, which keeps the debugger port
    if (process.env.BINARY === 'false') {
      this.skip();
    }
  });

  it("should discard only the reloaded instance's mocks", async () => {
    const browserA = multiRemoteBrowser.getInstance('browserA');
    const browserB = multiRemoteBrowser.getInstance('browserB');
    const realName = await browserA.electron.execute((electron) => electron.app.getName());
    const mockA = await browserA.electron.mock('app', 'getName');
    await mockA.mockReturnValue('mocked A');
    const mockB = await browserB.electron.mock('app', 'getName');
    await mockB.mockReturnValue('mocked B');

    await browserA.reloadSession();

    expect(await browserA.electron.execute((electron) => electron.app.getName())).toBe(realName);
    expect(await browserB.electron.execute((electron) => electron.app.getName())).toBe('mocked B');
    await browserB.electron.restoreAllMocks();
  });
});
