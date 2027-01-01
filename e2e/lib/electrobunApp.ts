import { existsSync, globSync, statSync } from 'node:fs';
import { join } from 'node:path';

// macOS/CEF pins the driver to the bundled Chromium major (bump alongside the CEF pin).
export const cefBrowserVersion = process.platform === 'darwin' ? { browserVersion: '156' } : {};

/**
 * Locate the built Electrobun app bundle.
 *
 * The `build/<environment>/` subdir (dev/canary/stable) isn't fixed across the beta
 * toolchain, so glob for the bundle rather than hardcoding a subpath; CI can pin an
 * exact one via `ELECTROBUN_APP_PATH`.
 */
export function resolveElectrobunAppPath(dir: string): string {
  const override = process.env.ELECTROBUN_APP_PATH;
  if (override) {
    return override;
  }

  const buildDir = join(dir, 'build');
  if (!existsSync(buildDir)) {
    throw new Error(
      `Electrobun build directory not found: ${buildDir}. ` +
        'Run `electrobun build` in fixtures/e2e-apps/electrobun first ' +
        '(or set ELECTROBUN_APP_PATH to the built bundle).',
    );
  }

  const newest = (paths: string[]): string => {
    const mtimeOf = (p: string): number => {
      try {
        return statSync(p).mtimeMs;
      } catch {
        return 0;
      }
    };
    return paths.map((path) => ({ path, mtime: mtimeOf(path) })).sort((a, b) => b.mtime - a.mtime)[0].path;
  };

  if (process.platform === 'darwin') {
    // `**/*.app` also matches helper bundles nested INSIDE the main app
    // (`…/Contents/Frameworks/bun Helper (GPU).app`); keep only top-level `.app`s or
    // we'd resolve appBinaryPath to a helper.
    const bundles = globSync(join(buildDir, '**', '*.app')).filter((p) => !/\.app[\\/]/.test(p));
    if (bundles.length > 0) {
      return newest(bundles);
    }
    throw new Error(
      `No Electrobun .app bundle found under ${buildDir}. ` +
        'Set ELECTROBUN_APP_PATH to the built app bundle (or its inner binary).',
    );
  }

  // Linux/Windows: electrobun emits `build/<env>/<App>/bin/launcher[.exe]`.
  const launcherName = process.platform === 'win32' ? 'launcher.exe' : 'launcher';
  const launchers = globSync(join(buildDir, '**', 'bin', launcherName));
  if (launchers.length > 0) {
    return newest(launchers);
  }
  throw new Error(
    `No Electrobun launcher (bin/${launcherName}) found under ${buildDir}. ` +
      'Set ELECTROBUN_APP_PATH to the built launcher binary.',
  );
}
