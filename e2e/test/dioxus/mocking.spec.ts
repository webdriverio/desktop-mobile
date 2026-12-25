import { browser, expect } from '@wdio/globals';

describe('Dioxus mocking', () => {
  afterEach(async () => {
    await browser.dioxus.restoreAllMocks();
  });

  it('should mock a bridge command', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    await mock.mockReturnValue({ os: 'mock-os', arch: 'mock-arch' });

    const result = await browser.dioxus.execute(({ invoke }) => invoke('get_platform_info'));
    await mock.update();
    expect(result).toEqual({ os: 'mock-os', arch: 'mock-arch' });
    expect(mock.mock.calls.length).toBeGreaterThan(0);
  });

  it('should keep undefined arguments', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');

    // Call the inner mock in the page, as WebDriver arguments would turn undefined into null.
    await browser.execute(() => {
      // @ts-expect-error - window is available in browser context
      window.__wdio_mocks__?.get_platform_info?.({ a: undefined }, undefined);
    });
    await mock.update();

    expect(mock.mock.calls).toStrictEqual([[{ a: undefined }, undefined]]);
  });

  it('should report isMockFunction', async () => {
    await browser.dioxus.mock('get_platform_info');
    expect(browser.dioxus.isMockFunction('get_platform_info')).toBe(true);
    expect(browser.dioxus.isMockFunction('no_such')).toBe(false);
  });

  it('should report isMockFunction false once the mock is restored', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    expect(browser.dioxus.isMockFunction('get_platform_info')).toBe(true);

    await mock.mockRestore();

    expect(browser.dioxus.isMockFunction('get_platform_info')).toBe(false);
  });

  it('should clearAllMocks without restoring', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    await mock.mockReturnValue({ os: 'x' });
    await browser.dioxus.execute(({ invoke }) => invoke('get_platform_info'));
    await mock.update();
    await browser.dioxus.clearAllMocks();
    await mock.update();
    expect(mock.mock.calls.length).toBe(0);
  });

  it('should resetAllMocks', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    await mock.mockReturnValue({ os: 'overridden' });
    await browser.dioxus.resetAllMocks();
    // After reset the mock function has no implementation (vitest mockReset
    // semantics) — the proxy still intercepts calls but returns undefined/null.
    const result = await browser.dioxus.execute(({ invoke }) => invoke('get_platform_info'));
    const r = result as { os: string } | null | undefined;
    expect(r?.os).not.toBe('overridden');
  });

  it('should use the withImplementation implementation until an async callback settles', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    await mock.mockReturnValue({ os: 'default' });

    const result = await mock.withImplementation(
      () => ({ os: 'temporary' }),
      async ({ invoke }) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return invoke('get_platform_info');
      },
    );

    expect(result).toEqual({ os: 'temporary' });
    expect(mock.mock.calls).toHaveLength(1);
    const after = await browser.dioxus.execute(({ invoke }) => invoke('get_platform_info'));
    expect(after).toEqual({ os: 'default' });
  });

  it('should reject withImplementation with a plain error once the command is no longer mocked', async () => {
    const mock = await browser.dioxus.mock('get_platform_info');
    await mock.mockRestore();

    await expect(
      mock.withImplementation(
        () => ({ os: 'temporary' }),
        () => undefined,
      ),
    ).rejects.toThrow(/^get_platform_info is not mocked in this window$/);
  });

  describe('mock object functionality', () => {
    const invokeInfo = () => browser.dioxus.execute(({ invoke }) => invoke('get_platform_info'));
    // A rejection is caught in the page, so the test reads the value the app would see.
    const invokeError = () =>
      browser.dioxus.execute(async ({ invoke }) => {
        try {
          return { resolved: await invoke('get_platform_info') };
        } catch (e) {
          return { rejected: e instanceof Error ? `Error: ${e.message}` : e };
        }
      });

    it('should use mockImplementation', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockImplementation(() => ({ os: 'implemented' }));

      expect(await invokeInfo()).toEqual({ os: 'implemented' });
      await mock.update();
      expect(mock.mock.calls).toHaveLength(1);
    });

    it('should use mockImplementationOnce in order, then fall back to the default', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockImplementation(() => ({ os: 'default' }));
      await mock.mockImplementationOnce(() => ({ os: 'first' }));
      await mock.mockImplementationOnce(() => ({ os: 'second' }));

      expect(await invokeInfo()).toEqual({ os: 'first' });
      expect(await invokeInfo()).toEqual({ os: 'second' });
      expect(await invokeInfo()).toEqual({ os: 'default' });
    });

    it('should use mockReturnValueOnce in order, then fall back to the default', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockReturnValue({ os: 'default' });
      await mock.mockReturnValueOnce({ os: 'first' });
      await mock.mockReturnValueOnce({ os: 'second' });

      expect(await invokeInfo()).toEqual({ os: 'first' });
      expect(await invokeInfo()).toEqual({ os: 'second' });
      expect(await invokeInfo()).toEqual({ os: 'default' });
    });

    it('should use mockResolvedValue and mockResolvedValueOnce', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockResolvedValue({ os: 'default' });
      await mock.mockResolvedValueOnce({ os: 'once' });

      expect(await invokeInfo()).toEqual({ os: 'once' });
      expect(await invokeInfo()).toEqual({ os: 'default' });
    });

    it('should reject with mockRejectedValue, keeping an Error message', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockRejectedValue('plain error');
      expect(await invokeError()).toEqual({ rejected: 'plain error' });

      await mock.mockRejectedValue(new Error('connection failed'));
      expect(await invokeError()).toEqual({ rejected: 'Error: connection failed' });
    });

    it('should use mockRejectedValueOnce in order, then fall back to the default', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockRejectedValue(new Error('default error'));
      await mock.mockRejectedValueOnce(new Error('first error'));
      await mock.mockRejectedValueOnce('second error');

      expect(await invokeError()).toEqual({ rejected: 'Error: first error' });
      expect(await invokeError()).toEqual({ rejected: 'second error' });
      expect(await invokeError()).toEqual({ rejected: 'Error: default error' });
    });

    it('should clear the history with mockClear and keep the implementation', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockReturnValue({ os: 'kept' });
      await invokeInfo();
      await invokeInfo();
      await mock.update();
      expect(mock.mock.calls).toHaveLength(2);

      await mock.mockClear();
      await mock.update();

      expect(mock.mock.calls).toStrictEqual([]);
      expect(await invokeInfo()).toEqual({ os: 'kept' });
    });

    it('should drop the implementation, the once-queue and the history with mockReset', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockReturnValue({ os: 'default' });
      await mock.mockImplementationOnce(() => ({ os: 'once' }));
      await invokeInfo();
      await mock.mockImplementationOnce(() => ({ os: 'queued' }));
      await mock.update();

      await mock.mockReset();
      await mock.update();

      expect(mock.mock.calls).toStrictEqual([]);
      // With no implementation the mock returns undefined, which the bridge may hand back as null.
      expect([undefined, null]).toContain(await invokeInfo());
    });

    it('should call the real command again after mockRestore', async () => {
      const mock = await browser.dioxus.mock('get_platform_info');
      await mock.mockReturnValue({ os: 'mocked' });

      await mock.mockRestore();

      const result = (await invokeInfo()) as { os: string; arch: string };
      expect(result.os).not.toBe('mocked');
      expect(typeof result.arch).toBe('string');
      expect(browser.dioxus.isMockFunction('get_platform_info')).toBe(false);
    });
  });
});
