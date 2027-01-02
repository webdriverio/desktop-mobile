import { type Debugger, TargetSelectionError } from '@wdio/native-cdp-bridge';
import { describe, expect, it } from 'vitest';

import { createHermesSelector } from '../src/hermesTarget.js';

const selectHermesTarget = createHermesSelector();

const target = (over: Partial<Debugger>): Debugger => ({
  id: 'x',
  title: '',
  description: '',
  type: 'node',
  url: '',
  devtoolsFrontendUrl: '',
  devtoolsFrontendUrlCompat: '',
  faviconUrl: '',
  webSocketDebuggerUrl: 'ws://localhost:8081/inspector/debug?page=x',
  ...over,
});

describe('createHermesSelector', () => {
  it('should return undefined when the list is empty', () => {
    expect(selectHermesTarget([])).toBeUndefined();
  });

  it('should return undefined when no target is connectable', () => {
    expect(selectHermesTarget([target({ webSocketDebuggerUrl: '' })])).toBeUndefined();
  });

  it('should skip targets without a webSocketDebuggerUrl', () => {
    const dead = target({ id: 'dead', title: 'React Native', webSocketDebuggerUrl: '' });
    const live = target({ id: 'live', title: 'React Native' });
    expect(selectHermesTarget([dead, live])?.id).toBe('live');
  });

  it('should prefer a Hermes/React Native-hinted target over an unrelated one', () => {
    const other = target({ id: 'other', title: 'some page' });
    const hermes = target({ id: 'hermes', title: 'React Native Experimental (Improved Chrome Reloads)' });
    expect(selectHermesTarget([hermes, other])?.id).toBe('hermes');
  });

  it('should match the hint in the description too', () => {
    const other = target({ id: 'o', title: 'page', description: '' });
    const hermes = target({ id: 'h', title: 'page', description: 'Hermes' });
    expect(selectHermesTarget([other, hermes])?.id).toBe('h');
  });

  it('should take the newest (last) of multiple hinted targets', () => {
    const stale = target({ id: 'stale', title: 'React Native' });
    const live = target({ id: 'live', title: 'React Native' });
    expect(selectHermesTarget([stale, live])?.id).toBe('live');
  });

  it('should fall back to the last connectable when nothing is hinted', () => {
    const a = target({ id: 'a', title: 'foo' });
    const b = target({ id: 'b', title: 'bar' });
    expect(selectHermesTarget([a, b])?.id).toBe('b');
  });

  describe('with several devices', () => {
    const app = (id: string, deviceName: string | undefined, logicalDeviceId = id): Debugger =>
      target({ id, title: 'React Native', ...{ deviceName, reactNative: { logicalDeviceId } } });

    it("should take the app on the worker's device, not the newest one", () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      expect(select([app('a', 'A'), app('b', 'B')])?.id).toBe('a');
    });

    it("should take the newest app on the worker's device", () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      expect(select([app('old', 'A', 'device-a'), app('new', 'A', 'device-a'), app('b', 'B')])?.id).toBe('new');
    });

    it("should wait for the worker's app when only another device's is listed", () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      expect(select([app('b', 'B')])).toBeUndefined();
    });

    it("should take another device's app only on the last attempt when Metro isn't shared", () => {
      const select = createHermesSelector({ deviceNames: ['A'] });
      const targets = [app('b', 'B'), app('c', 'C')];
      expect(select(targets, false)).toBeUndefined();
      expect(select(targets, true)?.id).toBe('c');
    });

    it("should never take another device's app when Metro is shared", () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      expect(select([app('b', 'B')], true)).toBeUndefined();
    });

    it.each(['appId', 'description'])('should take the newest of two apps on one device, told apart by %s', (field) => {
      const select = createHermesSelector({ deviceNames: ['A'] });
      const first = { ...app('first', 'A'), [field]: 'com.example.first' };
      const second = { ...app('second', 'A'), [field]: 'com.example.second' };
      expect(select([first, second])?.id).toBe('second');
    });

    it('should throw only on the last attempt when workers share Metro and two devices have the same name', () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      const targets = [app('a1', 'A'), app('a2', 'A')];
      expect(select(targets, false)).toBeUndefined();
      expect(() => select(targets, true)).toThrow(TargetSelectionError);
    });

    it('should throw at once for a repeated name clash, but still wait for an app that is missing', () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true, failOnNameClash: true });
      expect(() => select([app('a1', 'A'), app('a2', 'A')], false)).toThrow(TargetSelectionError);
      expect(select([app('b', 'B')], false)).toBeUndefined();
    });

    it("should take the newest app when two devices have the same name and Metro isn't shared", () => {
      const select = createHermesSelector({ deviceNames: ['A'] });
      expect(select([app('a1', 'A'), app('a2', 'A')])?.id).toBe('a2');
    });

    it("should throw when Metro is shared and the device's name is unknown", () => {
      const select = createHermesSelector({ sharedMetro: true });
      expect(() => select([app('b', 'B')])).toThrow(TargetSelectionError);
    });

    it('should take the newest app when Metro gives no device names', () => {
      const select = createHermesSelector({ deviceNames: ['A'], sharedMetro: true });
      expect(select([target({ id: 'x' }), target({ id: 'y' })])?.id).toBe('y');
    });
  });
});
