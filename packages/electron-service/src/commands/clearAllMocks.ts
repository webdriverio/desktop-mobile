import { type ElectronServiceContext, forEachMock } from './forEachMock.js';

export async function clearAllMocks(this: ElectronServiceContext | undefined, prefix?: string) {
  await forEachMock('clearAllMocks', this, 'mockClear', prefix);
}
