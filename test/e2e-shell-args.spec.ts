import { describe, expect, it } from 'vitest';
import { execWithEnv, quoteShellArg } from '../e2e/lib/utils.ts';

describe('quoteShellArg', () => {
  it('should keep each argument whole when the shell runs the command', async () => {
    const args = ['--mochaOpts.grep', "listWindows() isn't  empty", '--spec', 'a folder/*.ts', '$HOME'];
    const command = [
      'node',
      '-p',
      quoteShellArg('JSON.stringify(process.argv.slice(1))'),
      '--',
      ...args.map(quoteShellArg),
    ];
    const { stdout } = await execWithEnv(command.join(' '));
    expect(JSON.parse(stdout)).toEqual(args);
  });
});
