import { expect, multiRemoteBrowser } from '@wdio/globals';

describe('Dioxus multiremote API', () => {
  it('should execute in each instance', async () => {
    const multi = multiRemoteBrowser as unknown as WebdriverIO.MultiRemoteBrowser;
    const browserA = multi.getInstance('browserA');
    const browserB = multi.getInstance('browserB');
    await browserA.dioxus.execute('window.__wdioInstance = "A"');
    await browserB.dioxus.execute('window.__wdioInstance = "B"');
    const [a, b] = await Promise.all([
      browserA.dioxus.execute('return window.__wdioInstance'),
      browserB.dioxus.execute('return window.__wdioInstance'),
    ]);
    expect(a).toBe('A');
    expect(b).toBe('B');
  });

  it("should list and switch each instance's windows when called on the root", async () => {
    const multi = multiRemoteBrowser as unknown as WebdriverIO.MultiRemoteBrowser;

    const lists = await multi.dioxus.listWindows();
    await multi.dioxus.switchWindow('main');

    expect(lists).toEqual([expect.arrayContaining(['main']), expect.arrayContaining(['main'])]);
  });

  describe('mocking', () => {
    const instance = (name: string) =>
      (multiRemoteBrowser as unknown as WebdriverIO.MultiRemoteBrowser).getInstance(name);

    afterEach(async () => {
      await instance('browserA').dioxus.restoreAllMocks();
      await instance('browserB').dioxus.restoreAllMocks();
    });

    it('should throw when a mock is created on the root', async () => {
      const multi = multiRemoteBrowser as unknown as WebdriverIO.MultiRemoteBrowser;

      await expect(multi.dioxus.mock('get_platform_info')).rejects.toThrow(/multiremote root/);
      expect(multi.dioxus.isMockFunction('get_platform_info')).toBe(false);
    });

    it("should restore one instance's mock without touching the other's", async () => {
      const browserA = instance('browserA');
      const browserB = instance('browserB');
      const mockA = await browserA.dioxus.mock('get_platform_info');
      await mockA.mockReturnValue({ os: 'mock-a' });
      const mockB = await browserB.dioxus.mock('get_platform_info');
      await mockB.mockReturnValue({ os: 'mock-b' });

      await browserA.dioxus.restoreAllMocks();

      const [platformA, platformB] = await Promise.all([
        browserA.dioxus.execute(({ invoke }) => invoke('get_platform_info')),
        browserB.dioxus.execute(({ invoke }) => invoke('get_platform_info')),
      ]);
      expect((platformA as { os: string }).os).not.toBe('mock-a');
      expect(platformB).toEqual({ os: 'mock-b' });
      expect(browserA.dioxus.isMockFunction('get_platform_info')).toBe(false);
      expect(browserB.dioxus.isMockFunction('get_platform_info')).toBe(true);
    });
  });
});
