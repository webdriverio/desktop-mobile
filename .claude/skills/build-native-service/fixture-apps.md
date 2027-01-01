# Fixture Apps

A service has two: `fixtures/e2e-apps/<framework>/` for the E2E suite, and `fixtures/package-tests/<framework>-app/` to check that the published package installs and loads.

## What the E2E app needs

- A counter with increment, decrement and reset buttons, and a status line. Use the IDs `app-title`, `counter`, `increment-button`, `decrement-button`, `reset-button` and `status`, so that specs carry over from other services. On mobile, use them as accessibility IDs or keys.
- Something for each test in the plan to act on and show: a function to mock whose result appears in the UI, a URL scheme with a handler that shows the URL it got, a second window or webview, a message on each log channel, and an event the app reacts to.
- Only what a user's app would have. If the service relies on something that the app adds, the service's docs have to ask for it. Otherwise the tests pass here and fail for users.

The package-test app needs only the title and the status line.

Set `"private": true` in both, and `publish = false` in any crate inside them. The package-test app is installed on its own, so give its dependencies explicit versions, not `catalog:`.

Commit only the source of a mobile app. CI generates its `android/` and `ios/` projects with the framework's own tool, at a fixed version, and copies the source over.

## How they look

All the fixtures look the same, so copy the styles from one instead of designing your own:

- **HTML:** `fixtures/e2e-apps/tauri/index.html`
- **Rust (rsx):** `SHARED_STYLES` in `fixtures/e2e-apps/dioxus/src/main.rs`
- **Mobile:** `fixtures/e2e-apps/react-native/App.tsx`

It's a purple gradient (`#667eea` to `#764ba2`), white text, a translucent panel, and a large counter in `#61dafb`. Add the framework's own content on top.
