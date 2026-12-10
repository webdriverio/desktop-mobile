import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function resetAllMocks(this: ElectronServiceContext | undefined, target?: string) {
  await forEachMock('resetAllMocks', this, 'mockReset', target);
}
