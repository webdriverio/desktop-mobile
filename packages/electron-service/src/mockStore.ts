import type { ElectronFunctionMock } from '@wdio/native-types';

export type MockOwner = WebdriverIO.Browser | WebdriverIO.MultiRemoteBrowser;

// Keyed by browser, so each multiremote instance has its own mocks.
export class ElectronServiceMockStore {
  #mocksByOwner: Map<MockOwner, Map<string, ElectronFunctionMock>>;
  #generations = new WeakMap<MockOwner, number>();

  constructor() {
    this.#mocksByOwner = new Map<MockOwner, Map<string, ElectronFunctionMock>>();
  }

  setMock(owner: MockOwner, mock: ElectronFunctionMock): ElectronFunctionMock {
    let mocks = this.#mocksByOwner.get(owner);
    if (!mocks) {
      mocks = new Map<string, ElectronFunctionMock>();
      this.#mocksByOwner.set(owner, mocks);
    }
    mocks.set(mock.getMockName(), mock);
    return mock;
  }

  getMock(owner: MockOwner, mockId: string): ElectronFunctionMock {
    const mock = this.#mocksByOwner.get(owner)?.get(mockId);
    if (!mock) {
      throw new Error(`No mock registered for "${mockId}"`);
    }

    return mock;
  }

  getMocks(owner: MockOwner): [string, ElectronFunctionMock][] {
    return Array.from(this.#mocksByOwner.get(owner)?.entries() ?? []);
  }

  deleteMock(owner: MockOwner, mockId: string): boolean {
    const mocks = this.#mocksByOwner.get(owner);
    if (!mocks?.delete(mockId)) {
      return false;
    }
    if (mocks.size === 0) {
      this.#mocksByOwner.delete(owner);
    }
    return true;
  }

  /** Drop the owner's mocks without restoring them, because a new app has replaced the one they were in. */
  clearOwner(owner: MockOwner): void {
    this.#mocksByOwner.delete(owner);
    this.#generations.set(owner, this.generation(owner) + 1);
  }

  /** Goes up each time the owner's mocks are dropped, so an older mock can tell that its app is gone. */
  generation(owner: MockOwner): number {
    return this.#generations.get(owner) ?? 0;
  }

  clear(): void {
    this.#mocksByOwner.clear();
  }
}

const mockStore = new ElectronServiceMockStore();

export default mockStore;
