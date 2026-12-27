//! Internal crate used by [`wdio-dioxus`] and [`wdio-dioxus-embedded-driver`]
//! to connect a Dioxus desktop app to [`@wdio/dioxus-service`]. It provides
//! the `wdio://` IPC channel ([`invoke`]), log forwarding ([`log_bridge`]),
//! the window registry behind `listWindows` / `switchWindow`
//! ([`window_state`]), automation detection ([`automation`]) and a deeplink
//! helper ([`deeplink`]).
//!
//! [`install`] registers each window from a [`Config::with_on_window`]
//! callback and injects the guest-js bundle via [`Config::with_custom_head`].
//! Dioxus keeps only one of each, so a later call replaces the bridge's;
//! an app that needs its own callback or custom head must call
//! `wdio_dioxus::on_window` from it or start it with
//! `wdio_dioxus::custom_head` (see [`custom_head`] and
//! [`custom_head_with_embedded_port`]).
//!
//! [`@wdio/dioxus-service`]: https://www.npmjs.com/package/@wdio/dioxus-service
//! [`wdio-dioxus`]: https://docs.rs/wdio-dioxus
//! [`wdio-dioxus-embedded-driver`]: https://docs.rs/wdio-dioxus-embedded-driver

pub mod automation;
pub mod deeplink;
pub mod embedded;
mod focus;
pub mod invoke;
pub mod log_bridge;
pub mod window_state;

use std::sync::Arc;

use dioxus_core::VirtualDom;
use dioxus_desktop::{tao::window::Window, Config};
use serde_json::{json, Value};

pub use invoke::CommandRegistry;
pub use log_bridge::FRONTEND_MARKER;

/// Mirrors `wdio_dioxus_embedded_driver::PORT_ENV_VAR`, which this crate can't
/// import: the embedded driver depends on the bridge.
const EMBEDDED_PORT_ENV_VAR: &str = "WDIO_EMBEDDED_PORT";

/// The guest-js bundle, embedded by `build.rs` from `dist-js/index.js`. It's
/// committed so crates.io and git builds have it; rebuild it with
/// `pnpm --filter @wdio/dioxus-bridge build` after editing `guest-js/`.
const GUEST_JS_BUNDLE: &str = include_str!(concat!(env!("OUT_DIR"), "/guest_js_bundle.js"));

/// Returns the `<head>` `<script>` snippet that [`install`] injects into the
/// webview so apps that call [`Config::with_custom_head`] after [`install`]
/// can put it before their own head HTML.
#[must_use]
pub fn custom_head() -> String {
  head(bridge_url(), None)
}

/// Like [`custom_head`], but includes `window.__WDIO_EMBEDDED_PORT` for the
/// embedded WebDriver polling loop used by [`install_with_embedded_port`].
#[must_use]
pub fn custom_head_with_embedded_port(port: u16) -> String {
  custom_head_with_embedded_port_and_page_js(port, "")
}

/// Like [`custom_head_with_embedded_port`], and also runs `page_js` in its own
/// `<script>` element before the guest-js module script, so `page_js` mustn't
/// contain `</script>`.
#[must_use]
pub fn custom_head_with_embedded_port_and_page_js(port: u16, page_js: &str) -> String {
  head(bridge_url(), Some((port, page_js)))
}

fn bridge_url() -> &'static str {
  // On Windows, Wry serves custom protocols as `http://{scheme}.*`, and
  // WebView2 rejects a `fetch('wdio://invoke')`, so guest-js reads the URL
  // from `window.__WDIO_BRIDGE_URL__`.
  if cfg!(target_os = "windows") {
    "http://wdio.invoke/"
  } else {
    "wdio://invoke"
  }
}

/// Installs the bridge into a Dioxus [`Config`]: registers the `wdio://`
/// protocol, the built-in commands and the window hook, and injects the
/// guest-js bundle into the page `<head>` so `window.__WDIO_DIOXUS__.invoke`
/// exists before app code runs.
pub fn install(config: Config) -> Config {
  install_with_registry(config, CommandRegistry::new())
}

/// Variant of [`install`] that accepts a pre-populated [`CommandRegistry`].
/// Use this when the app needs custom commands beyond the built-ins.
pub fn install_with_registry(config: Config, registry: CommandRegistry) -> Config {
  install_with_registry_and_config(config, registry, None)
}

/// Variant of [`install`] that also registers the embedded driver's polling commands and starts its
/// loop. The driver itself uses [`install_with_embedded_port_registry_and_page_js`].
pub fn install_with_embedded_port(config: Config, port: u16) -> Config {
  install_with_embedded_port_and_registry(config, CommandRegistry::new(), port)
}

/// Like [`install_with_embedded_port`] but accepts a pre-populated
/// [`CommandRegistry`] so the app can add custom bridge commands alongside
/// the embedded-driver infrastructure.
pub fn install_with_embedded_port_and_registry(
  config: Config,
  registry: CommandRegistry,
  port: u16,
) -> Config {
  install_with_embedded_port_registry_and_page_js(config, registry, port, "")
}

/// Like [`install_with_embedded_port_and_registry`], and also runs `page_js` in each page, in its
/// own `<script>` in the `<head>`, so `page_js` mustn't contain `</script`.
pub fn install_with_embedded_port_registry_and_page_js(
  config: Config,
  registry: CommandRegistry,
  port: u16,
  page_js: &str,
) -> Config {
  embedded::init();
  install_with_registry_and_config(config, registry, Some((port, page_js)))
}

fn install_with_registry_and_config(
  config: Config,
  registry: CommandRegistry,
  embedded: Option<(u16, &str)>,
) -> Config {
  automation::report();
  if embedded.is_none() && std::env::var_os(EMBEDDED_PORT_ENV_VAR).is_some() {
    tracing::warn!(
      target: "wdio_dioxus_bridge",
      "{EMBEDDED_PORT_ENV_VAR} is set, so @wdio/dioxus-service is waiting for an embedded WebDriver \
       server, but none was started. Add wdio-dioxus with its default features and call \
       wdio_dioxus::install(config)."
    );
  }
  log_bridge::register(&registry);
  register_window_commands(&registry);
  if embedded.is_some() {
    register_embedded_commands(&registry);
  }

  let registry_for_handler = registry;

  config
    .with_custom_protocol("wdio".to_string(), move |_webview_id, request| {
      invoke::handle_invoke_request(&registry_for_handler, &request)
    })
    .with_custom_head(head(bridge_url(), embedded))
    .with_on_window(|window, dom| on_window(&window, dom))
}

/// The page `<head>` scripts. With the embedded driver, the port signal comes before the module
/// script so the polling loop starts up automatically.
fn head(bridge_url: &str, embedded: Option<(u16, &str)>) -> String {
  match embedded {
    Some((port, page_js)) => {
      let page_script =
        if page_js.is_empty() { String::new() } else { format!("<script>{page_js}</script>") };
      format!(
        "<script>window.__WDIO_BRIDGE_URL__={bridge_url:?};window.__WDIO_EMBEDDED_PORT={port};</script>{page_script}<script type=\"module\">{GUEST_JS_BUNDLE}</script>"
      )
    }
    None => format!(
      "<script>window.__WDIO_BRIDGE_URL__={bridge_url:?};</script><script type=\"module\">{GUEST_JS_BUNDLE}</script>"
    ),
  }
}

/// Registers a window with WDIO and, for the embedded driver, turns on focus emulation. Call it from
/// your own `with_on_window` callback, which replaces the bridge's.
pub fn on_window(window: &Arc<Window>, dom: &mut VirtualDom) {
  let label = window_state::register_window(window);
  tracing::debug!(label = %label, "wdio-dioxus-bridge: registered window");
  if embedded::is_active() {
    focus::emulate_page_focus(dom);
  }
}

fn register_window_commands(registry: &CommandRegistry) {
  registry.register("__list_windows", |_args| Ok(json!(window_state::list_labels())));
  registry.register("__active_window", |_args| Ok(json!(window_state::get_active_label())));
  registry.register("__window_states", |_args| Ok(json!(window_state::get_window_states())));
}

fn register_embedded_commands(registry: &CommandRegistry) {
  registry.register("__embedded_poll", |_args| {
    embedded::run_main_thread_tasks();
    match embedded::poll_next() {
      Some((id, script, args)) => Ok(json!({ "id": id, "script": script, "args": args })),
      None => Ok(Value::Null),
    }
  });

  // Hands a polled request's result back to the waiting WebDriver handler.
  registry.register("__embedded_result", |args| {
    let id = args["id"].as_str().ok_or("missing id")?.to_string();
    let result = match args["error"].as_str() {
      Some(err) => Err(err.to_string()),
      None => Ok(args["result"].clone()),
    };
    embedded::resolve(&id, result);
    Ok(Value::Null)
  });
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn embedded_head_runs_the_page_script_in_its_own_element_before_the_guest_js() {
    let head = head("wdio://invoke", Some((4444, "window.page = 1;")));
    let port = head.find("window.__WDIO_EMBEDDED_PORT=4444;</script>").unwrap();
    let page = head.find("<script>window.page = 1;</script>").unwrap();
    let guest = head.find("<script type=\"module\">").unwrap();
    assert!(port < page && page < guest, "{head}");
    let without = super::head("wdio://invoke", Some((4444, "")));
    assert!(!without.contains("<script></script>"), "{without}");
  }

  #[test]
  fn custom_head_contains_bridge_url_and_guest_bundle() {
    let head = custom_head();
    assert!(head.contains("window.__WDIO_BRIDGE_URL__="));
    assert!(!head.contains("window.__WDIO_EMBEDDED_PORT="));
    assert!(head.contains("<script type=\"module\">"));
  }

  #[test]
  fn custom_head_with_embedded_port_includes_port_signal() {
    let head = custom_head_with_embedded_port(4567);
    assert!(head.contains("window.__WDIO_BRIDGE_URL__="));
    assert!(head.contains("window.__WDIO_EMBEDDED_PORT=4567;"));
    assert!(head.contains("<script type=\"module\">"));
  }

  #[test]
  fn custom_head_with_embedded_port_and_page_js_embeds_page_script() {
    let head = custom_head_with_embedded_port_and_page_js(4567, "window.page = 1;");
    assert!(head.contains("window.__WDIO_EMBEDDED_PORT=4567;"));
    assert!(head.contains("<script>window.page = 1;</script>"));
    assert!(head.contains("<script type=\"module\">"));
  }
}
