import { $, browser, expect } from '@wdio/globals';

const counter = globalThis as unknown as { __userClickOverrideRuns?: number };

// The config's `before` hook registers the user's override.
describe('Electron user command override composition', () => {
  it("should run the user's click override once per click", async () => {
    // Prevent the real OS dialog from opening when .show-dialog is clicked.
    const mockShowOpenDialog = await browser.electron.mock('dialog', 'showOpenDialog');
    await mockShowOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });

    counter.__userClickOverrideRuns = 0;

    const showDialogButton = await $('.show-dialog');
    await showDialogButton.click();

    expect(counter.__userClickOverrideRuns).toBe(1);
  });
});
