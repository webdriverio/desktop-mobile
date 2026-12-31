import { browser, expect } from '@wdio/globals';

const getText = (key: string) => browser.flutter.byValueKey(key).getText();
const tapIncrement = () => browser.flutter.byValueKey('increment').tap();

describe('reloadSession()', () => {
  before(async function () {
    this.timeout(600_000);
    const oldMock = await browser.flutter.mock('GreetingService.greet');
    await oldMock.mockReturnValue('before the reload');
    await tapIncrement();
    expect(await getText('greeting')).toBe('before the reload');

    await browser.reloadSession();
    await browser.switchContext('FLUTTER').catch(() => undefined);
    const increment = Buffer.from(
      JSON.stringify({ finderType: 'ByValueKey', keyValueString: 'increment', keyValueType: 'String' }),
    ).toString('base64');
    await browser.execute('flutter:waitFor', increment, 90_000);
    console.log(`[reload] the app ${(await getText('counter')) === '0' ? 'restarted' : 'kept running'}`);
  });

  after(async () => {
    await browser.flutter.restoreAllMocks();
  });

  it('should run browser.flutter.execute()', async () => {
    expect(await browser.flutter.execute('add', 2, 3)).toBe(5);
  });

  it('should leave no mock from before the reload active', async () => {
    await tapIncrement();

    expect(await getText('greeting')).toBe('Hello, WDIO!');
  });

  it('should mock a Dart seam, then restore it', async () => {
    const newMock = await browser.flutter.mock('GreetingService.greet');
    await newMock.mockReturnValue('after the reload');

    await tapIncrement();
    expect(await getText('greeting')).toBe('after the reload');
    await newMock.update();
    expect(newMock.mock.calls).toEqual([['WDIO']]);

    await browser.flutter.restoreAllMocks();
    await tapIncrement();
    expect(await getText('greeting')).toBe('Hello, WDIO!');
  });
});
