import { $, browser } from '@wdio/globals';

describe('Tauri browser-mode E2E', () => {
  it('should intercept a value-returning invoke via browser.tauri.mock', async () => {
    const mock = await browser.tauri.mock('get_app_version');
    await mock.mockResolvedValue('99.0.0-browser');

    await $('[data-testid="fetch-version"]').click();

    await browser.waitUntil(async () => (await $('[data-testid="version-output"]').getText()) === '99.0.0-browser', {
      timeout: 5000,
      timeoutMsg: 'expected mocked version to render',
    });

    await mock.update();
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('should intercept an invoke with arguments via browser.tauri.mock', async () => {
    const mock = await browser.tauri.mock('greet');
    await mock.mockResolvedValue('Hello, WDIO');

    await $('[data-testid="send-greeting"]').click();

    await browser.waitUntil(
      async () => (await $('[data-testid="greeting-output"]').getText()).includes('Hello, WDIO'),
      { timeout: 5000, timeoutMsg: 'expected mocked greeting to render' },
    );

    await mock.update();
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls).toEqual([[{ name: 'WDIO' }]]);
  });

  it('should run a withImplementation callback in the page, then restore the implementation', async () => {
    const mock = await browser.tauri.mock('greet');
    await mock.mockResolvedValue('Hello, default');

    const result = await mock.withImplementation(
      () => 'Hello, temporary',
      ({ core }) => core.invoke('greet', { name: 'callback' }),
    );

    expect(result).toBe('Hello, temporary');
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock.mock.calls).toEqual([[{ name: 'callback' }]]);

    await $('[data-testid="send-greeting"]').click();

    await browser.waitUntil(async () => (await $('[data-testid="greeting-output"]').getText()) === 'Hello, default', {
      timeout: 5000,
      timeoutMsg: 'expected the default implementation after withImplementation',
    });
  });

  it('should reject withImplementation with the callback error', async () => {
    const mock = await browser.tauri.mock('greet');
    await mock.mockResolvedValue('Hello, default');

    await expect(
      mock.withImplementation(
        () => 'Hello, temporary',
        () => {
          throw new Error('callback error');
        },
      ),
    ).rejects.toMatchObject({ message: 'callback error' });
  });

  describe('with restoreMocks and a mock created in beforeEach', () => {
    let mock: Awaited<ReturnType<typeof browser.tauri.mock>>;
    let version: string;
    let tests = 0;

    const showVersion = async () => {
      await $('[data-testid="fetch-version"]').click();
      await browser.waitUntil(async () => (await $('[data-testid="version-output"]').getText()) === version, {
        timeout: 5000,
        timeoutMsg: 'expected mocked version to render',
      });
    };

    beforeEach(async () => {
      version = `beforeEach-${++tests}`;
      mock = await browser.tauri.mock('get_app_version');
      await mock.mockResolvedValue(version);
      await showVersion();
    });

    it('should use the mock and count only the calls the test makes', async () => {
      await browser.tauri.mock('left-by-first-test');

      await showVersion();

      expect(mock).toHaveBeenCalledTimes(1);
    });

    it("should use the mock again in the next test, without the last test's mocks", async () => {
      await showVersion();

      expect(mock).toHaveBeenCalledTimes(1);
      expect(await browser.tauri.isMockFunction('left-by-first-test')).toBe(false);
    });
  });
});
