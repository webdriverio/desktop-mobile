import { browser, expect } from '@wdio/globals';

describe('Dioxus window management', () => {
  it('should list windows', async () => {
    const windows = await browser.dioxus.listWindows();
    expect(Array.isArray(windows)).toBe(true);
    expect(windows.length).toBeGreaterThan(0);
  });

  it('should have a main window', async () => {
    const windows = await browser.dioxus.listWindows();
    expect(windows).toContain('main');
  });

  it('should switch to main window', async () => {
    await expect(browser.dioxus.switchWindow('main')).resolves.not.toThrow();
  });
});

describe('Embedded driver window commands', () => {
  const getViewport = () => browser.execute(() => ({ width: window.innerWidth, height: window.innerHeight }));
  // Windows moves a minimized window far off screen, and focus emulation keeps its page visible
  const isMinimized = async () =>
    process.platform === 'win32'
      ? (await browser.getWindowRect()).x < -10_000
      : browser.execute(() => document.visibilityState === 'hidden');
  const expectClose = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
  let original: Awaited<ReturnType<typeof browser.getWindowRect>>;

  before(async function () {
    if (process.env.DRIVER_PROVIDER === 'external') {
      this.skip();
    }
    original = await browser.getWindowRect();
  });

  afterEach(async () => {
    if (original) {
      await browser.setWindowRect(original.x, original.y, original.width, original.height);
    }
  });

  it('should return the rect of the window', async () => {
    const viewport = await getViewport();

    expect(original.width).toBeGreaterThanOrEqual(viewport.width);
    expect(original.height).toBeGreaterThanOrEqual(viewport.height);
    expect(viewport.width).toBeGreaterThan(0);
  });

  it('should set the position and outer size', async () => {
    const rect = await browser.setWindowRect(original.x + 20, original.y + 20, 720, 540);

    expectClose(rect.x, original.x + 20);
    expectClose(rect.y, original.y + 20);
    expectClose(rect.width, 720);
    expectClose(rect.height, 540);
  });

  it('should resize the window by a single pixel', async () => {
    const rect = await browser.setWindowRect(null, null, original.width + 1, original.height);

    expect(rect.width).toBe(original.width + 1);
  });

  it('should resize the page with the window', async () => {
    const before = await getViewport();
    const rect = await browser.setWindowRect(null, null, 720, 540);

    await browser.waitUntil(async () => {
      const after = await getViewport();
      return (
        Math.abs(after.width - before.width - (rect.width - original.width)) <= 1 &&
        Math.abs(after.height - before.height - (rect.height - original.height)) <= 1
      );
    });
  });

  it('should keep the page focused and visible while the window is minimized', async function () {
    // Only Windows has focus emulation
    if (process.platform !== 'win32') {
      this.skip();
    }
    const before = await getViewport();
    await browser.minimizeWindow();

    const page = await browser.execute(() => {
      const first = document.createElement('input');
      const second = document.createElement('input');
      document.body.append(first, second);
      first.focus();
      let blurred = false;
      first.addEventListener('blur', () => {
        blurred = true;
      });
      second.focus();
      first.remove();
      second.remove();
      return { hasFocus: document.hasFocus(), visibility: document.visibilityState, blurred };
    });
    expect(page).toEqual({ hasFocus: true, visibility: 'visible', blurred: true });
    expect(await getViewport()).toEqual(before);
  });

  describe('with a window manager', () => {
    before(function () {
      // CI runs Linux on Xvfb, where nothing acts on these requests
      if (process.platform === 'linux') {
        this.skip();
      }
    });

    it('should maximize the window, then restore it for a new rect', async () => {
      const maximized = await browser.maximizeWindow();
      expect(maximized.width).toBeGreaterThan(original.width);

      const restored = await browser.setWindowRect(null, null, original.width, original.height);
      expectClose(restored.width, original.width);
    });

    it('should fill the screen in fullscreen', async () => {
      const rect = await browser.fullscreenWindow();
      const screen = await browser.execute(() => ({ width: window.screen.width, height: window.screen.height }));

      expectClose(rect.width, screen.width);
      expect(rect.height).toBeGreaterThan(original.height);
    });

    it('should minimize the window and keep running commands', async () => {
      await browser.minimizeWindow();
      await expect(browser).toHaveTitle(/.+/);
      expect(await browser.execute(() => document.readyState)).toBe('complete');
    });

    it('should maximize a minimized window', async () => {
      await browser.minimizeWindow();
      const maximized = await browser.maximizeWindow();

      expect(maximized.width).toBeGreaterThan(original.width);
      await browser.waitUntil(async () => !(await isMinimized()));
    });

    it('should make a minimized window fullscreen', async () => {
      await browser.minimizeWindow();
      const rect = await browser.fullscreenWindow();

      expect(rect.width).toBeGreaterThan(original.width);
      await browser.waitUntil(async () => !(await isMinimized()));
    });

    it('should minimize a fullscreen window', async () => {
      await browser.fullscreenWindow();
      await browser.minimizeWindow();

      await browser.waitUntil(isMinimized);
    });
  });
});
