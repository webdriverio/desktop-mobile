import { webdriverMonad } from '@wdio/utils';
import { describe, expect, it, vi } from 'vitest';
import { installMockSyncOverride } from '../src/commandOverride.js';

type BrowserArg = Parameters<typeof installMockSyncOverride>[0];
type OverrideFn = (
  this: unknown,
  originalCommand: (...args: unknown[]) => Promise<unknown>,
  ...args: unknown[]
) => Promise<unknown>;

function createBrowser() {
  const overwriteCommand = vi.fn();
  return { browser: { overwriteCommand } as unknown as BrowserArg, overwriteCommand };
}

function captureClickOverride(overwriteCommand: ReturnType<typeof vi.fn>): OverrideFn {
  const call = overwriteCommand.mock.calls.find((c) => c[0] === 'click');
  expect(call).toBeDefined();
  expect(call?.[2]).toEqual({ attachToElement: true });
  return call?.[1] as OverrideFn;
}

describe('installMockSyncOverride', () => {
  it('should register an element-scoped override for the command', () => {
    const { browser, overwriteCommand } = createBrowser();
    installMockSyncOverride(browser, 'click', async () => {});
    expect(overwriteCommand).toHaveBeenCalledWith('click', expect.any(Function), { attachToElement: true });
  });

  it('should run the original command then sync mocks', async () => {
    const { browser, overwriteCommand } = createBrowser();
    const order: string[] = [];
    const syncMocks = vi.fn(async () => {
      order.push('sync');
    });
    installMockSyncOverride(browser, 'click', syncMocks);

    const override = captureClickOverride(overwriteCommand);
    const original = vi.fn(async () => {
      order.push('original');
      return 'ok';
    });
    const result = await override.call({}, original);

    expect(original).toHaveBeenCalledOnce();
    expect(syncMocks).toHaveBeenCalledOnce();
    expect(order).toEqual(['original', 'sync']);
    expect(result).toBe('ok');
  });

  it('should pass the element the command ran on to syncMocks', async () => {
    const { browser, overwriteCommand } = createBrowser();
    const syncMocks = vi.fn(async () => {});
    installMockSyncOverride(browser, 'click', syncMocks);

    const override = captureClickOverride(overwriteCommand);
    const element = { id: 'el' };
    await override.call(
      element,
      vi.fn(async () => undefined),
    );

    expect(syncMocks).toHaveBeenCalledWith(element);
  });

  it("should run the user's own override once, then sync mocks", async () => {
    const browser = webdriverMonad({}, (client: unknown) => client, { __elementOverrides__: { value: {} } })('session');
    const order: string[] = [];
    browser.overwriteCommand(
      'setValue',
      async (original: (value: string) => Promise<unknown>, value: string) => {
        order.push('user');
        return original(`qa-${value}`);
      },
      { attachToElement: true },
    );
    installMockSyncOverride(browser, 'setValue', async () => {
      order.push('sync');
    });

    const setValue = browser.__propertiesObject__.__elementOverrides__.value.setValue as OverrideFn;
    const original = vi.fn(async (value: unknown) => {
      order.push(`original ${value}`);
      return 'ok';
    });
    const result = await setValue.call({}, original, 'alice');

    expect(order).toEqual(['user', 'original qa-alice', 'sync']);
    expect(result).toBe('ok');
  });
});
