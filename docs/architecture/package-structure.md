# Package Structure

How a package in `packages/` is laid out, named and built. To add a service, follow the [add-native-service skill](../../.claude/skills/add-native-service/SKILL.md).

## Layout

A TypeScript package has:

- `src/index.ts`, its entry point. A service also has `launcher.ts`, `service.ts` and `session.ts`.
- `test/`, with `*.spec.ts` files.
- `tsconfig.json`, extending `../../tsconfig.base.json`.
- `vitest.config.ts`, which sets the package's own coverage thresholds.
- Optionally `wdio-bundler.config.ts`, to configure the build.

`pnpm build` runs `scripts/build-package.ts`, which builds the package with `@wdio/bundler` into `dist/esm` and `dist/cjs`.

A Rust crate has its `Cargo.toml` and a committed `Cargo.lock`. A crate with a JavaScript side keeps its source in `guest-js/` and builds it to `dist-js/`.

## Naming

- npm packages use the `@wdio/` scope: `@wdio/<framework>-service` for a service and `@wdio/native-<name>` for a package the services share.
- Rust crates use the `wdio-` prefix, which leaves the `dioxus-*` namespace to the Dioxus project, as in `wdio-dioxus-bridge`. Tauri plugins follow Tauri's `tauri-plugin-<name>` convention, as in `tauri-plugin-wdio`.
- Dioxus's crate is a _bridge_, not a _plugin_, because Dioxus has no plugin system.

## package.json

- `"type": "module"`, with `exports` giving both formats:

  ```json
  "exports": {
    ".": {
      "import": { "types": "./dist/esm/index.d.ts", "default": "./dist/esm/index.js" },
      "require": { "types": "./dist/cjs/index.d.ts", "default": "./dist/cjs/index.js" }
    }
  }
  ```

- `engines.node` matches `webdriverio`'s.
- A service's peer ranges on `webdriverio` and `@wdio/*` allow the current WebdriverIO major and the previous one. See [WebdriverIO Majors](../setup.md#webdriverio-majors).
- Shared dependency versions come from the catalogs, as `catalog:default`. Workspace packages depend on each other with `workspace:*`.
- `repository.directory` names the package's folder.

## Entry Points

A service's `index.ts` is its single entry point. Keep its exports minimal:

```typescript
// Worker service (default export)
export { default } from './service.js';

// Launcher service (named export)
export { default as launcher } from './launcher.js';

// Session helpers
export { init as startWdioSession, cleanup as cleanupWdioSession } from './session.js';
export { create<Framework>Capabilities } from './session.js';

// Browser re-export
export const browser: WebdriverIO.Browser = wdioBrowser;

// Types
export type { ... } from './types.js';
```

- The `default` export is the worker service class, and the named `launcher` export is the launcher service class.
- Always export the session helpers: `startWdioSession`, `cleanupWdioSession` and `create*Capabilities`.
- Re-export `browser` from `@wdio/globals` for standalone use.
- Import `@wdio/native-types` for its module augmentation.
- Don't re-export internal utilities, driver management or error classes.
