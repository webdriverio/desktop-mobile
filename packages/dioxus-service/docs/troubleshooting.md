# Troubleshooting

Solutions for common issues when testing Dioxus applications with WebdriverIO.

## Bridge Issues

### "Embedded WebDriver server did not become ready", "Bridge not available", or execute always returns undefined

`wdio-dioxus` is not wired into your app, or the app's window never registered with it. Its `install()` starts the WebDriver server the service connects to and installs the bridge.

**Check 1: `wdio-dioxus` in dependencies**

```toml
# Cargo.toml
[dependencies]
wdio-dioxus = "2"
```

**Check 2: `install()` called in `main.rs`**

```rust
fn main() {
    let mut config = dioxus::desktop::Config::new();
    #[cfg(debug_assertions)]
    {
        config = wdio_dioxus::install(config);
    }
    dioxus::LaunchBuilder::desktop().with_cfg(config).launch(App);
}
```

If your app sets its own `with_on_window` callback after `install()`, call `wdio_dioxus::on_window` from it, or the window never registers and the service times out. With the embedded driver on Windows, it also turns on focus emulation, without which a field in a background window fires no `change` when focus leaves it. See [App Setup](./app-setup.md#apps-with-their-own-window-callback).

**Check 3: Debug build used for testing**

`wdio-dioxus` is only compiled in debug builds. Ensure you are using `dx build --desktop` (not `dx build --desktop --release`) and the binary path in your config points to the `debug` output, not the `release` one.

**Check 4: Rebuild application**

```bash
cargo clean
dx build --desktop
```

See [App Setup](./app-setup.md) for the complete installation guide.

### Styles or images are missing during tests

The app was built with `cargo build`. Files loaded with `asset!()` are only bundled by `dx`; in a plain `cargo build` binary their paths point at files that don't exist, so they fail to load. Build with `dx build --desktop` and point `appBinaryPath` or `dioxus:options.application` at the `dx` output (see [App Setup](./app-setup.md#step-3-build-in-debug-mode) for the path on each platform).

### Compilation errors from `wdio-dioxus`

`wdio-dioxus` tracks the latest Dioxus release; the exact version it supports is its own `dioxus-desktop` dependency — see its [dependencies on crates.io](https://crates.io/crates/wdio-dioxus).

1. Update your Rust toolchain: `rustup update`
2. Clear the Cargo cache: `cargo clean && dx build --desktop`
3. Pin your `dioxus` to the same minor as `wdio-dioxus`'s `dioxus-desktop` dependency (link above)

---

## Application Issues

### "Failed to spawn Dioxus app"

The service couldn't start the binary at `appBinaryPath` or `dioxus:options.application`. Build the app with `dx build --desktop`, which prints the binary's path, and point the option at it. [App Setup](./app-setup.md#step-3-build-in-debug-mode) lists the path on each platform. A relative path is resolved from the directory you run `wdio` in, so use an absolute one, such as `path.resolve(...)`, if you run it from elsewhere.

### Debug vs. Release Build Mismatch

The driver and bridge are only compiled into debug builds. If you point `appBinaryPath` at a release binary, they will not be present and the service can't connect.

Always use `dx build --desktop` (without `--release`) for testing.

### The App Takes Too Long to Start

The service waits up to `startTimeout`, 60 seconds by default, for the app's WebDriver server to be ready. On a slow machine, raise it:

```typescript
services: [['@wdio/dioxus-service', { startTimeout: 120000 }]],
```

### An Element Isn't Ready Yet

Wait for an element before you use it:

```typescript
const button = await browser.$('button');
await button.waitForDisplayed({ timeout: 10000 });
await button.click();
```

---

### The Window Opens at a Size or Position From an Earlier Run

In debug builds, Dioxus can save the window's size and position when the app exits, and restores them at the next launch. A test that moves, resizes or maximizes the window can therefore change where it opens in later sessions. To avoid that, set both in your app, with `with_inner_size` and `with_position` on its `WindowBuilder`.

---

## Mocking Issues

### Mocking Doesn't Work

**Check 1: Mock Set Up Before Call**

```typescript
// Correct — mock first, then call
const mock = await browser.dioxus.mock('my_command');
await mock.mockReturnValue('test');
await browser.dioxus.execute(({ invoke }) => invoke('my_command'));

// Wrong — calling before mocking
await browser.dioxus.execute(({ invoke }) => invoke('my_command'));
const mock = await browser.dioxus.mock('my_command');
```

**Check 2: Correct Command Name**

```typescript
// Command name must match exactly what your app passes to invoke()
const mock = await browser.dioxus.mock('get_user');
await mock.mockReturnValue({ id: 1 });
```

---

## Multi-Window Issues

### Window Label Not Found

**Error:** `window label "window-1" not found. Available: main`

**Solution:**

```typescript
// Debug: list available windows
const windows = await browser.dioxus.listWindows();
console.log('Available:', windows);
```

Verify the window label matches exactly (case-sensitive) and the window is created before your test runs.

---

## Linux Headless Issues

### "X11 connection refused" or "Cannot open display"

The app has no display: see [Linux Without a Display](./quick-start.md#linux-without-a-display). If you see this error while Weston is running, your app needs X11 (for example, an X11-only crate), so set `displayServer: 'xvfb'`.

---

## CI/CD Issues

### Tests Fail in CI But Pass Locally

**Common Causes:**

1. **Missing Linux build dependencies**

   ```bash
   sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libxdo-dev
   ```

2. **Display server missing on Linux CI** - See [Linux Without a Display](./quick-start.md#linux-without-a-display).

3. **Release binary used instead of debug**
   - Ensure `dx build --desktop` (not `dx build --desktop --release`) is run in CI
   - Verify the binary path in `wdio.conf.ts` points to the `debug` output, not the `release` one

### macOS: Commands Stall or Time Out on CI

On a headless macOS runner, WKWebView can suspend the page of a window that isn't visible. The bridge runs its command loop in the page, so commands stall until they time out, usually between specs.

Dioxus doesn't yet let apps turn this off. [DioxusLabs/dioxus#5587](https://github.com/DioxusLabs/dioxus/pull/5587) adds `Config::with_background_throttling`. Until it's released, you can patch `dioxus-desktop` with that change, as this repo's e2e app does (see the `[patch.crates-io]` block in [`fixtures/e2e-apps/dioxus/Cargo.toml`](../../../fixtures/e2e-apps/dioxus/Cargo.toml)), and disable throttling only under automation:

```rust
#[cfg(debug_assertions)]
{
    if wdio_dioxus::automation::is_requested() {
        config = config.with_background_throttling(
            dioxus::desktop::wry::BackgroundThrottlingPolicy::Disabled,
        );
    }
    config = wdio_dioxus::install(config);
}
```

---

## Debugging

### Capture the App's Logs

```typescript
services: [
  [
    '@wdio/dioxus-service',
    {
      captureBackendLogs: true,
      captureFrontendLogs: true,
    },
  ],
];
```

### Verbose Test Output

```bash
npx wdio run wdio.conf.ts --logLevel debug
```

The service also logs through the [`debug`](https://github.com/debug-js/debug) package. Set `DEBUG` to see its internal steps, for all areas or only some:

```bash
DEBUG=wdio-dioxus-service:* npx wdio run wdio.conf.ts
DEBUG=wdio-dioxus-service:launcher npx wdio run wdio.conf.ts
```

---

## Getting Help

If you're still stuck:

1. **Check [Configuration](./configuration.md)** for all available options
2. **Review [Usage Examples](./usage-examples.md)** for correct patterns
3. **See [App Setup](./app-setup.md)** for what the app needs
4. **Enable debug logging** to see detailed output
5. **Open a discussion** in the [GitHub Discussions](https://github.com/webdriverio/desktop-mobile/discussions)
