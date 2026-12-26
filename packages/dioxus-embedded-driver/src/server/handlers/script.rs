use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, State};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::oneshot;
use uuid::Uuid;

use crate::server::response::{WebDriverErrorResponse, WebDriverResponse, WebDriverResult};
use crate::server::AppState;
use crate::webdriver::element::{ElementStore, ELEMENT_KEY, ELEMENT_VAR_PREFIX, SHADOW_KEY};

const SCRIPT_RESULT_REFS_JS: &str = include_str!("script-result-refs.js");
const SCRIPT_ARGS_JS: &str = include_str!("script-args.js");

#[derive(Debug, Deserialize)]
pub struct ExecuteScriptRequest {
  pub script: String,
  #[serde(default)]
  pub args: Vec<Value>,
}

/// Dispatch a script to the webview via the bridge's embedded channel and
/// await the result. Returns a WebDriver error on script failure or timeout.
async fn run_script(
  script: &str,
  args: &[Value],
  timeout_ms: u64,
) -> Result<Value, WebDriverErrorResponse> {
  let (tx, rx) = oneshot::channel();
  let id = Uuid::new_v4().to_string();

  // Push the request; the JS polling loop will pick it up within ~10 ms.
  wdio_dioxus_bridge::embedded::push(id, script.to_string(), args.to_vec(), tx);

  match tokio::time::timeout(Duration::from_millis(timeout_ms), rx).await {
    Ok(Ok(Ok(value))) => Ok(value),
    Ok(Ok(Err(error))) => Err(WebDriverErrorResponse::javascript_error(&error, None)),
    Ok(Err(_)) => {
      // Sender dropped (shouldn't happen in normal operation).
      Err(WebDriverErrorResponse::unknown_error("embedded eval channel closed unexpectedly"))
    }
    Err(_) => Err(WebDriverErrorResponse::script_timeout()),
  }
}

fn script_result_refs_js(ref_prefix: &str) -> String {
  format!(
    "{SCRIPT_RESULT_REFS_JS}\nvar __wdio_refs = __wdioScriptResultRefs('{ref_prefix}', '{ELEMENT_VAR_PREFIX}');"
  )
}

async fn run_script_with_refs(
  state: &AppState,
  session_id: &str,
  script: &str,
  args: &[Value],
  timeout_ms: u64,
  ref_prefix: &str,
) -> WebDriverResult {
  let result =
    run_script(script, args, timeout_ms).await.map_err(|error| match error.message.as_str() {
      "__wdio_stale__" => WebDriverErrorResponse::stale_element_reference(),
      "__wdio_detached__" => WebDriverErrorResponse::detached_shadow_root(),
      _ => error,
    })?;
  let mut sessions = state.sessions.write().await;
  sessions.get_mut(session_id)?.elements.register_script_refs(&result, ref_prefix);
  Ok(WebDriverResponse::success(result))
}

/// The variable name of every element and shadow root the args refer to, at any depth, by reference ID.
/// An ID the session doesn't know is left out, so the page reports it as stale.
fn referenced_vars(
  args: &[Value],
  elements: &ElementStore,
) -> Result<HashMap<String, String>, WebDriverErrorResponse> {
  let mut vars = HashMap::new();
  let mut pending: Vec<&Value> = args.iter().collect();
  while let Some(arg) = pending.pop() {
    match arg {
      Value::Array(items) => pending.extend(items),
      Value::Object(entries) => {
        match entries.get(ELEMENT_KEY).or_else(|| entries.get(SHADOW_KEY)) {
          Some(id) => {
            let id = id.as_str().ok_or_else(|| {
              WebDriverErrorResponse::invalid_argument("An element reference's ID must be a string")
            })?;
            if let Some(var) = elements.get(id) {
              vars.insert(id.to_string(), var.to_string());
            }
          }
          None => pending.extend(entries.values()),
        }
      }
      _ => {}
    }
  }
  Ok(vars)
}

/// Defines `__wdio_refs` for the result and `__wdio_args`, the args with each reference replaced by its node.
/// The page's loop passes the args in as `__arg0`, `__arg1`, and so on.
fn script_prelude(
  args: &[Value],
  elements: &ElementStore,
  ref_prefix: &str,
) -> Result<String, WebDriverErrorResponse> {
  let vars = json!(referenced_vars(args, elements)?);
  let names = (0..args.len()).map(|i| format!("__arg{i}")).collect::<Vec<_>>().join(", ");
  Ok(format!(
    "{}\n{SCRIPT_ARGS_JS}\nvar __wdio_args = __wdioScriptArgs([{names}], {vars});",
    script_result_refs_js(ref_prefix)
  ))
}

/// POST `/session/{session_id}/execute/sync`
///
/// Wraps the script body in a function and passes `args` as positional
/// parameters, matching the W3C WebDriver script execution semantics.
pub async fn execute_sync(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
  Json(request): Json<ExecuteScriptRequest>,
) -> WebDriverResult {
  let ref_prefix = Uuid::new_v4().to_string();
  let (timeout_ms, prelude) = {
    let sessions = state.sessions.read().await;
    let session = sessions.get(&session_id)?;
    let prelude = script_prelude(&request.args, &session.elements, &ref_prefix)?;
    (session.timeouts.script_ms, prelude)
  };
  let wrapped = format!(
    "{prelude}
    return __wdio_refs.withRefs(await (function() {{ {} }}).apply(null, __wdio_args));",
    request.script
  );

  run_script_with_refs(&state, &session_id, &wrapped, &request.args, timeout_ms, &ref_prefix).await
}

/// POST `/session/{session_id}/execute/async`
///
/// Async scripts receive an extra `done` callback as the last argument.
/// The script must call it (optionally with a result value) to resolve.
pub async fn execute_async(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
  Json(request): Json<ExecuteScriptRequest>,
) -> WebDriverResult {
  let ref_prefix = Uuid::new_v4().to_string();
  let (timeout_ms, prelude) = {
    let sessions = state.sessions.read().await;
    let session = sessions.get(&session_id)?;
    let prelude = script_prelude(&request.args, &session.elements, &ref_prefix)?;
    (session.timeouts.script_ms, prelude)
  };
  let wrapped = format!(
    "{prelude}
    return new Promise(function(resolve, reject) {{
      var __done = function(result) {{ resolve(__wdio_refs.withRefs(result)); }};
      try {{ (function() {{ {} }}).apply(null, __wdio_args.concat([__done])); }}
      catch (e) {{ reject(e); }}
    }});",
    request.script
  );

  run_script_with_refs(&state, &session_id, &wrapped, &request.args, timeout_ms, &ref_prefix).await
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn script_result_refs_keep_nodes_where_the_element_store_looks() {
    let js = script_result_refs_js("5f0c");

    assert!(js.starts_with(SCRIPT_RESULT_REFS_JS));
    assert!(js.ends_with("var __wdio_refs = __wdioScriptResultRefs('5f0c', '__wdio_elem_');"));
  }

  #[test]
  fn collects_the_variables_args_refer_to_at_any_depth() {
    let mut elements = ElementStore::new();
    let el = elements.insert("__wdio_elem_0".into());
    let root = elements.insert("__wdio_elem_1".into());
    let args = [
      json!({ ELEMENT_KEY: el }),
      json!([{ "nested": [{ SHADOW_KEY: root }, { ELEMENT_KEY: "unknown" }] }]),
      json!("plain"),
    ];

    let vars = referenced_vars(&args, &elements).unwrap();

    let expected = [(el, "__wdio_elem_0".to_string()), (root, "__wdio_elem_1".to_string())];
    assert_eq!(vars, HashMap::from(expected));
  }

  #[test]
  fn rejects_a_reference_whose_id_is_not_a_string() {
    let error = referenced_vars(&[json!([{ ELEMENT_KEY: 7 }])], &ElementStore::new()).unwrap_err();

    assert_eq!(error.error, "invalid argument");
  }
}
