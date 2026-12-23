import { parseCallData } from '@wdio/native-spy/interceptor';
import { expect, it } from 'vitest';

import { buildReadCallDataScript } from '../src/innerRecorder.js';

it('copies repeated arguments independently and isolates unreadable values', () => {
  const shared = { id: 1 };
  const cycle = {};
  Object.assign(cycle, { cycle });
  const mock = {
    calls: [[shared, shared, cycle, BigInt(1), () => 1]],
    results: [{ type: 'return', value: () => 2 }],
    invocationCallOrder: [0],
  };
  const read = new Function('window', `return ${buildReadCallDataScript('save')}`);
  const data = parseCallData(read({ __WDIO_ELECTROBUN_MOCKS__: { save: { spy: { mock } } } }));
  const unreadable = expect.stringMatching(/^\[unserializable: /);
  expect(data.calls).toEqual([[shared, shared, unreadable, unreadable, '[Function]']]);
  expect(data.results).toEqual([{ type: 'return', value: '[Function]' }]);
});
