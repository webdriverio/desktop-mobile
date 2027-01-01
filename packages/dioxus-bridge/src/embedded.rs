//! Embedded-driver channel — in-process queue that lets the
//! `wdio-dioxus-embedded-driver` Axum server push JavaScript eval requests
//! to the webview without needing a native webview handle.
//!
//! Flow:
//! 1. The embedded Axum server calls [`push`] with a script + oneshot sender.
//! 2. The bridge's `__embedded_poll` command (called by the guest-js polling
//!    loop every ~10 ms) pops the next pending request via [`poll_next`] and
//!    returns it to JavaScript.
//! 3. JavaScript evaluates the script and calls `__embedded_result` with the
//!    serialised result; the bridge handler calls [`resolve`] which sends the
//!    result through the oneshot channel.
//! 4. The Axum handler `.await`s the oneshot receiver and returns the result
//!    to the WDIO test process.
//!
//! The channel is opt-in: it is only initialised when
//! `wdio-dioxus-embedded-driver` calls [`init`]. Without that call the poll
//! and resolve handlers return harmless no-ops.

use std::collections::VecDeque;
use std::sync::{Mutex, OnceLock};

use serde_json::Value;
use tokio::sync::oneshot;

pub struct EvalRequest {
  pub id: String,
  pub script: String,
  pub args: Vec<Value>,
  /// Receives the evaluated result (or an error message) from the JS side.
  pub result_tx: oneshot::Sender<Result<Value, String>>,
}

type MainThreadTask = Box<dyn FnOnce() + Send>;

struct Channel {
  queue: Mutex<VecDeque<EvalRequest>>,
  main_thread_tasks: Mutex<VecDeque<MainThreadTask>>,
  /// Pending senders waiting for their result. Keyed by request ID.
  pending: Mutex<std::collections::HashMap<String, oneshot::Sender<Result<Value, String>>>>,
}

static CHANNEL: OnceLock<Channel> = OnceLock::new();

/// Initialise the embedded channel. Must be called by
/// `wdio-dioxus-embedded-driver` before the Axum server starts. Idempotent.
pub fn init() {
  CHANNEL.get_or_init(|| Channel {
    queue: Mutex::new(VecDeque::new()),
    main_thread_tasks: Mutex::new(VecDeque::new()),
    pending: Mutex::new(std::collections::HashMap::new()),
  });
}

/// Whether the embedded driver is active, i.e. the channel is initialised.
pub fn is_active() -> bool {
  CHANNEL.get().is_some()
}

/// Push a script for JS-side evaluation. Returns the receiver the caller
/// should await. Panics if the channel has not been initialised.
pub fn push(
  id: String,
  script: String,
  args: Vec<Value>,
  tx: oneshot::Sender<Result<Value, String>>,
) {
  let ch = CHANNEL.get().expect("embedded channel not initialised — call embedded::init() first");
  ch.queue.lock().expect("embedded queue poisoned").push_back(EvalRequest {
    id,
    script,
    args,
    result_tx: tx,
  });
}

/// Pop the next pending request, dropping any whose caller has stopped waiting.
/// Returns `None` when the queue is empty.
/// Called by the `__embedded_poll` command handler on every JS poll tick.
pub fn poll_next() -> Option<(String, String, Vec<Value>)> {
  let ch = CHANNEL.get()?;
  let mut pending = ch.pending.lock().expect("embedded pending poisoned");
  pending.retain(|_, tx| !tx.is_closed());

  let mut queue = ch.queue.lock().expect("embedded queue poisoned");
  let req = std::iter::from_fn(|| queue.pop_front()).find(|req| !req.result_tx.is_closed())?;
  // Move the sender to the pending map so resolve() can find it later.
  pending.insert(req.id.clone(), req.result_tx);
  Some((req.id, req.script, req.args))
}

/// Deliver a result for a pending request. Called by the `__embedded_result`
/// command handler after JS has evaluated the script.
pub fn resolve(id: &str, result: Result<Value, String>) {
  let ch = match CHANNEL.get() {
    Some(c) => c,
    None => return,
  };
  if let Some(tx) = ch.pending.lock().expect("embedded pending poisoned").remove(id) {
    // If the Axum handler already timed out, the receiver is gone. That's OK.
    let _ = tx.send(result);
  }
}

/// Run `task` on the app's main thread, where macOS needs most window calls, when the page next
/// polls. Dropping the receiver before then cancels it.
pub fn run_on_main_thread<T: Send + 'static>(
  task: impl FnOnce() -> T + Send + 'static,
) -> oneshot::Receiver<T> {
  let ch = CHANNEL.get().expect("embedded channel not initialised — call embedded::init() first");
  let (tx, rx) = oneshot::channel();
  let run = Box::new(move || {
    if !tx.is_closed() {
      let _ = tx.send(task());
    }
  });
  ch.main_thread_tasks.lock().expect("embedded tasks poisoned").push_back(run);
  rx
}

/// Call this from a protocol handler, which the webview runs on the main thread.
pub(crate) fn run_main_thread_tasks() {
  let Some(ch) = CHANNEL.get() else { return };
  loop {
    // Inside the `match`, this would hold the lock while the task runs
    let task = ch.main_thread_tasks.lock().expect("embedded tasks poisoned").pop_front();
    match task {
      Some(task) => task(),
      None => return,
    }
  }
}

#[cfg(test)]
mod tests {
  use tokio::sync::Mutex;

  use super::*;

  // Serialize all tests that touch the process-global CHANNEL. The OnceLock
  // cannot be reset between tests, so concurrent access causes the drain-all
  // in one test to steal items pushed by another.
  static TEST_LOCK: Mutex<()> = Mutex::const_new(());

  fn setup() {
    init();
  }

  #[tokio::test]
  async fn should_be_idempotent_on_repeated_init() {
    let _guard = TEST_LOCK.lock().await;
    init();
    init(); // second call must not panic
    assert!(is_active());
  }

  #[tokio::test]
  async fn should_round_trip_an_eval_request() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    while poll_next().is_some() {} // drain any leftovers from earlier tests

    let (tx, rx) = oneshot::channel();
    push("req-1".into(), "return 42".into(), vec![], tx);

    let (id, script, args) = poll_next().unwrap();
    assert_eq!(id, "req-1");
    assert_eq!(script, "return 42");
    assert!(args.is_empty());

    resolve(&id, Ok(serde_json::json!(42)));
    let result = rx.await.unwrap();
    assert_eq!(result.unwrap(), serde_json::json!(42));
  }

  #[tokio::test]
  async fn should_return_none_when_queue_is_empty() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    while poll_next().is_some() {} // drain any leftovers from earlier tests
    assert!(poll_next().is_none());
  }

  #[tokio::test]
  async fn should_propagate_errors() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    while poll_next().is_some() {} // drain any leftovers from earlier tests

    let (tx, rx) = oneshot::channel();
    push("req-err".into(), "throw new Error('boom')".into(), vec![], tx);
    let (id, ..) = poll_next().unwrap();
    resolve(&id, Err("boom".into()));
    let result = rx.await.unwrap();
    assert!(result.is_err());
    assert_eq!(result.unwrap_err(), "boom");
  }

  #[tokio::test]
  async fn should_run_main_thread_tasks_in_order_on_the_polling_thread() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    let first = run_on_main_thread(|| std::thread::current().id());
    let second = run_on_main_thread(|| 2);

    let poller = std::thread::spawn(|| {
      run_main_thread_tasks();
      std::thread::current().id()
    });

    assert_eq!(first.await.unwrap(), poller.join().unwrap());
    assert_eq!(second.await.unwrap(), 2);
  }

  #[tokio::test]
  async fn should_skip_a_main_thread_task_nobody_waits_for() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    let (ran_tx, mut ran_rx) = oneshot::channel();
    drop(run_on_main_thread(move || ran_tx.send(())));

    run_main_thread_tasks();

    assert!(ran_rx.try_recv().is_err());
  }

  #[tokio::test]
  async fn should_skip_a_request_whose_caller_gave_up() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    while poll_next().is_some() {} // drain any leftovers from earlier tests

    let (tx, rx) = oneshot::channel();
    push("req-abandoned".into(), "click()".into(), vec![], tx);
    drop(rx);
    let (tx, _rx) = oneshot::channel();
    push("req-live".into(), "return 1".into(), vec![], tx);

    let (id, ..) = poll_next().unwrap();
    assert_eq!(id, "req-live");
  }

  #[tokio::test]
  async fn should_forget_a_running_request_once_its_caller_gives_up() {
    let _guard = TEST_LOCK.lock().await;
    setup();
    while poll_next().is_some() {} // drain any leftovers from earlier tests

    let (tx, rx) = oneshot::channel();
    push("req-hung".into(), "return new Promise(() => {})".into(), vec![], tx);
    poll_next().unwrap();
    let is_pending = || CHANNEL.get().unwrap().pending.lock().unwrap().contains_key("req-hung");
    assert!(is_pending());

    drop(rx);
    assert!(poll_next().is_none());
    assert!(!is_pending());
  }
}
