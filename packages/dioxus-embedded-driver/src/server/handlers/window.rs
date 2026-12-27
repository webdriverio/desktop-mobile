use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Path, State};
use axum::Json;
use dioxus_desktop::tao::dpi::{LogicalPosition, LogicalSize, PhysicalPosition, PhysicalSize};
use dioxus_desktop::tao::window::{Fullscreen, Window};
use serde::{Deserialize, Serialize};
use tokio::time::Instant;
use wdio_dioxus_bridge::{embedded, window_state};

use crate::server::response::{WebDriverErrorResponse, WebDriverResponse, WebDriverResult};
use crate::server::AppState;

/// GET `/session/{session_id}/window` — current window handle.
pub async fn get_window_handle(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let session = sessions.get(&session_id)?;
  Ok(WebDriverResponse::success(&session.current_window))
}

/// GET `/session/{session_id}/window/handles` — all window handles.
pub async fn get_window_handles(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let _ = sessions.get(&session_id)?; // validate session exists
  let labels = window_state::list_labels();
  Ok(WebDriverResponse::success(labels))
}

#[derive(Debug, Deserialize)]
pub struct SwitchWindowRequest {
  pub handle: String,
}

/// POST `/session/{session_id}/window` — switch to a window by label.
///
/// The embedded driver routes all IPC through a single shared channel; it has
/// no per-window dispatch. Updating `current_window` would not redirect
/// subsequent commands to the target webview, so this returns an unsupported
/// error rather than silently executing commands in the wrong window.
/// Per-window IPC routing requires a bridge-level change outside this driver.
pub async fn switch_to_window(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
  Json(req): Json<SwitchWindowRequest>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let _ = sessions.get(&session_id)?;
  drop(sessions);
  let labels = window_state::list_labels();
  if !labels.contains(&req.handle) {
    return Err(WebDriverErrorResponse::no_such_window());
  }
  Err(WebDriverErrorResponse::unsupported_operation(
    "window switching is not supported by the embedded driver: the IPC channel is not per-window",
  ))
}

/// DELETE `/session/{session_id}/window` — close the current window.
pub async fn close_window(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let sessions = state.sessions.read().await;
  let _ = sessions.get(&session_id)?;
  // In a Dioxus app, window closing is application-controlled, not driver-
  // controlled. Return the remaining window list as required by W3C spec.
  let remaining = window_state::list_labels();
  Ok(WebDriverResponse::success(remaining))
}

/// GET `/session/{session_id}/window/rect`
pub async fn get_rect(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let window = current_window(&state, &session_id).await?;
  Ok(WebDriverResponse::success(window.run(window_rect).await?))
}

#[derive(Debug, Deserialize)]
pub struct SetRectRequest {
  pub x: Option<i32>,
  pub y: Option<i32>,
  pub width: Option<u32>,
  pub height: Option<u32>,
}

/// POST `/session/{session_id}/window/rect`
pub async fn set_rect(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
  Json(req): Json<SetRectRequest>,
) -> WebDriverResult {
  let window = current_window(&state, &session_id).await?;
  // A window manager can ignore a new size or position until the window is back to normal
  window.leave_fullscreen().await?;
  window.leave_minimized().await?;
  window.leave_maximized().await?;

  let (current, frame) = window.run(|w| (window_rect(w), window_frame_size(w))).await?;
  let target = Rect {
    x: req.x.unwrap_or(current.x),
    y: req.y.unwrap_or(current.y),
    width: req.width.unwrap_or(current.width),
    height: req.height.unwrap_or(current.height),
  };
  window
    .change(
      move |_| (target.x, target.y) != (current.x, current.y),
      move |w| w.set_outer_position(LogicalPosition::new(target.x, target.y)),
      move |w| {
        let rect = window_rect(w);
        rect.x.abs_diff(target.x) <= ROUNDING_TOLERANCE
          && rect.y.abs_diff(target.y) <= ROUNDING_TOLERANCE
      },
    )
    .await?;
  if target.size() != current.size() {
    let inner = LogicalSize::new(
      i64::from(target.width) - i64::from(frame.width),
      i64::from(target.height) - i64::from(frame.height),
    );
    let resized = window.resize(inner).await?;
    // tao can report the wrong inner size on macOS, which makes the frame size wrong too
    if !resized.has_size_of(target) {
      let inner = LogicalSize::new(
        inner.width + i64::from(target.width) - i64::from(resized.width),
        inner.height + i64::from(target.height) - i64::from(resized.height),
      );
      window.resize(inner).await?;
    }
  }
  Ok(WebDriverResponse::success(window.run(window_rect).await?))
}

/// POST `/session/{session_id}/window/maximize`
pub async fn maximize(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let window = current_window(&state, &session_id).await?;
  window.leave_fullscreen().await?;
  window.leave_minimized().await?;
  let before = window.run(window_rect).await?;
  window
    .change(
      |w| !w.is_maximized(),
      |w| w.set_maximized(true),
      // On Linux the new rect arrives in a later event than the new state
      move |w| w.is_maximized() && window_rect(w) != before,
    )
    .await?;
  Ok(WebDriverResponse::success(window.settled_rect().await?))
}

/// POST `/session/{session_id}/window/minimize`
pub async fn minimize(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let window = current_window(&state, &session_id).await?;
  let was_fullscreen = window.leave_fullscreen().await?;
  window.minimize().await?;
  if was_fullscreen && cfg!(target_os = "macos") {
    // macOS brings back a window that was minimized before it finished leaving fullscreen
    window.change(|_| true, |_| {}, |w| !w.is_minimized()).await?;
    window.minimize().await?;
  }
  Ok(WebDriverResponse::success(window.run(window_rect).await?))
}

/// POST `/session/{session_id}/window/fullscreen`
pub async fn fullscreen(
  State(state): State<Arc<AppState>>,
  Path(session_id): Path<String>,
) -> WebDriverResult {
  let window = current_window(&state, &session_id).await?;
  window.leave_minimized().await?;
  let before = window.run(window_rect).await?;
  window
    .change(
      |w| w.fullscreen().is_none(),
      |w| w.set_fullscreen(Some(Fullscreen::Borderless(None))),
      // tao reports fullscreen as soon as it's asked for, before the window has grown
      move |w| w.fullscreen().is_some() && window_rect(w) != before,
    )
    .await?;
  Ok(WebDriverResponse::success(window.settled_rect().await?))
}

/// How long a window call waits for the page to poll, which is what runs it on the main thread.
const MAIN_THREAD_TIMEOUT: Duration = Duration::from_secs(10);
/// How long a command waits for the window to change. A window manager can ignore a request.
const CHANGE_TIMEOUT: Duration = Duration::from_secs(2);
const CHANGE_POLL_INTERVAL: Duration = Duration::from_millis(50);
const ROUNDING_TOLERANCE: u32 = 1;

/// A window's position and outer size in logical pixels, which are CSS pixels at 100% zoom.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
struct Rect {
  x: i32,
  y: i32,
  width: u32,
  height: u32,
}

impl Rect {
  fn from_physical(
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    scale_factor: f64,
  ) -> Self {
    let position = position.to_logical::<i32>(scale_factor);
    let size = size.to_logical::<u32>(scale_factor);
    Self { x: position.x, y: position.y, width: size.width, height: size.height }
  }

  fn size(self) -> (u32, u32) {
    (self.width, self.height)
  }

  fn has_size_of(self, other: Self) -> bool {
    self.width.abs_diff(other.width) <= ROUNDING_TOLERANCE
      && self.height.abs_diff(other.height) <= ROUNDING_TOLERANCE
  }
}

fn window_rect(window: &Window) -> Rect {
  let position = window.outer_position().unwrap_or_default();
  Rect::from_physical(position, outer_size(window), window.scale_factor())
}

fn outer_size(window: &Window) -> PhysicalSize<u32> {
  let outer = window.outer_size();
  if !cfg!(target_os = "linux") {
    return outer;
  }
  // Workaround for tauri-apps/tao#1492; drop once a fix lands
  let inner = window.inner_size();
  PhysicalSize::new(outer.width.max(inner.width), outer.height.max(inner.height))
}

/// The size of the window's title bar and borders.
fn window_frame_size(window: &Window) -> LogicalSize<u32> {
  let (outer, inner) = (outer_size(window), window.inner_size());
  PhysicalSize::new(
    outer.width.saturating_sub(inner.width),
    outer.height.saturating_sub(inner.height),
  )
  .to_logical(window.scale_factor())
}

struct CurrentWindow {
  label: String,
}

async fn current_window(
  state: &AppState,
  session_id: &str,
) -> Result<CurrentWindow, WebDriverErrorResponse> {
  let label = state.sessions.read().await.get(session_id)?.current_window.clone();
  Ok(CurrentWindow { label })
}

impl CurrentWindow {
  /// Run `f` with the window on the app's main thread.
  async fn run<T: Send + 'static>(
    &self,
    f: impl FnOnce(&Window) -> T + Send + 'static,
  ) -> Result<T, WebDriverErrorResponse> {
    let label = self.label.clone();
    let result = embedded::run_on_main_thread(move || window_state::with_window(&label, f));
    match tokio::time::timeout(MAIN_THREAD_TIMEOUT, result).await {
      Ok(Ok(Some(value))) => Ok(value),
      Ok(Ok(None)) => Err(WebDriverErrorResponse::no_such_window()),
      Ok(Err(_)) | Err(_) => Err(WebDriverErrorResponse::unknown_error(
        "the window command didn't run because the page isn't responding",
      )),
    }
  }

  /// If the window `needs_change`, apply `change` and wait until `is_applied`.
  async fn change(
    &self,
    needs_change: impl FnOnce(&Window) -> bool + Send + 'static,
    change: impl FnOnce(&Window) + Send + 'static,
    is_applied: impl Fn(&Window) -> bool + Copy + Send + 'static,
  ) -> Result<(), WebDriverErrorResponse> {
    let changed = self
      .run(move |w| {
        let needs_change = needs_change(w);
        if needs_change {
          change(w);
        }
        needs_change
      })
      .await?;
    let deadline = Instant::now() + CHANGE_TIMEOUT;
    while changed && !self.run(is_applied).await? {
      if Instant::now() >= deadline {
        tracing::debug!("timed out waiting for the window to change");
        break;
      }
      tokio::time::sleep(CHANGE_POLL_INTERVAL).await;
    }
    Ok(())
  }

  /// Set the size inside the window's frame, and return the rect that gives.
  async fn resize(&self, inner: LogicalSize<i64>) -> Result<Rect, WebDriverErrorResponse> {
    let before = self.run(window_rect).await?;
    self
      .change(
        |_| true,
        move |w| {
          w.set_inner_size(LogicalSize::new(inner.width.max(1) as f64, inner.height.max(1) as f64))
        },
        move |w| window_rect(w).size() != before.size(),
      )
      .await?;
    self.settled_rect().await
  }

  async fn minimize(&self) -> Result<(), WebDriverErrorResponse> {
    self.change(|w| !w.is_minimized(), |w| w.set_minimized(true), |w| w.is_minimized()).await
  }

  /// Returns whether the window was fullscreen.
  async fn leave_fullscreen(&self) -> Result<bool, WebDriverErrorResponse> {
    if self.run(|w| w.fullscreen().is_none()).await? {
      return Ok(false);
    }
    let before = self.run(window_rect).await?;
    self
      .change(
        |_| true,
        |w| w.set_fullscreen(None),
        move |w| w.fullscreen().is_none() && window_rect(w) != before,
      )
      .await?;
    self.settled_rect().await.map(|_| true)
  }

  async fn leave_minimized(&self) -> Result<(), WebDriverErrorResponse> {
    if !self.run(|w| w.is_minimized()).await? {
      return Ok(());
    }
    self.change(|_| true, |w| w.set_minimized(false), |w| !w.is_minimized()).await?;
    self.settled_rect().await.map(|_| ())
  }

  async fn leave_maximized(&self) -> Result<(), WebDriverErrorResponse> {
    if !self.run(|w| w.is_maximized()).await? {
      return Ok(());
    }
    let before = self.run(window_rect).await?;
    self
      .change(
        |_| true,
        |w| w.set_maximized(false),
        move |w| !w.is_maximized() && window_rect(w) != before,
      )
      .await?;
    self.settled_rect().await.map(|_| ())
  }

  /// The window's rect once it stops changing, as macOS animates some changes.
  async fn settled_rect(&self) -> Result<Rect, WebDriverErrorResponse> {
    let deadline = Instant::now() + CHANGE_TIMEOUT;
    let mut rect = self.run(window_rect).await?;
    loop {
      tokio::time::sleep(CHANGE_POLL_INTERVAL).await;
      let next = self.run(window_rect).await?;
      if next == rect || Instant::now() >= deadline {
        return Ok(next);
      }
      rect = next;
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn rects_are_in_logical_pixels() {
    let rect =
      Rect::from_physical(PhysicalPosition::new(-200, 100), PhysicalSize::new(1600, 1200), 2.0);
    assert_eq!(rect, Rect { x: -100, y: 50, width: 800, height: 600 });
  }

  #[test]
  fn sizes_may_be_a_pixel_apart_from_rounding() {
    let rect = Rect { x: 0, y: 0, width: 800, height: 600 };
    assert!(rect.has_size_of(Rect { x: 50, height: 601, ..rect }));
    assert!(!rect.has_size_of(Rect { width: 798, ..rect }));
  }
}
