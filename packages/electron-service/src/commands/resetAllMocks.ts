import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function resetAllMocks(this: ElectronServiceContext | undefined, prefix?: string) {
  await forEachMock('resetAllMocks', this, 'mockReset', prefix);
}
