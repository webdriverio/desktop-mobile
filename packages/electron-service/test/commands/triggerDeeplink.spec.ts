import { mockPlatform, restorePlatform } from '@repo/test-utils';
import type { ElectronServiceGlobalOptions } from '@wdio/native-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Hoist mock creation before all imports
const { mockSpawn } = vi.hoisted(() => {
  return {
    mockSpawn: vi.fn(),
  };
});

// Mock child_process before importing
vi.mock('node:child_process', () => ({
  default: {
    spawn: mockSpawn,
  },
  spawn: mockSpawn,
}));

// Mock logger
vi.mock('@wdio/native-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wdio/native-utils')>()),
  createLogger: () => ({
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    trace: vi.fn(),
  }),
}));

// Import after mocks are set up
import { appendUserDataDir, triggerDeeplink } from '../../src/commands/triggerDeeplink.js';

describe('appendUserDataDir', () => {
  it('should append userData parameter to URL without query string', () => {
    const result = appendUserDataDir('myapp://test', '/tmp/user-data');
    expect(result).toBe('myapp://test?userData=%2Ftmp%2Fuser-data');
  });

  it('should append userData parameter to URL with existing query string', () => {
    const result = appendUserDataDir('myapp://test?foo=bar', '/tmp/user-data');
    expect(result).toBe('myapp://test?foo=bar&userData=%2Ftmp%2Fuser-data');
  });

  it('should preserve existing query parameters', () => {
    const result = appendUserDataDir('myapp://test?param1=value1&param2=value2', '/custom/path');
    const url = new URL(result);
    expect(url.searchParams.get('param1')).toBe('value1');
    expect(url.searchParams.get('param2')).toBe('value2');
    expect(url.searchParams.get('userData')).toBe('/custom/path');
  });

  it('should overwrite existing userData parameter', () => {
    const result = appendUserDataDir('myapp://test?userData=/old/path', '/new/path');
    expect(result).toBe('myapp://test?userData=%2Fnew%2Fpath');
  });

  it('should handle URLs with fragments', () => {
    const result = appendUserDataDir('myapp://test#fragment', '/tmp/user-data');
    const url = new URL(result);
    expect(url.searchParams.get('userData')).toBe('/tmp/user-data');
    expect(url.hash).toBe('#fragment');
  });

  it('should handle complex query parameters (arrays)', () => {
    const result = appendUserDataDir('myapp://test?array[]=a&array[]=b', '/tmp/user-data');
    const url = new URL(result);
    expect(url.searchParams.get('array[]')).toBe('a'); // First value
    expect(url.searchParams.get('userData')).toBe('/tmp/user-data');
  });

  it('should handle Windows paths with backslashes', () => {
    const result = appendUserDataDir('myapp://test', 'C:\\Users\\Test\\AppData');
    const url = new URL(result);
    expect(url.searchParams.get('userData')).toBe('C:\\Users\\Test\\AppData');
  });
});

describe('triggerDeeplink', () => {
  let mockContext: {
    browser?: WebdriverIO.Browser;
    globalOptions: ElectronServiceGlobalOptions;
    userDataDir?: string;
    instancesShareApp?: boolean;
  };
  let mockChildProcess: any;

  beforeEach(() => {
    mockSpawn.mockClear();
    mockContext = {
      globalOptions: {},
      userDataDir: undefined,
    };

    // Setup spawn mock for each test
    mockChildProcess = {
      on: vi.fn(),
      unref: vi.fn(),
    };
    mockSpawn.mockReturnValue(mockChildProcess as any);
  });

  describe('URL validation', () => {
    it('should validate URL before processing', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };

      await expect(triggerDeeplink.call(mockContext, 'https://example.com')).rejects.toThrow(
        'Invalid deeplink protocol: https',
      );
    });

    it('should reject malformed URLs', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };

      await expect(triggerDeeplink.call(mockContext, 'not a url')).rejects.toThrow('Invalid deeplink URL');
    });
  });

  describe('Windows platform behavior', () => {
    beforeEach(() => {
      mockSpawn.mockClear();
      mockPlatform('win32');
    });

    afterEach(() => {
      restorePlatform();
    });

    it('should trigger the deeplink on Windows without appBinaryPath (auto-detected binary)', async () => {
      mockContext.globalOptions = {};

      await expect(triggerDeeplink.call(mockContext, 'myapp://test')).resolves.toBeUndefined();

      expect(mockSpawn).toHaveBeenCalledWith(
        'rundll32.exe',
        ['url.dll,FileProtocolHandler', expect.stringContaining('myapp://test')],
        expect.any(Object),
      );
    });

    it('should append userData to URL on Windows when userDataDir is set', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = 'C:\\Users\\Test\\AppData';

      await triggerDeeplink.call(mockContext, 'myapp://test');

      // Verify that spawn was called with a URL containing userData
      const spawnCall = mockSpawn.mock.calls[0];
      const urlArg = spawnCall[1][1]; // The URL is the 2nd argument in ['url.dll,FileProtocolHandler', url]
      expect(urlArg).toContain('userData=');
    });

    it('should not append userData on Windows when userDataDir is missing', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = undefined;

      await triggerDeeplink.call(mockContext, 'myapp://test');

      // Verify that spawn was called with the original URL
      const spawnCall = mockSpawn.mock.calls[0];
      const urlArg = spawnCall[1][1];
      expect(urlArg).toBe('myapp://test');
    });
  });

  describe('macOS platform behavior', () => {
    beforeEach(() => {
      mockSpawn.mockClear();
      mockPlatform('darwin');
    });

    afterEach(() => {
      restorePlatform();
    });

    it('should not require appBinaryPath on macOS', async () => {
      mockContext.globalOptions = {};

      await expect(triggerDeeplink.call(mockContext, 'myapp://test')).resolves.toBeUndefined();
    });

    it('should not append userData on macOS', async () => {
      mockContext.globalOptions = {};
      mockContext.userDataDir = '/tmp/user-data';

      await triggerDeeplink.call(mockContext, 'myapp://test');

      // Verify that spawn was called with the original URL
      const spawnCall = mockSpawn.mock.calls[0];
      expect(spawnCall[1][0]).toBe('myapp://test');
      expect(spawnCall[1][0]).not.toContain('userData=');
    });

    it('should keep the encoding of a URL passed as a parameter', async () => {
      const url = 'myapp://login?next=https%3A%2F%2Fexample.com%2F%3Fa%3D1%26b%3D2%23top&user=J%20Doe';

      await triggerDeeplink.call(mockContext, url);

      expect(mockSpawn).toHaveBeenCalledWith('open', [url], expect.any(Object));
    });

    it('should refuse to open the URL when two multiremote instances run the same app', async () => {
      const execute = vi.fn();
      mockContext.browser = { electron: { execute } } as unknown as WebdriverIO.Browser;
      mockContext.instancesShareApp = true;

      await expect(triggerDeeplink.call(mockContext, 'myapp://test')).rejects.toMatchObject({
        message: expect.stringContaining(
          "triggerDeeplink() can't reach a multiremote instance on macOS when two instances run the same app",
        ),
      });
      expect(mockSpawn).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
    });
  });

  describe('Linux platform behavior', () => {
    beforeEach(() => {
      mockSpawn.mockClear();
      mockPlatform('linux');
    });

    afterEach(() => {
      restorePlatform();
    });

    it('should not require appBinaryPath on Linux', async () => {
      mockContext.globalOptions = {};

      await expect(triggerDeeplink.call(mockContext, 'myapp://test')).resolves.toBeUndefined();
    });

    it('should append userData on Linux', async () => {
      mockContext.globalOptions = {};
      mockContext.userDataDir = '/tmp/user-data';

      await triggerDeeplink.call(mockContext, 'myapp://test');

      // Verify that spawn was called with userData appended
      const spawnCall = mockSpawn.mock.calls[0];
      expect(spawnCall[1][1]).toContain('userData=');
      expect(spawnCall[1][1]).toContain(encodeURIComponent('/tmp/user-data'));
    });

    it('should still open the URL with userData when two multiremote instances run the same app', async () => {
      mockContext.userDataDir = '/tmp/user-data';
      mockContext.instancesShareApp = true;

      await triggerDeeplink.call(mockContext, 'myapp://test');

      expect(mockSpawn.mock.calls[0][1][1]).toContain(encodeURIComponent('/tmp/user-data'));
    });
  });

  describe('userData auto-detection', () => {
    beforeEach(() => {
      mockPlatform('win32');
    });

    afterEach(() => {
      restorePlatform();
    });

    it('should auto-detect userDataDir from the running app when not already set', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = undefined;
      mockContext.browser = {
        electron: {
          execute: vi.fn().mockResolvedValue('C:\\Users\\Test\\AppData\\Roaming\\myapp'),
        },
      } as unknown as WebdriverIO.Browser;

      await triggerDeeplink.call(mockContext, 'myapp://test');

      expect(mockContext.browser.electron.execute).toHaveBeenCalledWith(expect.any(Function));
      expect(mockContext.userDataDir).toBe('C:\\Users\\Test\\AppData\\Roaming\\myapp');
      // Verify userData was appended to the URL
      const spawnCall = mockSpawn.mock.calls[0];
      const urlArg = spawnCall[1][1];
      expect(urlArg).toContain('userData=');
    });

    it('should cache userDataDir after first auto-detection', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = undefined;
      mockContext.browser = {
        electron: {
          execute: vi.fn().mockResolvedValue('C:\\Users\\Test\\AppData'),
        },
      } as unknown as WebdriverIO.Browser;

      await triggerDeeplink.call(mockContext, 'myapp://test');
      expect(mockContext.userDataDir).toBe('C:\\Users\\Test\\AppData');

      // Second call should use cached value
      mockSpawn.mockClear();
      await triggerDeeplink.call(mockContext, 'myapp://test2');
      expect(mockContext.browser.electron.execute).toHaveBeenCalledTimes(1); // Only called once
    });

    it('should skip auto-detection if userDataDir is already set', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = 'C:\\existing\\path';
      mockContext.browser = {
        electron: {
          execute: vi.fn(),
        },
      } as unknown as WebdriverIO.Browser;

      await triggerDeeplink.call(mockContext, 'myapp://test');
      expect(mockContext.browser.electron.execute).not.toHaveBeenCalled();
    });

    it('should handle auto-detection failure gracefully', async () => {
      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = undefined;
      mockContext.browser = {
        electron: {
          execute: vi.fn().mockRejectedValue(new Error('CDP bridge not available')),
        },
      } as unknown as WebdriverIO.Browser;

      // Should not throw despite auto-detection failure
      await triggerDeeplink.call(mockContext, 'myapp://test');

      // userData should not be set
      expect(mockContext.userDataDir).toBeUndefined();
      // URL should not contain userData param
      const spawnCall = mockSpawn.mock.calls[0];
      const urlArg = spawnCall[1][1];
      expect(urlArg).toBe('myapp://test');
    });
  });

  describe('Error handling', () => {
    beforeEach(() => {
      mockPlatform('darwin');
    });

    afterEach(() => {
      restorePlatform();
    });

    it('should propagate errors from executeDeeplinkCommand', async () => {
      mockContext.globalOptions = {};

      // Mock spawn to throw error
      mockChildProcess.on.mockImplementation((event: string, callback: (error: Error) => void) => {
        if (event === 'error') {
          process.nextTick(() => callback(new Error('Command failed')));
        }
      });

      await expect(triggerDeeplink.call(mockContext, 'myapp://test')).rejects.toThrow(
        'Failed to trigger deeplink: Command failed',
      );
    });
  });

  describe('Integration tests', () => {
    afterEach(() => {
      restorePlatform();
    });

    it('should handle complete Windows flow with all options', async () => {
      mockPlatform('win32');

      mockContext.globalOptions = { appBinaryPath: 'C:\\app.exe' };
      mockContext.userDataDir = 'C:\\Users\\Test\\AppData';

      await triggerDeeplink.call(mockContext, 'myapp://test?foo=bar');

      expect(mockSpawn).toHaveBeenCalledWith(
        'rundll32.exe',
        expect.arrayContaining(['url.dll,FileProtocolHandler']),
        expect.objectContaining({
          detached: true,
          stdio: 'ignore',
        }),
      );

      // Verify URL includes both original params and userData
      const spawnCall = mockSpawn.mock.calls[0];
      const urlArg = spawnCall[1][1]; // The URL is the 2nd argument
      expect(urlArg).toContain('foo=bar');
      expect(urlArg).toContain('userData=');
    });

    it('should handle complete macOS flow', async () => {
      mockPlatform('darwin');

      mockContext.globalOptions = {};

      await triggerDeeplink.call(mockContext, 'myapp://test?foo=bar');

      expect(mockSpawn).toHaveBeenCalledWith(
        'open',
        ['myapp://test?foo=bar'],
        expect.objectContaining({
          detached: true,
          stdio: 'ignore',
        }),
      );
    });

    it('should handle complete Linux flow', async () => {
      mockPlatform('linux');

      mockContext.globalOptions = {};

      await triggerDeeplink.call(mockContext, 'myapp://test?foo=bar');

      expect(mockSpawn).toHaveBeenCalledWith(
        'gio',
        ['open', 'myapp://test?foo=bar'],
        expect.objectContaining({
          detached: true,
          stdio: 'ignore',
        }),
      );
    });

    it('should preserve complex URL parameters', async () => {
      mockPlatform('darwin');

      mockContext.globalOptions = {};

      const complexUrl = 'myapp://action?array[]=a&array[]=b&nested[key]=value#fragment';
      await triggerDeeplink.call(mockContext, complexUrl);

      const spawnCall = mockSpawn.mock.calls[0];
      expect(spawnCall[1][0]).toBe('myapp://action?array%5B%5D=a&array%5B%5D=b&nested%5Bkey%5D=value#fragment');
    });
  });
});
