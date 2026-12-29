import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ConfigLoader } from '../../src/cli/loader.js';
import { Logger } from '../../src/cli/logger.js';

describe('ConfigLoader with a TypeScript config', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'wdio-bundler-'));
    await writeFile(join(dir, 'wdio-bundler.config.ts'), "export default { esm: { input: 'src/index.ts' } };\n");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('should load one config concurrently and leave no temp files behind', async () => {
    const load = () => new ConfigLoader(dir, Logger.create()).loadConfig();

    const configs = await Promise.all([load(), load(), load(), load()]);

    expect(configs.map((config) => config.esm)).toStrictEqual(Array(4).fill({ input: 'src/index.ts' }));
    expect(await readdir(dir)).toStrictEqual(['wdio-bundler.config.ts']);
  }, 30_000);
});
