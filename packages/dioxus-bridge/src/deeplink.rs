//! Handling deeplinks in a Dioxus desktop app.
//!
//! `browser.dioxus.triggerDeeplink(url)` opens the URL through the OS, which
//! passes it to the app registered for the scheme. How it arrives depends on
//! the platform:
//!
//! - **macOS:** the running app gets tao's `Event::Opened`. The scheme has to
//!   be in the `Info.plist` of the app's bundle. From `dx` 0.7.4, `dx build`
//!   adds it from `[deep_links]` in `Dioxus.toml`, but `dx bundle` doesn't.
//! - **Windows and Linux:** the OS runs the command registered for the scheme,
//!   which starts another copy of the app with the URL as an argument. Read it
//!   from [`std::env::args`], and pass it to the running copy if there is one.
//!
//! # Example
//!
//! Receiving the URL on macOS, in a hook to call from the root component:
//!
//! ```no_run
//! use dioxus_desktop::{tao::event::Event, use_wry_event_handler};
//!
//! fn use_deeplinks() {
//!     use_wry_event_handler(|event, _| {
//!         if let Event::Opened { urls } = event {
//!             for url in urls {
//!                 println!("deeplink received: {url}");
//!             }
//!         }
//!     });
//! }
//! ```
//!
//! A URL that launches the app arrives before any component is mounted, so only
//! [`Config::with_custom_event_handler`] receives it. That callback runs outside
//! the Dioxus runtime, where `document::eval()` panics.

use std::borrow::Cow;
use std::sync::Arc;

use dioxus_desktop::wry::http::{HeaderValue, Response, StatusCode};
use dioxus_desktop::Config;

/// Calls `on_url` when a page in the app's webview requests a `<scheme>://...`
/// URL, and answers with an empty 200 response. It doesn't receive deeplinks
/// that the OS opens; see the [module docs](self) for how to handle those.
#[deprecated(
  note = "it only sees requests made inside the webview, never deeplinks opened by the OS; see the `deeplink` module docs"
)]
pub fn register_handler<F>(config: Config, scheme: impl Into<String>, on_url: F) -> Config
where
  F: Fn(&str) + Send + Sync + 'static,
{
  let cb = Arc::new(on_url);
  config.with_custom_protocol(scheme.into(), move |_webview_id, request| {
    let url = request.uri().to_string();
    cb(&url);
    let mut response = Response::new(Cow::Borrowed(b"" as &[u8]));
    *response.status_mut() = StatusCode::OK;
    response.headers_mut().insert("content-type", HeaderValue::from_static("text/plain"));
    response
  })
}
