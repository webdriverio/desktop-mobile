import { browser, expect } from '@wdio/globals';

describe('Execute Async Script (embedded)', () => {
  // browser.execute sends an async function through Execute Async Script.
  describe('browser.execute with an async function', () => {
    it('should return the value it resolves after a delay', async () => {
      const result = await browser.execute(
        async (a, b) => {
          await new Promise((resolve) => setTimeout(resolve, 300));
          return a + b;
        },
        20,
        22,
      );

      expect(result).toBe(42);
    });

    it('should pass an element argument as the DOM element', async () => {
      const counter = await browser.$('#counter');

      const id = await browser.execute(async (el) => el.id, counter);

      expect(id).toBe('counter');
    });

    it('should reject with the error the function throws', async () => {
      await expect(
        browser.execute(async () => {
          throw new RangeError(`thrown-${40 + 2}`);
        }),
      ).rejects.toMatchObject({ name: 'RangeError', message: 'thrown-42' });
    });
  });

  describe('a script that navigates', () => {
    after(async () => {
      await browser.waitUntil(
        async () => (await browser.execute('return document.readyState === "complete"')) === true,
      );
    });

    it('should fail once the page has gone, without waiting for the script timeout', async () => {
      const { script } = await browser.getTimeouts();
      const started = Date.now();

      await expect(browser.execute('location.reload(); return new Promise(function () {});')).rejects.toMatchObject({
        name: 'javascript error',
        message: expect.stringContaining('navigated'),
      });

      expect(Date.now() - started).toBeLessThan((script as number) / 2);
    });
  });

  describe('executeAsyncScript', () => {
    it('should return the value the script passes to done', async () => {
      const result = await browser.executeAsyncScript(
        'var a = arguments[0], b = arguments[1], done = arguments[2];' +
          'setTimeout(function () { done({ sum: a + b, args: [a, b] }); }, 100);',
        [20, 22],
      );

      expect(result).toEqual({ sum: 42, args: [20, 22] });
    });

    it('should reject a script that throws with a javascript error', async () => {
      await expect(browser.executeAsyncScript('throw new Error("thrown-" + (40 + 2));', [])).rejects.toMatchObject({
        name: 'javascript error',
        message: expect.stringContaining('thrown-42'),
      });
    });

    describe('in a frame', () => {
      before(async () => {
        await browser.execute(async () => {
          const frame = document.createElement('iframe');
          frame.id = 'wdio-async-frame';
          frame.srcdoc = '<p id="frame-only">in the frame</p>';
          const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
          document.body.append(frame);
          await loaded;
        });
        await browser.switchFrame(await browser.$('#wdio-async-frame'));
      });

      after(async () => {
        await browser.switchFrame(null);
        await browser.execute(() => document.querySelector('#wdio-async-frame')?.remove());
      });

      // Workaround for #665: the frame wrapper's eval breaks under the fixture's CSP. Once it's fixed, assert that the
      // script reads the frame's document, returns its elements as references and takes elements found there.
      it("should fail under the fixture's CSP", async () => {
        await expect(
          browser.executeAsyncScript("arguments[0](document.querySelector('#frame-only') !== null);", []),
        ).rejects.toMatchObject({ message: expect.stringContaining('unsafe-eval') });
      });

      it('should leave browser.tauri.execute() in the top document', async () => {
        const inTop = await browser.tauri.execute(
          () => document.querySelector('#frame-only') === null && document.querySelector('#counter') !== null,
        );

        expect(inTop).toBe(true);
      });
    });

    describe('with a short script timeout', () => {
      const scriptTimeoutMs = 1000;
      let originalScriptTimeout: number | null | undefined;

      before(async () => {
        ({ script: originalScriptTimeout } = await browser.getTimeouts());
        await browser.setTimeouts(undefined, undefined, scriptTimeoutMs);
      });

      after(async () => {
        await browser.execute(() => {
          const page = window as unknown as { __wdioGarbageTimer?: number; __wdioGarbage?: unknown };
          clearInterval(page.__wdioGarbageTimer);
          delete page.__wdioGarbage;
        });
        await browser.setTimeouts(undefined, undefined, originalScriptTimeout);
      });

      it('should fail with a script timeout when the script never calls done', async () => {
        // Allocate while the script waits so the page collects garbage, freeing a promise that only `done` refers to.
        // Start the timer in its own script: a closure inside the async script would keep the promise alive.
        await browser.execute(() => {
          const page = window as unknown as { __wdioGarbageTimer?: number; __wdioGarbage?: unknown };
          clearInterval(page.__wdioGarbageTimer);
          page.__wdioGarbageTimer = window.setInterval(() => {
            page.__wdioGarbage = new Array(1e5).fill(Math.random());
          }, 10);
        });

        await expect(
          browser.executeAsyncScript('window.__wdioScriptStartedAt = Date.now();', []),
        ).rejects.toMatchObject({ name: 'script timeout' });

        // WebdriverIO retries a timed-out script, so time only the last attempt, in the page.
        const waited = await browser.execute(
          () => Date.now() - (window as unknown as { __wdioScriptStartedAt: number }).__wdioScriptStartedAt,
        );
        expect(waited).toBeGreaterThanOrEqual(scriptTimeoutMs);
      });
    });
  });
});
