import { parseCallData } from '@wdio/native-spy/interceptor';
import { expect, it } from 'vitest';

import { buildReadCallDataScript } from '../src/innerRecorder.js';

it('should copy repeated arguments independently and isolate unreadable values', () => {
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

it('should cap a graph of repeated objects instead of expanding it', () => {
  // 20 levels of two references each: 2^20 nodes if every occurrence is copied.
  let value: unknown = { leaf: true };
  for (let i = 0; i < 20; i++) {
    value = { left: value, right: value };
  }
  const mock = {
    calls: [[value]],
    results: [{ type: 'return', value }],
    invocationCallOrder: [0],
  };
  const read = new Function('window', `return ${buildReadCallDataScript('save')}`);
  const data = parseCallData(read({ __WDIO_ELECTROBUN_MOCKS__: { save: { spy: { mock } } } }));
  const unreadable = expect.stringMatching(/^\[unserializable: /);
  expect(data.calls).toEqual([[unreadable]]);
  expect(data.results).toEqual([{ type: 'return', value: unreadable }]);
});
