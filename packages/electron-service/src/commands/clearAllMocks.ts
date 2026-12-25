import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function clearAllMocks(this: ElectronServiceContext | undefined, target?: string) {
  await forEachMock('clearAllMocks', this, 'mockClear', target);
}
