use std::sync::Arc;

use axum::extract::{Path, State};
use axum::Json;
use tauri::Runtime;

use crate::server::handlers::element::{
  new_found_elements_prefix, store_found_element, store_found_elements, FindElementRequest,
};
use crate::server::response::{WebDriverErrorResponse, WebDriverResponse, WebDriverResult};
use crate::server::AppState;
use crate::webdriver::element::{ElementRef, ELEMENT_KEY, SHADOW_KEY};
use crate::webdriver::locator::LocatorStrategy;

/// GET `/session/{session_id}/element/{element_id}/shadow` - Get shadow root
pub async fn get_shadow_root<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, element_id)): Path<(String, String)>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let element =
    session.elements.get(&element_id).ok_or_else(WebDriverErrorResponse::no_such_element)?;
  let element_js_var = element.js_ref.clone();
  let current_window = session.current_window.clone();
  let timeouts = session.timeouts.clone();
  let frame_context = session.frame_context.clone();
  drop(sessions);

  let shadow_ref = ElementRef::new();
  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let found = executor.get_element_shadow_root(&element_js_var, &shadow_ref.js_ref).await?;

  if !found {
    return Err(WebDriverErrorResponse::no_such_shadow_root());
  }

  let shadow = store_found_element(&state.sessions, &session_id, shadow_ref, SHADOW_KEY).await?;
  Ok(WebDriverResponse::success(shadow))
}

/// POST `/session/{session_id}/shadow/{shadow_id}/element` - Find element in shadow root
pub async fn find_element_in_shadow<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, shadow_id)): Path<(String, String)>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  // Shadow roots are stored in the same element store
  let shadow_element =
    session.elements.get(&shadow_id).ok_or_else(WebDriverErrorResponse::no_such_shadow_root)?;
  let shadow_js_var = shadow_element.js_ref.clone();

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

  let element_ref = ElementRef::new();
  // Use the locator method that generates expressions expecting `shadow` to be defined
  let strategy_js = strategy.to_selector_js_single_from_shadow(&request.value);

  let executor = state.get_executor_for_window(&current_window, timeouts, frame_context)?;
  let found =
    executor.find_element_from_shadow(&shadow_js_var, &strategy_js, &element_ref.js_ref).await?;

  if !found {
    return Err(WebDriverErrorResponse::no_such_element());
  }

  let element = store_found_element(&state.sessions, &session_id, element_ref, ELEMENT_KEY).await?;
  Ok(WebDriverResponse::success(element))
}

/// POST `/session/{session_id}/shadow/{shadow_id}/elements` - Find elements in shadow root
pub async fn find_elements_in_shadow<R: Runtime + 'static>(
  State(state): State<Arc<AppState<R>>>,
  Path((session_id, shadow_id)): Path<(String, String)>,
  Json(request): Json<FindElementRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;

  let shadow_element =
    session.elements.get(&shadow_id).ok_or_else(WebDriverErrorResponse::no_such_shadow_root)?;
  let shadow_js_var = shadow_element.js_ref.clone();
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
  let strategy_js = strategy.to_selector_js_from_shadow(&request.value);

  let (ref_prefix, js_ref_prefix) = new_found_elements_prefix();
  let count =
    executor.find_elements_from_shadow(&shadow_js_var, &strategy_js, &js_ref_prefix).await?;
  let elements = store_found_elements(&state.sessions, &session_id, &ref_prefix, count).await?;

  Ok(WebDriverResponse::success(elements))
}
