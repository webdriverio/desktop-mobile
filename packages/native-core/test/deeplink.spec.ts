import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

import { executeDeeplinkCommand, getPlatformCommand, validateDeeplinkUrl } from '../src/deeplink.js';

vi.mock('node:child_process', () => ({
  spawn: vi.fn(() => ({
    pid: 12345,
    unref: vi.fn(),
    on: vi.fn(),
  })),
}));

describe('deeplink', () => {
  describe('validateDeeplinkUrl', () => {
    it('should accept a well-formed custom protocol URL', () => {
      expect(validateDeeplinkUrl('myapp://open?file=test.txt')).toBe('myapp://open?file=test.txt');
    });

    it('should accept a URL with no path', () => {
      expect(validateDeeplinkUrl('myapp://')).toBe('myapp://');
    });

    it('should reject malformed URLs', () => {
      expect(() => validateDeeplinkUrl('not a url')).toThrow(/Invalid deeplink URL/);
      expect(() => validateDeeplinkUrl('')).toThrow(/Invalid deeplink URL/);
    });

    it('should reject http URLs', () => {
      expect(() => validateDeeplinkUrl('http://example.com')).toThrow(/Invalid deeplink protocol: http/);
    });

    it('should reject https URLs', () => {
      expect(() => validateDeeplinkUrl('https://example.com')).toThrow(/Invalid deeplink protocol: https/);
    });

    it('should reject file URLs', () => {
      expect(() => validateDeeplinkUrl('file:///tmp/test')).toThrow(/Invalid deeplink protocol: file/);
    });
  });

  describe('getPlatformCommand', () => {
    it('should return rundll32 invocation on Windows', () => {
      expect(getPlatformCommand('myapp://test', 'win32')).toEqual({
        command: 'rundll32.exe',
        args: ['url.dll,FileProtocolHandler', 'myapp://test'],
      });
    });

    it('should return open on macOS', () => {
      expect(getPlatformCommand('myapp://test', 'darwin')).toEqual({
        command: 'open',
        args: ['myapp://test'],
      });
    });

    it.each([
      [
        'myapp://a?next=https%3A%2F%2Fb.com%2F%3Fc%3D1%26d%3D2%23e',
        'myapp://a?next=https%3A%2F%2Fb.com%2F%3Fc%3D1%26d%3D2%23e',
      ],
      ['myapp://a?name=J%20D&tags[]=1', 'myapp://a?name=J%20D&tags%5B%5D=1'],
      ['myapp://a?name=J D|é#top', 'myapp://a?name=J%20D%7C%C3%A9#top'],
      ['myapp://a?b=%2520&c=100%', 'myapp://a?b=%2520&c=100%25'],
      ['myapp://[::1]:3000/a?tags[]=1', 'myapp://[::1]:3000/a?tags%5B%5D=1'],
    ])('should encode only what a URL does not allow on macOS: %s', (url, expected) => {
      expect(getPlatformCommand(url, 'darwin').args).toEqual([expected]);
    });

    it('should return gio open on Linux', () => {
      expect(getPlatformCommand('myapp://test', 'linux')).toEqual({
        command: 'gio',
        args: ['open', 'myapp://test'],
      });
    });

    it('should throw on unsupported platforms', () => {
      expect(() => getPlatformCommand('myapp://test', 'aix')).toThrow(/Unsupported platform/);
    });
  });

  describe('executeDeeplinkCommand', () => {
    it('should resolve after spawning', async () => {
      const { spawn } = await import('node:child_process');
      await executeDeeplinkCommand('open', ['myapp://test']);
      expect(spawn).toHaveBeenCalledWith('open', ['myapp://test'], expect.objectContaining({ detached: true }));
    });

    it('should forward a custom env to the spawned process', async () => {
      const { spawn } = await import('node:child_process');
      const env = { CUSTOM: 'value' };
      await executeDeeplinkCommand('open', ['myapp://test'], env);
      expect(spawn).toHaveBeenCalledWith('open', ['myapp://test'], expect.objectContaining({ env }));
    });

    it('should reject when the command fails to start', async () => {
      const { spawn } = await import('node:child_process');
      const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
      vi.mocked(spawn).mockImplementationOnce(() => {
        process.nextTick(() => child.emit('error', new Error('ENOENT')));
        return child as unknown as ChildProcess;
      });
      await expect(executeDeeplinkCommand('missing', ['myapp://test'])).rejects.toThrow(
        'Failed to trigger deeplink: ENOENT',
      );
    });

    it('should reject when spawn throws', async () => {
      const { spawn } = await import('node:child_process');
      vi.mocked(spawn).mockImplementationOnce(() => {
        throw new Error('Spawn failed');
      });
      await expect(executeDeeplinkCommand('open', ['myapp://test'])).rejects.toThrow(
        'Failed to trigger deeplink: Spawn failed',
      );
    });
  });
});
