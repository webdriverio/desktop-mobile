# tauri-plugin-wdio-webdriver

[![Crates.io](https://img.shields.io/crates/v/tauri-plugin-wdio-webdriver.svg)](https://crates.io/crates/tauri-plugin-wdio-webdriver)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

An embedded W3C WebDriver server for Tauri applications, providing the **embedded** driver provider for `@wdio/tauri-service`. This plugin embeds a WebDriver HTTP server directly inside your Tauri app, eliminating the need for external drivers like `tauri-driver` or CrabNebula.

This is a fork of [`Choochmeque/tauri-plugin-webdriver`](https://github.com/Choochmeque/tauri-plugin-webdriver) with changes for WebdriverIO compatibility.

## When to Use This Plugin

`@wdio/tauri-service` needs this plugin for its `'embedded'` driver provider, the default on every platform. You don't need it with the `'external'` or `'crabnebula'` providers.

## Features

- **W3C WebDriver** — the endpoints are listed under [W3C WebDriver Endpoints](#w3c-webdriver-endpoints)
- **Native platform integration** — Uses native WebView APIs (WKWebView, WebView2, WebKitGTK)
- **Zero configuration** — Add the plugin, and `@wdio/tauri-service` handles the rest
- **No external drivers** — No need to install `tauri-driver`, `msedgedriver`, or `WebKitWebDriver`

### Supported Platforms

| Platform | Status       | Backend               |
| -------- | ------------ | --------------------- |
| macOS    | Full support | WKWebView native APIs |
| Windows  | Full support | WebView2 native APIs  |
| Linux    | Full support | WebKitGTK native APIs |

On Windows, once a WebDriver session starts, the plugin turns on WebView2's focus emulation, so the page acts as focused while its window is in the background, and focus moves fire `focus` and `blur` as they do in a window in front. The page also stays focused and visible whatever the window does: switching windows fires no window `focus` or `blur`, a minimized window fires no `visibilitychange`, and its timers aren't slowed. Turning it on for a page in a background window fires the `focus` the page missed, on the window and on its focused element.

Android and iOS are not supported. The plugin still builds for them, so an app that also targets mobile compiles, but on mobile it does nothing.

## Installation

> **Warning**: This plugin exposes automation capabilities via HTTP. Never register it in production builds.

Add it to your `Cargo.toml`:

```toml
[dependencies]
tauri-plugin-wdio-webdriver = "2"
```

The registration below only runs in debug builds, so release builds never start the server. Even in a debug build, `init()` starts it only when the app is launched with `TAURI_WEBDRIVER_PORT` set, as `@wdio/tauri-service` does, so `tauri dev` and a debug build opened on its own don't open a port. To leave the crate out of release builds entirely, use a feature flag, and gate the registration on `#[cfg(feature = "webdriver")]` instead:

```toml
[features]
webdriver = ["tauri-plugin-wdio-webdriver"]

[dependencies]
tauri-plugin-wdio-webdriver = { version = "2", optional = true }
```

## Usage with @wdio/tauri-service

### 1. Register the plugin

Use conditional compilation to exclude from release builds:

```rust
fn main() {
    let builder = tauri::Builder::default();

    #[cfg(debug_assertions)]
    let builder = builder.plugin(tauri_plugin_wdio_webdriver::init());

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 2. Configure WebdriverIO

```typescript
// wdio.conf.ts
export const config = {
  services: [
    [
      '@wdio/tauri-service',
      {
        driverProvider: 'embedded', // The default, so this line is optional
      },
    ],
  ],

  capabilities: [
    {
      browserName: 'tauri',
      'tauri:options': {
        application: './src-tauri/target/debug/my-app',
      },
    },
  ],
};
```

The service spawns your Tauri app with `TAURI_WEBDRIVER_PORT` set, the plugin starts the WebDriver server on that port, and WebdriverIO connects directly — no external driver process needed.

### 3. Add permissions

Add to your `src-tauri/capabilities/default.json`:

```json
{
  "permissions": [
    "wdio-webdriver:default"
  ]
}
```

## Standalone Usage

The plugin also works with any W3C WebDriver client independently of `@wdio/tauri-service`:

```bash
# Start your app with the WebDriver port set
TAURI_WEBDRIVER_PORT=4445 cargo tauri dev
```

Then connect with any client, through `127.0.0.1` or `localhost` (see [Security](#security)):

```javascript
// WebdriverIO
const browser = await remote({
  hostname: '127.0.0.1',
  port: 4445,
  capabilities: {},
});
```

```python
# Selenium
driver = webdriver.Remote(
    command_executor="http://127.0.0.1:4445",
    options=webdriver.ChromeOptions()
)
```

## Configuration

`init()` starts the WebDriver server only when `TAURI_WEBDRIVER_PORT` is set to a port. `@wdio/tauri-service` sets it when it launches the app; if you connect to the plugin yourself, set it when you start the app:

```bash
TAURI_WEBDRIVER_PORT=9515 cargo tauri dev
```

If `TAURI_WEBDRIVER_PORT` isn't set, or isn't a valid port, the plugin logs why and does nothing.

### Fixed port

`init_with_port(port)` starts the server on that port whenever the app runs, and ignores `TAURI_WEBDRIVER_PORT`:

```rust
#[cfg(debug_assertions)]
let builder = builder.plugin(tauri_plugin_wdio_webdriver::init_with_port(9515));
```

This opens the port in every debug run, so gate the registration yourself if the app should open it only under test. With `@wdio/tauri-service`, use `init()`: the service picks the port and passes it in `TAURI_WEBDRIVER_PORT`.

## Security

The server binds `127.0.0.1` and refuses, with a `403` and a WebDriver error:

- a request whose `Host` header isn't `127.0.0.1:<port>`, `localhost:<port>` or `[::1]:<port>`, which stops a web page from reaching the server through DNS rebinding;
- a request with an `Origin` header. Browsers send one, and WebDriver clients don't.

So connect through `127.0.0.1` or `localhost`, not through another host name that resolves to it.

Any local process can still connect while the server runs, so start the app with `TAURI_WEBDRIVER_PORT` only for tests.

## W3C WebDriver Endpoints

### Session Management

| Method | Endpoint        | Description    |
| ------ | --------------- | -------------- |
| GET    | `/status`       | Server status  |
| POST   | `/session`      | Create session |
| DELETE | `/session/{id}` | Delete session |

### Timeouts

| Method | Endpoint                 | Description  |
| ------ | ------------------------ | ------------ |
| GET    | `/session/{id}/timeouts` | Get timeouts |
| POST   | `/session/{id}/timeouts` | Set timeouts |

### Navigation

| Method | Endpoint                | Description     |
| ------ | ----------------------- | --------------- |
| GET    | `/session/{id}/url`     | Get current URL |
| POST   | `/session/{id}/url`     | Navigate to URL |
| GET    | `/session/{id}/title`   | Get page title  |
| POST   | `/session/{id}/back`    | Go back         |
| POST   | `/session/{id}/forward` | Go forward      |
| POST   | `/session/{id}/refresh` | Refresh page    |

### Elements

| Method | Endpoint                                       | Description           |
| ------ | ---------------------------------------------- | --------------------- |
| POST   | `/session/{id}/element`                        | Find element          |
| POST   | `/session/{id}/elements`                       | Find elements         |
| GET    | `/session/{id}/element/active`                 | Get active element    |
| POST   | `/session/{id}/element/{eid}/element`          | Find from element     |
| POST   | `/session/{id}/element/{eid}/elements`         | Find all from element |
| POST   | `/session/{id}/element/{eid}/click`            | Click element         |
| POST   | `/session/{id}/element/{eid}/clear`            | Clear element         |
| POST   | `/session/{id}/element/{eid}/value`            | Send keys             |
| GET    | `/session/{id}/element/{eid}/text`             | Get text              |
| GET    | `/session/{id}/element/{eid}/name`             | Get tag name          |
| GET    | `/session/{id}/element/{eid}/attribute/{name}` | Get attribute         |
| GET    | `/session/{id}/element/{eid}/property/{name}`  | Get property          |
| GET    | `/session/{id}/element/{eid}/css/{prop}`       | Get CSS value         |
| GET    | `/session/{id}/element/{eid}/rect`             | Get rect              |
| GET    | `/session/{id}/element/{eid}/selected`         | Is selected           |
| GET    | `/session/{id}/element/{eid}/displayed`        | Is displayed          |
| GET    | `/session/{id}/element/{eid}/enabled`          | Is enabled            |
| GET    | `/session/{id}/element/{eid}/computedrole`     | Get ARIA role         |
| GET    | `/session/{id}/element/{eid}/computedlabel`    | Get ARIA label        |
| GET    | `/session/{id}/element/{eid}/screenshot`       | Element screenshot    |

### Shadow DOM

| Method | Endpoint                              | Description        |
| ------ | ------------------------------------- | ------------------ |
| GET    | `/session/{id}/element/{eid}/shadow`  | Get shadow root    |
| POST   | `/session/{id}/shadow/{sid}/element`  | Find in shadow     |
| POST   | `/session/{id}/shadow/{sid}/elements` | Find all in shadow |

### Windows

| Method | Endpoint                          | Description       |
| ------ | --------------------------------- | ----------------- |
| GET    | `/session/{id}/window`            | Get window handle |
| POST   | `/session/{id}/window`            | Switch to window  |
| DELETE | `/session/{id}/window`            | Close window      |
| POST   | `/session/{id}/window/new`        | New window        |
| GET    | `/session/{id}/window/handles`    | Get all handles   |
| GET    | `/session/{id}/window/rect`       | Get window rect   |
| POST   | `/session/{id}/window/rect`       | Set window rect   |
| POST   | `/session/{id}/window/maximize`   | Maximize          |
| POST   | `/session/{id}/window/minimize`   | Minimize          |
| POST   | `/session/{id}/window/fullscreen` | Fullscreen        |

`Get Window Rect` and `Set Window Rect` use CSS pixels, as required by the
[W3C WebDriver Window Rect commands](https://www.w3.org/TR/webdriver2/#set-window-rect).
The plugin converts Tauri's physical outer-window bounds
using the window's current display scale factor. Position changes are completed
before a requested size is applied, including moves between displays.

### Frames

| Method | Endpoint                     | Description      |
| ------ | ---------------------------- | ---------------- |
| POST   | `/session/{id}/frame`        | Switch to frame  |
| POST   | `/session/{id}/frame/parent` | Switch to parent |

### Scripts

| Method | Endpoint                      | Description          |
| ------ | ----------------------------- | -------------------- |
| POST   | `/session/{id}/execute/sync`  | Execute sync script  |
| POST   | `/session/{id}/execute/async` | Execute async script |

### Cookies

| Method | Endpoint                      | Description        |
| ------ | ----------------------------- | ------------------ |
| GET    | `/session/{id}/cookie`        | Get all cookies    |
| POST   | `/session/{id}/cookie`        | Add cookie         |
| DELETE | `/session/{id}/cookie`        | Delete all cookies |
| GET    | `/session/{id}/cookie/{name}` | Get cookie         |
| DELETE | `/session/{id}/cookie/{name}` | Delete cookie      |

### Alerts

| Method | Endpoint                      | Description     |
| ------ | ----------------------------- | --------------- |
| POST   | `/session/{id}/alert/dismiss` | Dismiss alert   |
| POST   | `/session/{id}/alert/accept`  | Accept alert    |
| GET    | `/session/{id}/alert/text`    | Get alert text  |
| POST   | `/session/{id}/alert/text`    | Send alert text |

### Actions

| Method | Endpoint                | Description     |
| ------ | ----------------------- | --------------- |
| POST   | `/session/{id}/actions` | Perform actions |
| DELETE | `/session/{id}/actions` | Release actions |

### Document

| Method | Endpoint                   | Description     |
| ------ | -------------------------- | --------------- |
| GET    | `/session/{id}/source`     | Get page source |
| GET    | `/session/{id}/screenshot` | Take screenshot |
| POST   | `/session/{id}/print`      | Print to PDF    |

## Locator Strategies

| Strategy            | Example                    |
| ------------------- | -------------------------- |
| `css selector`      | `#id`, `.class`, `div > p` |
| `xpath`             | `//div[@id='test']`        |
| `tag name`          | `button`, `input`          |
| `link text`         | Exact link text match      |
| `partial link text` | Partial link text match    |

## Keyboard Events

Keyboard events carry the `key`, `code`, `keyCode` and `shiftKey` a browser sends on a US keyboard: `a` is `code: 'KeyA'`, `keyCode: 65`, `A` is the same key with `shiftKey: true`, and `!` is `code: 'Digit1'`, `keyCode: 49` with `shiftKey: true`. A character with no key on a US keyboard gets `code: ''` and `keyCode: 0`. A newline is the Enter key, a tab the Tab key and a backspace character the Backspace key, and a carriage return is skipped, so a `\r\n` line ending presses Enter once. In key actions, chromedriver sends a newline, a tab and a backspace character with the same `key` but an empty `code`.

Key events go to the focused element, even one inside an open shadow root. Unless a `keydown` handler cancels it, a key types its character into a text field or contenteditable, Backspace and Delete delete in a text field, Control+A or Meta+A selects all, and the arrow keys check the next or previous radio button in a group. If the handler moves focus, typing, deleting and select-all act on the newly focused element, and the arrow keys still step from the radio that got the `keydown`, as in Chrome. With Control, Alt or Meta held, a key types nothing. A read-only or disabled field keeps its value. Edits in a text field fire `input` but no `beforeinput`, and the field fires `change` when focus leaves it, if its value changed. [#927](https://github.com/webdriverio/desktop-mobile/issues/927) lists where typing still differs from Chrome, such as not deleting in a contenteditable.

Key actions (`browser.keys()`) send keyboard events for every key but a carriage return. Element Send Keys (`setValue()`, `addValue()`) types plain text without them, so `keydown` handlers don't see it. It does send them for special keys, newlines, tabs and backspace characters, and for text typed while Control, Alt or Meta is held, so `addValue('x' + Key.Enter)` types `x`, then presses Enter. Element Send Keys types only into a text field or contenteditable, and refuses a file input. A text field it types into owes a `change` until focus leaves the field or Enter commits it, and fires it then if its value changed.

On Windows, Escape, the arrow keys, Home, End, Page Up and Page Down are real key presses (`isTrusted: true`) with their usual effect: Escape closes a modal `<dialog>`, and the others move the caret, scroll the page or step a control's value. Inside an iframe, and on macOS and Linux, these keys only send their events, except that the arrow keys still move between radio buttons and WebKit closes a modal `<dialog>` on Escape.

While Shift is held, a key sends and types the character Shift gives it on a US keyboard, as in Chrome: `browser.keys([Key.Shift, 'a', '1', ';'])` sends `key: 'A'`, `'!'` and `':'` and types `A!:`, and `addValue(Key.Shift + 'a1;')` types `A!:` too. The `code` and `keyCode` stay those of the key, and the numpad keys don't change.

Unless a `keydown` handler cancels it, Enter acts as in Chrome, on the element focused after the `keydown`:

- In a textarea or contenteditable, it breaks the line.
- In an input, it fires any `change` the field owes, then submits the input's form:
  - From a text, search, URL, telephone, email, password or number input, it clicks the form's first submit button, unless that button is disabled. A form without a submit button is submitted if it has no other input of those types.
  - From any other input, such as a checkbox or a date input, it clicks the form's first enabled submit button.
- On a button (a `<button>`, or a submit, image, reset or button input), it clicks the button.

Element Send Keys sets a date, time or range input's value without pressing any keys, so in those inputs only key actions press Enter.

Space on a focused button clicks it on the `keyup`, as in Chrome. It doesn't click if a handler cancels the `keydown` or the `keyup`, or if focus moves between them.

Each click is a single `click` event, without pointer or mouse events. A `submit` that no handler cancels navigates the page.

Unlike in Chrome, Enter and Space send only their key events in these cases:

- Enter on a link, a `<summary>`, a colour or file input or a `<select>`.
- Space on a checkbox, a radio button, a `<summary>`, a colour or file input or a `<select>`.
- Either key with Control, Alt or Meta held.

The driver also sends no `keypress` events, so a `keypress` handler can't cancel a key's default action.

Unless a `keydown` handler cancels it, Tab moves focus to the next element and Shift+Tab to the previous one, as in Chrome:

- Elements with a positive `tabindex` come first, in ascending order, then those with `tabindex="0"` and those focusable by default, such as links, buttons and form fields, in tree order.
- Tab skips disabled, `inert` and hidden elements, and everything outside an open modal `<dialog>`.
- Tab goes through open shadow roots and slots.
- A radio group is one stop: its checked radio, or if Tab can't stop on that, the first radio Tab reaches.
- Tab starts from the element focused after the `keydown`. From an element Tab skips, such as one with `tabindex="-1"`, it goes to the nearest stop in tree order, or leaves the page if there's none.
- Past the last element or before the first, focus leaves the page, as Chrome hands it to the browser's own controls. The next Tab comes back in at the start, and Shift+Tab at the end.

Tab selects the text of a single-line text input it moves to, so key actions, and the rest of the same Element Send Keys, replace it. In an email or number input, or with a later `addValue()`, the text goes at the end instead ([#927](https://github.com/webdriverio/desktop-mobile/issues/927)). The field Tab leaves fires `change` if its value changed. So `setValue('user\tpass')` fills two fields and fires `change` on the first, and the second fires its `change` when focus leaves it.

Unlike in Chrome, Tab:

- Skips the contents of a closed shadow root, which the driver can't reach, and stops on its host only if the host takes focus itself.
- Stops once on an iframe, `<object>` or `<embed>`, or on an audio or video element's controls, and doesn't move inside them.
- Doesn't stop on a scrolling box with nothing focusable inside it, or on an image map's areas.
- Starts from the focused element, never from where a click on text landed.
- Sends only its key events with Control, Alt or Meta held. Chrome on macOS moves focus with Alt held.
- Stops once on a date or time input. Chrome stops on each of its fields.
- Differs in the cases [#929](https://github.com/webdriverio/desktop-mobile/issues/929) tracks, such as from inside a host with `tabindex="-1"`, or with two modal dialogs open.

One difference from the W3C key tables: `\uE007` (WebdriverIO's `Key.Enter`) sends `code: 'Enter'`, and `\uE006` (Return) sends `code: 'NumpadEnter'`. The W3C tables assign them the other way round, but clients send `\uE007` for the Enter key, so a handler that checks `code === 'Enter'` matches it.

## See Also

- [Plugin Setup Guide](../tauri-service/docs/plugin-setup.md) — Full setup instructions including this plugin
- [Choosing a Driver Provider](../tauri-service/docs/configuration.md#choosing-a-driver-provider) — When to use the embedded provider
- [Upstream repository](https://github.com/Choochmeque/tauri-plugin-webdriver) — Original project

## License

MIT
