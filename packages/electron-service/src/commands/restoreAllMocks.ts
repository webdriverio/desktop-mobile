import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function restoreAllMocks(this: ElectronServiceContext | undefined, prefix?: string) {
  await forEachMock('restoreAllMocks', this, 'mockRestore', prefix);
}
