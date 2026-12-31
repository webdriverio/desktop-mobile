# Deeplink Testing

`browser.dioxus.triggerDeeplink(url)` opens a custom-scheme URL, such as `myapp://open?file=test.txt`, through the operating system, so your app receives it the way it would in production.

## Prerequisites

Your app has to be registered with the operating system as the handler for its URL scheme, and has to handle the URLs it receives. See [App Setup](#app-setup).

To let tests check the result, have the handler record what it received where `browser.dioxus.execute()` can read it, such as a property on `window`.

## App Setup

### macOS

Declare the scheme in `Dioxus.toml`, which needs `dx` 0.7.4 or later:

```toml
[deep_links]
schemes = ["myapp"]
```

`dx build` adds it to the app bundle's `Info.plist`. Older versions of `dx` ignore this setting. With those, write a complete `Info.plist` with the scheme under `CFBundleURLTypes`, and set `macos_info_plist` to its path under `[application]`.

`dx bundle` doesn't add the scheme. For the app you ship, set `info_plist_path` under `[bundle.macos]` to a complete `Info.plist` that has it.

Test the binary inside the bundle, such as `MyApp.app/Contents/MacOS/my-app`. macOS can't open the scheme in a binary that isn't in a bundle.

The running app receives the URL in tao's `Event::Opened`. Handle it in a component that stays mounted, such as your root component:

```rust
use dioxus::desktop::{tao::event::Event, use_wry_event_handler};
use dioxus::prelude::*;

#[component]
fn App() -> Element {
    use_wry_event_handler(|event, _| {
        if let Event::Opened { urls } = event {
            for url in urls {
                handle_deeplink(url.as_str());
            }
        }
    });

    rsx! {
        h1 { "Hello, Dioxus!" }
    }
}
```

`handle_deeplink` can call `document::eval()` to record the URL on `window`.

When a deeplink launches the app, the URL arrives before any component is mounted, so this hook misses it. To handle that case too, set `Config::with_custom_event_handler`, which receives every URL. It runs outside the Dioxus runtime, where calling `document::eval()` panics, so store the URL there and read it from a component.

### Windows and Linux

Register the scheme with a command that runs your app: under `HKEY_CURRENT_USER\Software\Classes` on Windows, or in a `.desktop` file on Linux. The OS runs that command for each URL, which starts a second copy of the app with the URL as an argument. That copy has to read the URL from `std::env::args()`, pass it to the running app and exit. Dioxus has no single-instance support, so how it passes the URL on is up to your app.

## Usage

The app handles the URL some time after `triggerDeeplink()` resolves, so wait for the result:

```typescript
it('should open the file named in the deeplink', async () => {
  await browser.dioxus.triggerDeeplink('myapp://open?file=test.txt');

  await browser.waitUntil(async () => (await browser.dioxus.execute(() => globalThis.lastOpenedFile)) === 'test.txt', {
    timeout: 5000,
    timeoutMsg: 'The app did not handle the deeplink',
  });
});
```

Only custom schemes work. `http`, `https` and `file` URLs are rejected:

```typescript
await expect(browser.dioxus.triggerDeeplink('https://example.com')).rejects.toThrow('Invalid deeplink protocol');
```

## How the URL Is Opened

| Platform | Command                                      |
| -------- | -------------------------------------------- |
| macOS    | `open <url>`                                 |
| Linux    | `gio open <url>`                             |
| Windows  | `rundll32 url.dll,FileProtocolHandler <url>` |

## Multiremote

In a session where two instances run the same app, `triggerDeeplink()` throws, on every instance and on the root. It opens the URL through the OS, which can't pick one of two copies of the same app: it starts another copy or hands the URL to either one.

When each instance runs a different app, the call goes through, but the OS opens the URL in the app that handles its scheme, not necessarily the calling instance's. A root call opens it only once.

## Common Issues

If the app never receives the URL:

- Check that the app is registered as the handler for the scheme. Opening the URL from a terminal with the command above should reach the app.
- Check that the app's handler is set up before the test triggers the deeplink.
- Wait for the result with `waitUntil`, as above, rather than reading it straight away.

## See Also

- [API Reference](./api-reference.md#browserdioxustriggerdeeplinkurl)
