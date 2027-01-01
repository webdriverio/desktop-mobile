import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ElectrobunCapabilities, ElectrobunServiceOptions } from '@wdio/native-types';

import { cefBrowserVersion, resolveElectrobunAppPath } from './lib/electrobunApp.js';
import { getLogDirName } from './lib/utils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const appDir = join(__dirname, '..', 'fixtures', 'e2e-apps', 'electrobun');

const appBinaryPath = resolveElectrobunAppPath(appDir);
if (!existsSync(appBinaryPath)) {
  throw new Error(`Electrobun app path does not exist: ${appBinaryPath}. Make sure the app is built.`);
}

const testType = (process.env.TEST_TYPE as string) || 'standard';

let specs: string[] = [];
let exclude: string[] = [];
// macOS CEF is single-instance; elsewhere run 2 parallel workers (why: launcher.ts / README).
let maxInstances = process.platform === 'darwin' ? 1 : 2;

// `window` and `deeplink` run in their own passes; upstream CEF gaps on the macOS path
// keep them out of the default suite (see those spec files; per-OS CI wiring in ci.yml).
switch (testType) {
  case 'window':
    specs = ['./test/electrobun/window.spec.ts'];
    break;
  case 'multiremote':
    // Multiremote drives both instances from ONE worker.
    specs = ['./test/electrobun/multiremote/*.spec.ts'];
    maxInstances = 1;
    break;
  case 'deeplink':
    // Deeplink tests dispatch the OS protocol handler and must not race parallel apps.
    specs = ['./test/electrobun/deeplink.spec.ts'];
    maxInstances = 1;
    break;
  default:
    specs = ['./test/electrobun/*.spec.ts'];
    exclude = ['./test/electrobun/window.spec.ts', './test/electrobun/deeplink.spec.ts'];
    break;
}

type ElectrobunCapability = ElectrobunCapabilities & {
  'wdio:electrobunServiceOptions': ElectrobunServiceOptions;
};

const electrobunServiceOptions: ElectrobunServiceOptions = {
  appBinaryPath,
  appArgs: ['foo', 'bar=baz'],
  // For the logging spec: the Bun backend's output on macOS and Windows, and the webview console on Linux.
  captureBackendLogs: process.platform !== 'linux',
  captureFrontendLogs: process.platform === 'linux',
};

const baseCapability: ElectrobunCapability = {
  // 'electrobun' is a placeholder the launcher rewrites to the real browserName per platform.
  browserName: 'electrobun',
  ...cefBrowserVersion,
  'wdio:electrobunServiceOptions': electrobunServiceOptions,
};

const capabilities =
  testType === 'multiremote'
    ? { instanceA: { capabilities: { ...baseCapability } }, instanceB: { capabilities: { ...baseCapability } } }
    : [baseCapability];

const logDirName = getLogDirName(testType, 'electrobun');
const logDir = join(__dirname, 'logs', logDirName);

export const config = {
  runner: 'local',
  specs,
  exclude,
  maxInstances,
  capabilities,
  logLevel: 'info',
  bail: 0,
  // A spec-FILE retry re-spawns a fresh CEF instance to escape the macOS global-context
  // race (root cause: nativeMode.ts / README); mochaOpts.retries can't, since it reuses the
  // same wedged instance. Bumped to 3 (4 attempts/spec), from 2 where the gate occasionally
  // exhausted retries. Drop back once the upstream fix lands.
  specFileRetries: 3,
  specFileRetriesDeferred: false,
  baseUrl: '',
  waitforTimeout: 10000,
  // On Linux/WebKitGTK a New Session occasionally hangs the full timeout before attaching
  // (~1 in 6 specs). Fail fast at 45s (a healthy New Session takes a few seconds) so the retry
  // re-spawns a fresh app instead of burning ~120s per attempt.
  connectionRetryTimeout: process.platform === 'linux' ? 45_000 : 120_000,
  connectionRetryCount: 3,
  // Headless Weston never brings the WebKitGTK app up.
  displayServer: 'xvfb',
  services: ['electrobun'],
  framework: 'mocha',
  reporters: ['spec'],
  mochaOpts: {
    ui: 'bdd',
    timeout: 60000,
    retries: 2,
  },
  outputDir: logDir,
};
