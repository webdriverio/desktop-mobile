use std::future::Future;
use std::sync::Arc;

use axum::extract::{Path, State};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::Runtime;
use tokio::sync::RwLock;
use uuid::Uuid;

use crate::server::response::{WebDriverErrorResponse, WebDriverResponse, WebDriverResult};
use crate::server::AppState;
use crate::webdriver::element::{numbered_js_ref_prefix, ElementRef, ELEMENT_KEY};
use crate::webdriver::locator::LocatorStrategy;
use crate::webdriver::SessionManager;

/// Allocates a candidate element or shadow root reference, runs `lookup` with its JS variable
/// name, and registers the reference in the session's store only after `lookup` reports a match.
pub(crate) async fn find_and_store_element<F, Fut, E>(
  sessions: &RwLock<SessionManager>,
  session_id: &str,
  key: &str,
  not_found: fn() -> WebDriverErrorResponse,
  lookup: F,
) -> Result<Value, WebDriverErrorResponse>
where
  F: FnOnce(String) -> Fut,
  Fut: Future<Output = Result<bool, E>>,
  E: Into<WebDriverErrorResponse>,
{
  let element_ref = ElementRef::new();
  let found = lookup(element_ref.js_ref.clone()).await.map_err(Into::into)?;
  if !found {
    return Err(not_found());
  }

  let mut sessions = sessions.write().await;
  let session = sessions.get_mut(session_id)?;
  let element_id = session.elements.insert_ref(element_ref).id;
  Ok(json!({ key: element_id }))
}

/// Returns a new element-ID prefix for one Find Elements request, and the prefix its script
/// stores the matches under.
pub(crate) fn new_found_elements_prefix() -> (String, String) {
  let ref_prefix = Uuid::new_v4().to_string();
  let js_ref_prefix = numbered_js_ref_prefix(&ref_prefix);
  (ref_prefix, js_ref_prefix)
}

/// Registers the `count` matches a Find Elements script stored for `ref_prefix` and returns their
/// references.
pub(crate) async fn store_found_elements(
  sessions: &RwLock<SessionManager>,
  session_id: &str,
  ref_prefix: &str,
  count: usize,
) -> Result<Vec<Value>, WebDriverErrorResponse> {
  let mut sessions = sessions.write().await;
  let session = sessions.get_mut(session_id)?;
  Ok(
    session
      .elements
      .store_numbered(ref_prefix, count)
      .into_iter()
      .map(|element| json!({ ELEMENT_KEY: element.id }))
      .collect(),
  )
}

#[derive(Debug, Deserialize)]
pub struct FindElementRequest {
  pub using: String,
  pub value: String,
}

#[derive(Debug, Deserialize)]
pub struct SendKeysRequest {
  pub text: String,
}

/// POST `/session/{session_id}/element` - Find element
pub async fn find<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path(session_id): Path<String>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let strategy = LocatorStrategy::from_string(&request.using).ok_or_else(|| {
    WebDriverErrorResponse::invalid_argument(&format!(
      "Unknown locator strategy: {}",
      request.using
    ))
  })?;

  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let strategy_js = strategy.to_selector_js(&request.value);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let element = find_and_store_element(
    &state.sessions,
    &session_id,
    ELEMENT_KEY,
    WebDriverErrorResponse::no_such_element,
    |js_var| async move { executor.find_element(&strategy_js, &js_var).await },
  )
  .await?;
  Ok(WebDriverResponse::success(element))
}

/// POST `/session/{session_id}/elements` - Find multiple elements
pub async fn find_all<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path(session_id): Path<String>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let strategy = LocatorStrategy::from_string(&request.using).ok_or_else(|| {
    WebDriverErrorResponse::invalid_argument(&format!(
      "Unknown locator strategy: {}",
      request.using
    ))
  })?;

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let strategy_js = strategy.to_selector_js_multiple(&request.value);

  let (ref_prefix, js_ref_prefix) = new_found_elements_prefix();
  let count = executor.find_elements(&strategy_js, &js_ref_prefix).await?;
  let elements = store_found_elements(&state.sessions, &session_id, &ref_prefix, count).await?;

  Ok(WebDriverResponse::success(elements))
}

/// POST `/session/{session_id}/element/{element_id}/click` - Click element
pub async fn click<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  executor.click_element(&js_var).await?;

  Ok(WebDriverResponse::null())
}

/// POST `/session/{session_id}/element/{element_id}/clear` - Clear element
pub async fn clear<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  executor.clear_element(&js_var).await?;

  Ok(WebDriverResponse::null())
}

/// POST `/session/{session_id}/element/{element_id}/value` - Send keys to element
pub async fn send_keys<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
  Json(request): Json<SendKeysRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  executor.send_keys_to_element(&js_var, &request.text).await?;

  Ok(WebDriverResponse::null())
}

/// GET `/session/{session_id}/element/{element_id}/text` - Get element text
pub async fn get_text<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let text = executor.get_element_text(&js_var).await?;
  Ok(WebDriverResponse::success(text))
}

/// GET `/session/{session_id}/element/{element_id}/name` - Get element tag name
pub async fn get_tag_name<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let tag_name = executor.get_element_tag_name(&js_var).await?;
  Ok(WebDriverResponse::success(tag_name))
}

/// GET `/session/{session_id}/element/{element_id}/attribute/{name}` - Get element attribute
pub async fn get_attribute<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id, name)): Path<(String, String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let attr = executor.get_element_attribute(&js_var, &name).await?;
  Ok(WebDriverResponse::success(attr))
}

/// GET `/session/{session_id}/element/{element_id}/property/{name}` - Get element property
pub async fn get_property<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id, name)): Path<(String, String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let prop = executor.get_element_property(&js_var, &name).await?;
  Ok(WebDriverResponse::success(prop))
}

/// GET `/session/{session_id}/element/{element_id}/displayed` - Is element displayed
pub async fn is_displayed<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let displayed = executor.is_element_displayed(&js_var).await?;
  Ok(WebDriverResponse::success(displayed))
}

/// GET `/session/{session_id}/element/{element_id}/enabled` - Is element enabled
pub async fn is_enabled<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let enabled = executor.is_element_enabled(&js_var).await?;
  Ok(WebDriverResponse::success(enabled))
}

/// GET `/session/{session_id}/element/active` - Get active element
pub async fn get_active<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let element = find_and_store_element(
    &state.sessions,
    &session_id,
    ELEMENT_KEY,
    WebDriverErrorResponse::no_such_element,
    |js_var| async move { executor.get_active_element(&js_var).await },
  )
  .await?;
  Ok(WebDriverResponse::success(element))
}

/// POST `/session/{session_id}/element/{element_id}/element` - Find element from element
pub async fn find_from_element<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, parent_element_id)): Path<(String, String)>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let parent_element =
    session.elements.get(&parent_element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;
  let parent_js_var = parent_element.js_ref.clone();

  let strategy = LocatorStrategy::from_string(&request.using).ok_or_else(|| {
    WebDriverErrorResponse::invalid_argument(&format!(
      "Unknown locator strategy: {}",
      request.using
    ))
  })?;

  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  // Use the locator method that generates expressions expecting `parent` to be defined
  let strategy_js = strategy.to_selector_js_single_from_element(&request.value);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let element = find_and_store_element(
    &state.sessions,
    &session_id,
    ELEMENT_KEY,
    WebDriverErrorResponse::no_such_element,
    |js_var| async move {
      executor.find_element_from_element(&parent_js_var, &strategy_js, &js_var).await
    },
  )
  .await?;
  Ok(WebDriverResponse::success(element))
}

/// POST `/session/{session_id}/element/{element_id}/elements` - Find elements from element
pub async fn find_all_from_element<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, parent_element_id)): Path<(String, String)>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let parent_element =
    session.elements.get(&parent_element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;
  let parent_js_var = parent_element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let strategy = LocatorStrategy::from_string(&request.using).ok_or_else(|| {
    WebDriverErrorResponse::invalid_argument(&format!(
      "Unknown locator strategy: {}",
      request.using
    ))
  })?;

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let strategy_js = strategy.to_selector_js_from_element(&request.value);

  let (ref_prefix, js_ref_prefix) = new_found_elements_prefix();
  let count =
    executor.find_elements_from_element(&parent_js_var, &strategy_js, &js_ref_prefix).await?;
  let elements = store_found_elements(&state.sessions, &session_id, &ref_prefix, count).await?;

  Ok(WebDriverResponse::success(elements))
}

/// GET `/session/{session_id}/element/{element_id}/selected` - Is element selected
pub async fn is_selected<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let selected = executor.is_element_selected(&js_var).await?;
  Ok(WebDriverResponse::success(selected))
}

/// GET `/session/{session_id}/element/{element_id}/css/{property_name}` - Get CSS value
pub async fn get_css_value<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id, property_name)): Path<(String, String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let value = executor.get_element_css_value(&js_var, &property_name).await?;
  Ok(WebDriverResponse::success(value))
}

/// GET `/session/{session_id}/element/{element_id}/rect` - Get element rect
pub async fn get_rect<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let rect = executor.get_element_rect(&js_var).await?;
  Ok(WebDriverResponse::success(json!({
      "x": rect.x,
      "y": rect.y,
      "width": rect.width,
      "height": rect.height
  })))
}

/// GET `/session/{session_id}/element/{element_id}/computedrole` - Get computed ARIA role
pub async fn get_computed_role<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let role = executor.get_element_computed_role(&js_var).await?;
  Ok(WebDriverResponse::success(role))
}

/// GET `/session/{session_id}/element/{element_id}/computedlabel` - Get computed accessible name
pub async fn get_computed_label<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let label = executor.get_element_computed_label(&js_var).await?;
  Ok(WebDriverResponse::success(label))
}

/// GET `/session/{session_id}/element/{element_id}/screenshot` - Take element screenshot
pub async fn take_screenshot<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;

  let js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let screenshot = executor.take_element_screenshot(&js_var).await?;
  Ok(WebDriverResponse::success(screenshot))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn each_find_elements_request_keeps_its_matches_under_its_own_names() {
    let (first_ref_prefix, first_js_ref_prefix) = new_found_elements_prefix();
    let (second_ref_prefix, second_js_ref_prefix) = new_found_elements_prefix();

    assert_ne!(first_ref_prefix, second_ref_prefix);
    assert_ne!(first_js_ref_prefix, second_js_ref_prefix);
    assert_eq!(first_js_ref_prefix, numbered_js_ref_prefix(&first_ref_prefix));
  }

  #[tokio::test]
  async fn stores_the_matches_under_the_names_the_script_kept_them_under() {
    let sessions = RwLock::new(SessionManager::new());
    let session_id = sessions.write().await.create("main".to_string()).id.clone();
    let (ref_prefix, js_ref_prefix) = new_found_elements_prefix();

    let elements = store_found_elements(&sessions, &session_id, &ref_prefix, 2).await.unwrap();

    let sessions = sessions.read().await;
    let store = &sessions.get(&session_id).unwrap().elements;
    for (i, element) in elements.iter().enumerate() {
      let id = element[ELEMENT_KEY].as_str().unwrap();
      assert_eq!(store.get(id).map(|el| el.js_ref.clone()), Some(format!("{js_ref_prefix}{i}")));
    }
    assert_eq!(elements.len(), 2);
  }

  #[tokio::test]
  async fn fails_to_store_the_matches_when_the_session_has_ended() {
    let sessions = RwLock::new(SessionManager::new());

    let error = store_found_elements(&sessions, "gone", "p", 1).await.unwrap_err();

    assert_eq!(error.error, "invalid session id");
  }

  #[tokio::test]
  async fn leaves_store_unchanged_when_single_lookup_finds_nothing() {
    use crate::webdriver::element::SHADOW_KEY;

    let sessions = RwLock::new(SessionManager::new());
    let session_id = sessions.write().await.create("main".to_string()).id.clone();

    let el_error = find_and_store_element(
      &sessions,
      &session_id,
      ELEMENT_KEY,
      WebDriverErrorResponse::no_such_element,
      |_js_var| async { Ok::<_, WebDriverErrorResponse>(false) },
    )
    .await
    .unwrap_err();
    assert_eq!(el_error.error, "no such element");
    assert!(sessions.read().await.get(&session_id).unwrap().elements.is_empty());

    let shadow_error = find_and_store_element(
      &sessions,
      &session_id,
      SHADOW_KEY,
      WebDriverErrorResponse::no_such_shadow_root,
      |_js_var| async { Ok::<_, WebDriverErrorResponse>(false) },
    )
    .await
    .unwrap_err();
    assert_eq!(shadow_error.error, "no such shadow root");
    assert!(sessions.read().await.get(&session_id).unwrap().elements.is_empty());
  }

  #[tokio::test]
  async fn leaves_store_unchanged_when_single_lookup_errors() {
    let sessions = RwLock::new(SessionManager::new());
    let session_id = sessions.write().await.create("main".to_string()).id.clone();

    let error = find_and_store_element(
      &sessions,
      &session_id,
      ELEMENT_KEY,
      WebDriverErrorResponse::no_such_element,
      |_js_var| async { Err(WebDriverErrorResponse::javascript_error("lookup failed", None)) },
    )
    .await
    .unwrap_err();

    assert_eq!(error.error, "javascript error");
    assert!(sessions.read().await.get(&session_id).unwrap().elements.is_empty());
  }

  #[tokio::test]
  async fn stores_a_single_found_element_only_after_lookup_succeeds() {
    use crate::webdriver::element::SHADOW_KEY;

    let sessions = RwLock::new(SessionManager::new());
    let session_id = sessions.write().await.create("main".to_string()).id.clone();

    let mut seen_el_js_var = String::new();
    let el_value = find_and_store_element(
      &sessions,
      &session_id,
      ELEMENT_KEY,
      WebDriverErrorResponse::no_such_element,
      |js_var| {
        seen_el_js_var = js_var;
        let sessions = &sessions;
        let session_id = &session_id;
        async move {
          assert!(sessions.read().await.get(session_id).unwrap().elements.is_empty());
          Ok::<_, WebDriverErrorResponse>(true)
        }
      },
    )
    .await
    .unwrap();
    let el_id = el_value[ELEMENT_KEY].as_str().unwrap().to_string();

    let mut seen_shadow_js_var = String::new();
    let shadow_value = find_and_store_element(
      &sessions,
      &session_id,
      SHADOW_KEY,
      WebDriverErrorResponse::no_such_shadow_root,
      |js_var| {
        seen_shadow_js_var = js_var;
        let sessions = &sessions;
        let session_id = &session_id;
        async move {
          assert_eq!(sessions.read().await.get(session_id).unwrap().elements.len(), 1);
          Ok::<_, WebDriverErrorResponse>(true)
        }
      },
    )
    .await
    .unwrap();
    let shadow_id = shadow_value[SHADOW_KEY].as_str().unwrap().to_string();

    let guard = sessions.read().await;
    let store = &guard.get(&session_id).unwrap().elements;
    assert_eq!(store.len(), 2);
    assert_eq!(store.get(&el_id).map(|e| e.js_ref.as_str()), Some(seen_el_js_var.as_str()));
    assert_eq!(store.get(&shadow_id).map(|e| e.js_ref.as_str()), Some(seen_shadow_js_var.as_str()));
  }

  #[tokio::test]
  async fn fails_to_store_a_single_match_when_the_session_has_ended() {
    let sessions = RwLock::new(SessionManager::new());

    let error = find_and_store_element(
      &sessions,
      "gone",
      ELEMENT_KEY,
      WebDriverErrorResponse::no_such_element,
      |_js_var| async { Ok::<_, WebDriverErrorResponse>(true) },
    )
    .await
    .unwrap_err();

    assert_eq!(error.error, "invalid session id");
  }
}
