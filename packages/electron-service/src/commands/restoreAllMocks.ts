import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function restoreAllMocks(this: ElectronServiceContext | undefined, target?: string) {
  await forEachMock('restoreAllMocks', this, 'mockRestore', target);
}
