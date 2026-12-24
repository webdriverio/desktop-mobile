import { defineConfig } from 'vitest/config';

// Tests for scripts/ and checks on the repo itself — run via `pnpm test:scripts` (wired into
// the unconditional lint CI job). Kept separate from vitest.config.ts, which is
// the shared base config that packages extend.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.spec.ts'],
  },
});
