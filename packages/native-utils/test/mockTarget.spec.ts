import { describe, expect, it } from 'vitest';

import { targetMatcher, targetPattern } from '../src/mockTarget.js';

describe('targetPattern', () => {
  it.each([
    ['dialog', 'dialog', true],
    ['dialog', 'dialog.showOpenDialog', true],
    ['dialog', 'dialog.showOpenDialog.inner', true],
    ['dialog', 'dialogs', false],
    ['net', 'netLog', false],
    ['dialog.show', 'dialog.showOpenDialog', false],
    ['api.', 'api.fetch', false],
    ['api.', 'api.', true],
    ['read', 'read_file', false],
    ['dialog.show*', 'dialog.showOpenDialog', true],
    ['dialog.show*', 'dialog.show', true],
    ['dialog.show*', 'app.dialog.showOpenDialog', false],
    ['read_*', 'read_file', true],
    ['read_*', 'reader', false],
    ['*_file', 'read_file', true],
    ['plugin:event|*', 'plugin:event|emit', true],
    ['plugin:event|*', 'plugin:event', false],
    ['files:*', 'files:open', true],
    ['a.b', 'aXb', false],
    ['(x)+', '(x)+', true],
    ['(x)+', 'xx', false],
    ['[a-z]', 'b', false],
    ['$^', '$^', true],
  ])('should match %j against %j: %s', (target, name, expected) => {
    expect(targetPattern(target).test(name)).toBe(expected);
  });

  it('should work from its source alone, for in-app matching', () => {
    expect(new RegExp(targetPattern('read_*').source).test('read_file')).toBe(true);
  });
});

describe('targetMatcher', () => {
  it.each([undefined, ''])('should return no matcher for the target %j, which covers every mock', (target) => {
    expect(targetMatcher(target)).toBeUndefined();
  });

  it('should match bare names without a namespace', () => {
    const matches = targetMatcher('api');

    expect(matches?.('api.fetchData')).toBe(true);
    expect(matches?.('api2.fetchData')).toBe(false);
  });

  it('should match the name after the namespace', () => {
    const matches = targetMatcher('read_*', 'tauri');

    expect(matches?.('tauri.read_file')).toBe(true);
    expect(matches?.('tauri.write_file')).toBe(false);
  });

  it('should not match a name outside the namespace', () => {
    expect(targetMatcher('read_file', 'tauri')?.('read_file')).toBe(false);
  });

  it('should not match the namespace in the target', () => {
    expect(targetMatcher('tauri.read_file', 'tauri')?.('tauri.read_file')).toBe(false);
  });
});
