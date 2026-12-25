//! Keyboard input mapping — shared, platform-agnostic building blocks.

use std::collections::BTreeSet;
use std::sync::OnceLock;

use super::executor::ModifierState;

/// The WebDriver null key; in Element Send Keys it releases every held modifier.
pub const NULL_KEY: &str = "\u{E000}";

/// Maps every WebDriver special-key value (U+E000–U+E05D) to `(key, code, keyCode)` per the W3C
/// tables and a US keyboard, so none is ever typed as text. A newline, a tab and a backspace
/// character are the Enter, Tab and Backspace keys, as chromedriver sends them.
pub fn map_special_key(key: &str) -> Option<(&'static str, &'static str, u32)> {
  let mapped = match single_char(key)? {
    '\n' => ("Enter", "Enter", 13),
    '\t' => ("Tab", "Tab", 9),
    '\u{8}' => ("Backspace", "Backspace", 8),
    '\u{E000}' => ("Unidentified", "", 0),
    '\u{E001}' => ("Cancel", "", 3),
    '\u{E002}' => ("Help", "Help", 47),
    '\u{E003}' => ("Backspace", "Backspace", 8),
    '\u{E004}' => ("Tab", "Tab", 9),
    '\u{E005}' => ("Clear", "", 12),
    // The spec's code table puts the main Enter key on U+E006 ("Return") and NumpadEnter on
    // U+E007, but clients send U+E007 for Enter, so it keeps the main key's code.
    '\u{E006}' => ("Enter", "NumpadEnter", 13),
    '\u{E007}' => ("Enter", "Enter", 13),
    '\u{E008}' => ("Shift", "ShiftLeft", 16),
    '\u{E009}' => ("Control", "ControlLeft", 17),
    '\u{E00A}' => ("Alt", "AltLeft", 18),
    '\u{E00B}' => ("Pause", "Pause", 19),
    '\u{E00C}' => ("Escape", "Escape", 27),
    '\u{E00D}' => (" ", "Space", 32),
    '\u{E00E}' => ("PageUp", "PageUp", 33),
    '\u{E00F}' => ("PageDown", "PageDown", 34),
    '\u{E010}' => ("End", "End", 35),
    '\u{E011}' => ("Home", "Home", 36),
    '\u{E012}' => ("ArrowLeft", "ArrowLeft", 37),
    '\u{E013}' => ("ArrowUp", "ArrowUp", 38),
    '\u{E014}' => ("ArrowRight", "ArrowRight", 39),
    '\u{E015}' => ("ArrowDown", "ArrowDown", 40),
    '\u{E016}' => ("Insert", "Insert", 45),
    '\u{E017}' => ("Delete", "Delete", 46),
    // The spec's code table has no row for U+E018; this is the US-layout `;` key.
    '\u{E018}' => (";", "Semicolon", 186),
    '\u{E019}' => ("=", "NumpadEqual", 187),
    '\u{E01A}' => ("0", "Numpad0", 96),
    '\u{E01B}' => ("1", "Numpad1", 97),
    '\u{E01C}' => ("2", "Numpad2", 98),
    '\u{E01D}' => ("3", "Numpad3", 99),
    '\u{E01E}' => ("4", "Numpad4", 100),
    '\u{E01F}' => ("5", "Numpad5", 101),
    '\u{E020}' => ("6", "Numpad6", 102),
    '\u{E021}' => ("7", "Numpad7", 103),
    '\u{E022}' => ("8", "Numpad8", 104),
    '\u{E023}' => ("9", "Numpad9", 105),
    '\u{E024}' => ("*", "NumpadMultiply", 106),
    '\u{E025}' => ("+", "NumpadAdd", 107),
    '\u{E026}' => (",", "NumpadComma", 108),
    '\u{E027}' => ("-", "NumpadSubtract", 109),
    '\u{E028}' => (".", "NumpadDecimal", 110),
    '\u{E029}' => ("/", "NumpadDivide", 111),
    '\u{E031}' => ("F1", "F1", 112),
    '\u{E032}' => ("F2", "F2", 113),
    '\u{E033}' => ("F3", "F3", 114),
    '\u{E034}' => ("F4", "F4", 115),
    '\u{E035}' => ("F5", "F5", 116),
    '\u{E036}' => ("F6", "F6", 117),
    '\u{E037}' => ("F7", "F7", 118),
    '\u{E038}' => ("F8", "F8", 119),
    '\u{E039}' => ("F9", "F9", 120),
    '\u{E03A}' => ("F10", "F10", 121),
    '\u{E03B}' => ("F11", "F11", 122),
    '\u{E03C}' => ("F12", "F12", 123),
    '\u{E03D}' => ("Meta", "MetaLeft", 91),
    '\u{E040}' => ("ZenkakuHankaku", "", 0),
    '\u{E050}' => ("Shift", "ShiftRight", 16),
    '\u{E051}' => ("Control", "ControlRight", 17),
    '\u{E052}' => ("Alt", "AltRight", 18),
    '\u{E053}' => ("Meta", "MetaRight", 92),
    '\u{E054}' => ("PageUp", "Numpad9", 33),
    '\u{E055}' => ("PageDown", "Numpad3", 34),
    '\u{E056}' => ("End", "Numpad1", 35),
    '\u{E057}' => ("Home", "Numpad7", 36),
    '\u{E058}' => ("ArrowLeft", "Numpad4", 37),
    '\u{E059}' => ("ArrowUp", "Numpad8", 38),
    '\u{E05A}' => ("ArrowRight", "Numpad6", 39),
    '\u{E05B}' => ("ArrowDown", "Numpad2", 40),
    '\u{E05C}' => ("Insert", "Numpad0", 45),
    '\u{E05D}' => ("Delete", "NumpadDecimal", 46),
    // Code points the spec leaves unassigned still dispatch as a key rather than as text.
    '\u{E000}'..='\u{E05D}' => ("Unidentified", "", 0),
    _ => return None, // printable character
  };
  Some(mapped)
}

/// Whether a normalized key value types a character: Space, `;`, `=` and the numpad digits and
/// operators.
pub fn is_printable_key(js_key: &str) -> bool {
  single_char(js_key).is_some()
}

/// Whether a WebDriver key value is a left- or right-hand Shift/Control/Alt/Meta.
pub fn is_modifier_key(key: &str) -> bool {
  matches!(map_special_key(key), Some(("Shift" | "Control" | "Alt" | "Meta", _, _)))
}

/// A printable character's US-keyboard key: its `code`, its legacy `keyCode` (65 for `a` and `A`)
/// and whether it takes Shift, or `("", 0, false)` for a character the keyboard has no key for.
pub fn regular_key(key: &str) -> (String, u32, bool) {
  single_char(key).and_then(us_keyboard_key).unwrap_or_default()
}

/// Whether a key value presses no key: chromedriver skips a carriage return, so a `\r\n` line
/// ending presses Enter once.
pub fn is_skipped_key(key: &str) -> bool {
  key == "\r"
}

fn single_char(key: &str) -> Option<char> {
  let mut chars = key.chars();
  match (chars.next(), chars.next()) {
    (Some(ch), None) => Some(ch),
    _ => None,
  }
}

/// The `(code, keyCode, shifted)` of the US-keyboard key that types `ch`.
fn us_keyboard_key(ch: char) -> Option<(String, u32, bool)> {
  if ch.is_ascii_alphabetic() {
    let upper = ch.to_ascii_uppercase();
    return Some((format!("Key{upper}"), upper as u32, ch.is_ascii_uppercase()));
  }
  if ch.is_ascii_digit() {
    return Some((format!("Digit{ch}"), ch as u32, false));
  }
  let (code, key_code, shifted) = match ch {
    ' ' => ("Space", 32, false),
    ')' => ("Digit0", 48, true),
    '!' => ("Digit1", 49, true),
    '@' => ("Digit2", 50, true),
    '#' => ("Digit3", 51, true),
    '$' => ("Digit4", 52, true),
    '%' => ("Digit5", 53, true),
    '^' => ("Digit6", 54, true),
    '&' => ("Digit7", 55, true),
    '*' => ("Digit8", 56, true),
    '(' => ("Digit9", 57, true),
    ';' => ("Semicolon", 186, false),
    ':' => ("Semicolon", 186, true),
    '=' => ("Equal", 187, false),
    '+' => ("Equal", 187, true),
    ',' => ("Comma", 188, false),
    '<' => ("Comma", 188, true),
    '-' => ("Minus", 189, false),
    '_' => ("Minus", 189, true),
    '.' => ("Period", 190, false),
    '>' => ("Period", 190, true),
    '/' => ("Slash", 191, false),
    '?' => ("Slash", 191, true),
    '`' => ("Backquote", 192, false),
    '~' => ("Backquote", 192, true),
    '[' => ("BracketLeft", 219, false),
    '{' => ("BracketLeft", 219, true),
    '\\' => ("Backslash", 220, false),
    '|' => ("Backslash", 220, true),
    ']' => ("BracketRight", 221, false),
    '}' => ("BracketRight", 221, true),
    '\'' => ("Quote", 222, false),
    '"' => ("Quote", 222, true),
    _ => return None,
  };
  Some((code.to_string(), key_code, shifted))
}

/// `text` as a US keyboard types it with Shift held: `a1;` is `A!:`.
fn shift_text(text: &str) -> String {
  text.chars().map(shifted_char).collect()
}

/// What `ch`'s key types with Shift on a US keyboard: the shifted row with the same `code`, or `ch`
/// itself if it already takes Shift, Shift doesn't change it (Space) or it has no key (`é`). The
/// search covers printable ASCII, where every shifted row is.
fn shifted_char(ch: char) -> char {
  let Some((code, _, false)) = us_keyboard_key(ch) else {
    return ch;
  };
  (' '..='~')
    .find(|&other| {
      us_keyboard_key(other).is_some_and(|(other_code, _, shifted)| shifted && other_code == code)
    })
    .unwrap_or(ch)
}

/// A JS string literal for `text` that is safe to splice into a script.
pub fn js_string(text: &str) -> String {
  serde_json::Value::from(text).to_string()
}

/// JS binding `var` to the focused element, looking through open shadow roots.
pub fn deep_active_element_js(var: &str) -> String {
  format!(
    r"var {var} = document.activeElement || document.body;
                while ({var}.shadowRoot && {var}.shadowRoot.activeElement) {{
                    {var} = {var}.shadowRoot.activeElement;
                }}"
  )
}

/// JS expression that is true when `el` takes typed text.
pub fn is_text_field_js(el: &str) -> String {
  format!(
    "({el}.tagName === 'TEXTAREA' || ({el}.tagName === 'INPUT' && WDIO_TEXT_FIELD_TYPES.includes({el}.type)))"
  )
}

/// JS expression that is true when typing may change `el`'s value: a text field that is neither
/// read-only nor disabled.
pub fn is_editable_text_field_js(el: &str) -> String {
  let text_field = is_text_field_js(el);
  format!("({text_field} && !{el}.readOnly && !{el}.disabled)")
}

/// JS dispatching a special-key `KeyboardEvent`. Synthetic events have no default action, so
/// unless a handler cancels the keydown, the script performs the key's action itself.
pub fn build_special_key_script(
  js_key: &str,
  js_code: &str,
  key_code: u32,
  is_down: bool,
  modifiers: &ModifierState,
) -> String {
  let default_action = match js_key {
    _ if !is_down => String::new(),
    "Backspace" | "Delete" => delete_js(js_key == "Backspace"),
    "ArrowDown" | "ArrowRight" => radio_step_js(true),
    "ArrowUp" | "ArrowLeft" => radio_step_js(false),
    "Enter" if !(modifiers.ctrl || modifiers.meta || modifiers.alt) => enter_js(modifiers.shift),
    _ => String::new(),
  };
  let after_dispatch = if is_down && js_key == "Tab" { tab_js() } else { String::new() };
  key_event_script(js_key, js_code, key_code, is_down, modifiers, &after_dispatch, &default_action)
}

/// JS for Tab's default action. `wdioTabKey` reads the keydown's cancellation and modifiers itself.
fn tab_js() -> String {
  "wdioTabKey(keyEvent);".to_string()
}

/// JS dispatching a synthetic printable-character `KeyboardEvent` plus the insertion or Ctrl/Meta+A
/// select-all an untrusted event can't drive itself, skipped when a handler cancels the keydown.
/// The event carries the character's US-keyboard key, with Shift held if that key needs it.
pub fn build_regular_key_script(key: &str, is_down: bool, modifiers: &ModifierState) -> String {
  let (code, key_code, shifted) = regular_key(key);
  let modifiers = ModifierState { shift: modifiers.shift || shifted, ..*modifiers };
  build_printable_key_script(key, &code, key_code, is_down, &modifiers)
}

/// [`build_regular_key_script`] with an explicit `keyCode`, for printable special keys that don't
/// share the main key's (Numpad5 is 101, not 53). With Shift held, a key with its main-keyboard
/// `keyCode` sends and types its shifted character, as chromedriver does (`A` for `a`, `+` for
/// `Key.Equals`). A numpad key keeps its own character.
pub fn build_printable_key_script(
  key: &str,
  code: &str,
  key_code: u32,
  is_down: bool,
  modifiers: &ModifierState,
) -> String {
  let main_keyboard = key_code != 0 && regular_key(key).1 == key_code;
  let key = if modifiers.shift && main_keyboard { shift_text(key) } else { key.to_string() };
  let key = key.as_str();
  let is_select_all = matches!(key, "a" | "A") && (modifiers.ctrl || modifiers.meta);
  let default_action = if !is_down {
    String::new()
  } else if is_select_all {
    select_all_js()
  } else if modifiers.ctrl || modifiers.meta || modifiers.alt {
    String::new()
  } else {
    insert_text_js("activeEl", &js_string(key))
  };
  let after_dispatch = if key == " " { space_js(is_down, modifiers) } else { String::new() };
  key_event_script(key, code, key_code, is_down, modifiers, &after_dispatch, &default_action)
}

/// JS for Space's keydown or keyup, which runs even when canceled, as a cancel stops the click.
fn space_js(is_down: bool, modifiers: &ModifierState) -> String {
  let call = if is_down { "wdioSpaceDown" } else { "wdioSpaceUp" };
  let held = modifiers.ctrl || modifiers.meta || modifiers.alt;
  format!("{call}(activeEl, canceled || {held});")
}

/// JS dispatching one keydown or keyup to the deep focused element, then running `after_dispatch`,
/// which can read `canceled`, and `default_action` unless a handler canceled the event. As in
/// Chrome, the default action goes to the element focused after the event, as a handler can move
/// focus, with the event's target in `keydownTarget`.
fn key_event_script(
  key: &str,
  code: &str,
  key_code: u32,
  is_down: bool,
  modifiers: &ModifierState,
  after_dispatch: &str,
  default_action: &str,
) -> String {
  let acts = !(after_dispatch.is_empty() && default_action.is_empty());
  let refocus = if default_action.is_empty() {
    ""
  } else {
    "var keydownTarget = activeEl;\n                activeEl = wdioDeepActiveElement();"
  };
  let active_element = if acts {
    "var activeEl = wdioDeepActiveElement();".to_string()
  } else {
    deep_active_element_js("activeEl")
  };
  let event_type = if is_down { "keydown" } else { "keyup" };
  let key = js_string(key);
  let code = js_string(code);
  let ModifierState { ctrl, shift, alt, meta } = *modifiers;
  element_events_script(&format!(
    r"{active_element}
                var keyEvent = new KeyboardEvent('{event_type}', {{
                    key: {key},
                    code: {code},
                    keyCode: {key_code},
                    which: {key_code},
                    ctrlKey: {ctrl},
                    metaKey: {meta},
                    shiftKey: {shift},
                    altKey: {alt},
                    bubbles: true,
                    composed: true,
                    cancelable: true
                }});
                var canceled = !activeEl.dispatchEvent(keyEvent);
                {after_dispatch}
                if (canceled) {{
                    return true;
                }}
                {refocus}
                {default_action}
                return true;"
  ))
}

/// JS for Backspace (`backward`) or Delete in an editable text field: removes the selection, or the
/// character before or after the caret (the end, without a selection API), and fires `input`. A
/// deletion first records the `change` the field owes.
fn delete_js(backward: bool) -> String {
  let text_field = is_editable_text_field_js("activeEl");
  let (edge_check, removed_start, removed_end, input_type) = if backward {
    ("selStart > 0", "selStart - 1", "selStart", "deleteContentBackward")
  } else {
    ("selStart < currentValue.length", "selStart", "selStart + 1", "deleteContentForward")
  };
  format!(
    r"if ({text_field}) {{
                    var currentValue = activeEl.value;
                    var selStart = null;
                    var selEnd = null;
                    try {{
                        selStart = activeEl.selectionStart;
                        selEnd = activeEl.selectionEnd;
                    }} catch (e) {{}}
                    var hasSelectionApi = typeof selStart === 'number' && typeof selEnd === 'number';
                    if (!hasSelectionApi) {{
                        // Inputs without a selection API (email, number) edit at the end, as typing appends.
                        selStart = selEnd = currentValue.length;
                    }}
                    var removeStart = selStart;
                    var removeEnd = selEnd;
                    if (selStart === selEnd) {{
                        removeStart = {edge_check} ? {removed_start} : selStart;
                        removeEnd = {edge_check} ? {removed_end} : selStart;
                    }}
                    if (removeStart !== removeEnd) {{
                        wdioRecordPendingChange(activeEl, currentValue);
                        var nativeInputValueSetter = Object.getOwnPropertyDescriptor(
                            activeEl.tagName === 'INPUT'
                                ? window.HTMLInputElement.prototype
                                : window.HTMLTextAreaElement.prototype,
                            'value'
                        ).set;
                        nativeInputValueSetter.call(
                            activeEl,
                            currentValue.slice(0, removeStart) + currentValue.slice(removeEnd)
                        );
                        if (hasSelectionApi) {{
                            activeEl.setSelectionRange(removeStart, removeStart);
                        }}
                        activeEl.dispatchEvent(new InputEvent('input', {{
                            bubbles: true,
                            composed: true,
                            cancelable: true,
                            inputType: '{input_type}'
                        }}));
                    }}
                }}"
  )
}

/// JS moving the checked radio to the next (`forward`) or previous button of the group of the radio
/// that got the keydown, firing `change`. Chrome steps from that radio wherever a handler moved focus.
fn radio_step_js(forward: bool) -> String {
  format!(
    r#"if (keydownTarget.tagName === 'INPUT' && keydownTarget.type === 'radio' && keydownTarget.name) {{
                    var radios = Array.from(keydownTarget.getRootNode().querySelectorAll(
                        'input[type="radio"][name="' + CSS.escape(keydownTarget.name) + '"]'
                    ));
                    var currentIndex = radios.indexOf(keydownTarget);
                    if (currentIndex !== -1 && radios.length > 1) {{
                        var nextIndex = {forward}
                            ? (currentIndex + 1) % radios.length
                            : (currentIndex - 1 + radios.length) % radios.length;
                        var nextRadio = radios[nextIndex];
                        nextRadio.checked = true;
                        nextRadio.focus();
                        nextRadio.dispatchEvent(new Event('change', {{ bubbles: true }}));
                    }}
                }}"#
  )
}

/// JS for Enter's keydown: breaks the line in a textarea or contenteditable, and otherwise commits,
/// submits or clicks through `wdioEnterKey`.
fn enter_js(shift: bool) -> String {
  let insert_newline = insert_text_js("activeEl", &js_string("\n"));
  let command = if shift { "insertLineBreak" } else { "insertParagraph" };
  format!(
    r"if (activeEl.tagName === 'TEXTAREA') {{
                    {insert_newline}
                }} else if (activeEl.isContentEditable) {{
                    document.execCommand('{command}', false, null);
                }} else {{
                    wdioEnterKey(activeEl);
                }}"
  )
}

/// JS for Ctrl/Meta+A: selects a text field's value, or everything else.
fn select_all_js() -> String {
  let text_field = is_text_field_js("activeEl");
  format!(
    r"if ({text_field}) {{
                    activeEl.select();
                }} else {{
                    document.execCommand('selectAll', false, null);
                }}"
  )
}

/// JS inserting the string expression `text_js` at `el`'s selection, replacing any selected range,
/// and firing `input`. Only editable text fields and contenteditable take text. A text field the
/// insertion edits records the `change` it owes.
fn insert_text_js(el: &str, text_js: &str) -> String {
  let text_field = is_editable_text_field_js(el);
  format!(
    r"var insertedText = {text_js};
                if ({text_field}) {{
                    if ({el}.type === 'number') {{
                        // Chrome's number input drops any other character, such as a letter.
                        insertedText = insertedText.replace(/[^0-9.eE+-]/g, '');
                    }}
                    var nativeInputValueSetter = Object.getOwnPropertyDescriptor(
                        {el}.tagName === 'INPUT'
                            ? window.HTMLInputElement.prototype
                            : window.HTMLTextAreaElement.prototype,
                        'value'
                    ).set;
                    var currentValue = {el}.value;
                    var selStart = null;
                    var selEnd = null;
                    try {{
                        selStart = {el}.selectionStart;
                        selEnd = {el}.selectionEnd;
                    }} catch (e) {{}}
                    // Chrome fires `input` for any insertion, even one that leaves the value as it
                    // was. Without a selection API, the text went in only if the value changed.
                    var edited = true;
                    if (typeof selStart === 'number' && typeof selEnd === 'number') {{
                        nativeInputValueSetter.call(
                            {el},
                            currentValue.slice(0, selStart) + insertedText + currentValue.slice(selEnd)
                        );
                        var caret = selStart + insertedText.length;
                        {el}.setSelectionRange(caret, caret);
                    }} else {{
                        nativeInputValueSetter.call({el}, currentValue + insertedText);
                        edited = {el}.value !== currentValue;
                    }}
                    if (edited) {{
                        wdioRecordPendingChange({el}, currentValue);
                        {el}.dispatchEvent(new InputEvent('input', {{
                            bubbles: true,
                            composed: true,
                            cancelable: true,
                            inputType: 'insertText',
                            data: insertedText
                        }}));
                    }}
                }} else if ({el}.isContentEditable) {{
                    document.execCommand('insertText', false, insertedText);
                }}"
  )
}

/// One segment of an element send-keys request: a run of printable text, or a single special key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum KeySegment {
  Text(String),
  Special(String),
}

/// Split send-keys text into printable runs and individual special keys, preserving order.
pub fn segment_send_keys(text: &str) -> Vec<KeySegment> {
  let mut segments = Vec::new();
  let mut run = String::new();
  for ch in text.chars() {
    let key = ch.to_string();
    if is_skipped_key(&key) {
      continue;
    }
    if map_special_key(&key).is_some() {
      if !run.is_empty() {
        segments.push(KeySegment::Text(std::mem::take(&mut run)));
      }
      segments.push(KeySegment::Special(key));
    } else {
      run.push(ch);
    }
  }
  if !run.is_empty() {
    segments.push(KeySegment::Text(run));
  }
  segments
}

/// The modifier keys held down. Each key is tracked on its own, so releasing right Control leaves
/// Control set while left Control is still held.
#[derive(Debug, Clone, Default)]
pub struct HeldModifiers {
  keys: BTreeSet<String>,
}

impl HeldModifiers {
  /// The modifiers among `keys`, e.g. a session's keys still pressed from earlier actions.
  pub fn from_keys<'a>(keys: impl IntoIterator<Item = &'a String>) -> Self {
    let mut held = Self::default();
    for key in keys {
      held.press(key);
    }
    held
  }

  /// Record a key press; returns whether it newly held a modifier.
  pub fn press(&mut self, key: &str) -> bool {
    is_modifier_key(key) && self.keys.insert(key.to_string())
  }

  /// Record a key release; returns whether it released a held modifier.
  pub fn release(&mut self, key: &str) -> bool {
    self.keys.remove(key)
  }

  /// The modifier flags for the keys still held.
  pub fn state(&self) -> ModifierState {
    let mut state = ModifierState::default();
    for key in &self.keys {
      match map_special_key(key) {
        Some(("Control", _, _)) => state.ctrl = true,
        Some(("Shift", _, _)) => state.shift = true,
        Some(("Alt", _, _)) => state.alt = true,
        Some(("Meta", _, _)) => state.meta = true,
        _ => {}
      }
    }
    state
  }

  /// The held modifier keys in code-point order.
  pub fn keys(&self) -> Vec<String> {
    self.keys.iter().cloned().collect()
  }
}

/// One step of an element send-keys request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SendKeysStep {
  /// Printable text inserted into the element.
  Text(String),
  /// A key event for the focused element, dispatched as the actions path dispatches it.
  Key { value: String, is_down: bool, modifiers: ModifierState },
}

/// Send-keys text as ordered steps: a modifier stays held until it's pressed again, the null key or
/// the end, text typed under Shift alone goes in shifted, and text typed under Control, Alt or Meta
/// is pressed key by key as shortcuts.
pub fn plan_send_keys(text: &str) -> Vec<SendKeysStep> {
  let mut steps = Vec::new();
  let mut held = HeldModifiers::default();

  for segment in segment_send_keys(text) {
    let modifiers = held.state();
    match segment {
      KeySegment::Text(run) if modifiers.ctrl || modifiers.alt || modifiers.meta => {
        for ch in run.chars() {
          push_key_press(&mut steps, &ch.to_string(), modifiers);
        }
      }
      KeySegment::Text(run) if modifiers.shift => push_text(&mut steps, &shift_text(&run)),
      KeySegment::Text(run) => push_text(&mut steps, &run),
      KeySegment::Special(key) if key == NULL_KEY => {
        release_held_modifiers(&mut steps, &mut held);
      }
      KeySegment::Special(key) if is_modifier_key(&key) => {
        let is_down = held.press(&key);
        if !is_down {
          held.release(&key);
        }
        steps.push(SendKeysStep::Key { value: key, is_down, modifiers: held.state() });
      }
      KeySegment::Special(key) => push_key_press(&mut steps, &key, modifiers),
    }
  }
  release_held_modifiers(&mut steps, &mut held);
  steps
}

/// The text a plan types, without its key presses: what a non-typeable form control's value is set to.
pub fn typed_text(steps: &[SendKeysStep]) -> String {
  steps
    .iter()
    .filter_map(|step| match step {
      SendKeysStep::Text(run) => Some(run.as_str()),
      SendKeysStep::Key { .. } => None,
    })
    .collect()
}

fn push_text(steps: &mut Vec<SendKeysStep>, run: &str) {
  if let Some(SendKeysStep::Text(last)) = steps.last_mut() {
    last.push_str(run);
  } else {
    steps.push(SendKeysStep::Text(run.to_string()));
  }
}

fn push_key_press(steps: &mut Vec<SendKeysStep>, value: &str, modifiers: ModifierState) {
  for is_down in [true, false] {
    steps.push(SendKeysStep::Key { value: value.to_string(), is_down, modifiers });
  }
}

/// Key-up every held modifier in code-point order, as the spec's "clear the modifier key state"
/// releases them. Each key-up carries the flags left after its own release.
fn release_held_modifiers(steps: &mut Vec<SendKeysStep>, held: &mut HeldModifiers) {
  for key in held.keys() {
    held.release(&key);
    steps.push(SendKeysStep::Key { value: key, is_down: false, modifiers: held.state() });
  }
}

/// The text to type when a plan presses no keys, so the whole request fits in one script.
pub fn plain_text(steps: &[SendKeysStep]) -> Option<&str> {
  match steps {
    [] => Some(""),
    [SendKeysStep::Text(text)] => Some(text),
    _ => None,
  }
}

/// Page-side helpers for focus moves and form events, installed once per page as one global.
pub const ELEMENT_EVENTS_JS: &str = include_str!("element-events.js");

const ELEMENT_EVENTS_GLOBAL: &str = "__wdio_element_events";

/// What a script that calls the helpers returns, rather than throws, when the page hasn't installed
/// them: `WebView2` reports a thrown exception as `null`.
pub const ELEMENT_EVENTS_MISSING: &str = "__wdio_element_events_missing__";

fn is_identifier_char(c: char) -> bool {
  c.is_ascii_alphanumeric() || c == '_' || c == '$'
}

/// The names `element-events.js` declares with `function` or `const` at the start of a line.
fn element_events_names() -> &'static [&'static str] {
  static NAMES: OnceLock<Vec<&'static str>> = OnceLock::new();
  NAMES.get_or_init(|| {
    ELEMENT_EVENTS_JS
      .lines()
      .filter_map(|line| line.strip_prefix("function ").or_else(|| line.strip_prefix("const ")))
      .map(|rest| &rest[..rest.find(|c: char| !is_identifier_char(c)).unwrap_or(rest.len())])
      .collect()
  })
}

/// Whether `js` contains `name` as a whole identifier.
fn mentions(js: &str, name: &str) -> bool {
  js.match_indices(name).any(|(at, _)| {
    !js[..at].ends_with(is_identifier_char)
      && !js[at + name.len()..].starts_with(is_identifier_char)
  })
}

/// `body` as a script that takes the helpers it calls from the page, or returns
/// [`ELEMENT_EVENTS_MISSING`] before doing anything if the page has none.
pub fn element_events_script(body: &str) -> String {
  let names: Vec<&str> =
    element_events_names().iter().copied().filter(|name| mentions(body, name)).collect();
  let prelude = if names.is_empty() {
    String::new()
  } else {
    format!(
      r"if (!window.{ELEMENT_EVENTS_GLOBAL}) {{
                    return '{ELEMENT_EVENTS_MISSING}';
                }}
                const {{ {} }} = window.{ELEMENT_EVENTS_GLOBAL};
                ",
      names.join(", ")
    )
  };
  format!(
    r"(function() {{
                {prelude}{body}
            }})()"
  )
}

/// JS installing the helpers in the page, unless they're there already.
pub fn install_element_events_js() -> &'static str {
  static SCRIPT: OnceLock<String> = OnceLock::new();
  SCRIPT.get_or_init(|| {
    let names = element_events_names().join(", ");
    format!(
      r"(function() {{
                if (!window.{ELEMENT_EVENTS_GLOBAL}) {{
                    window.{ELEMENT_EVENTS_GLOBAL} = (function() {{
{ELEMENT_EVENTS_JS}
                        return {{ {names} }};
                    }})();
                }}
                return true;
            }})()"
    )
  })
}

/// The script after the line taking the helpers from the page.
#[cfg(test)]
pub(crate) fn after_helpers(script: &str) -> &str {
  let taken = format!("}} = window.{ELEMENT_EVENTS_GLOBAL};");
  &script[script.find(&taken).unwrap() + taken.len()..]
}

/// The helpers a script takes from the page.
#[cfg(test)]
pub(crate) fn helpers_taken(script: &str) -> Vec<&str> {
  let Some(end) = script.find(&format!(" }} = window.{ELEMENT_EVENTS_GLOBAL};")) else {
    return Vec::new();
  };
  let start = script[..end].rfind("const { ").unwrap() + "const { ".len();
  script[start..end].split(", ").collect()
}

/// JS starting send keys: sets a value control's value to `typed`, or focuses the element once,
/// and types `plain` if given. Returns `{ status }` and never throws.
pub fn build_send_keys_start_script(js_var: &str, typed: &str, plain: Option<&str>) -> String {
  let active_element = deep_active_element_js("activeEl");
  let receiver_editable = is_editable_text_field_js("receiver");
  let typed = js_string(typed);
  let finish = match plain {
    None => "return { status: 'focused' };".to_string(),
    Some(text) => {
      let insert_text =
        if text.is_empty() { String::new() } else { insert_text_js("receiver", &js_string(text)) };
      format!(
        r"{insert_text}
                return {{ status: 'done' }};"
      )
    }
  };
  element_events_script(&format!(
    r"var el = window.{js_var};
                if (!el || !el.isConnected) {{
                    return {{ status: 'stale' }};
                }}
                if (el.tagName === 'INPUT' && el.type === 'file') {{
                    return {{ status: 'file' }};
                }}
                var valueControlStatus = wdioSetValueControl(el, {typed});
                if (valueControlStatus) {{
                    return {{ status: valueControlStatus }};
                }}
                {active_element}
                var wasFocused = activeEl === el;
                // Text inside a contenteditable is focused through its editing host.
                var focusTarget = el;
                while (focusTarget.isContentEditable && focusTarget.parentElement
                    && focusTarget.parentElement.isContentEditable) {{
                    focusTarget = focusTarget.parentElement;
                }}
                wdioCaretToEnd(el);
                focusTarget.focus();
                if (!wasFocused && el.isContentEditable) {{
                    try {{
                        var range = document.createRange();
                        range.selectNodeContents(el);
                        range.collapse(false);
                        var selection = window.getSelection();
                        selection.removeAllRanges();
                        selection.addRange(range);
                    }} catch (e) {{}}
                }}
                {active_element}
                // The body, focus-delegating hosts and an editing host holding the element count as focus.
                var focused = el === document.body || el === document.documentElement || activeEl === focusTarget
                    || wdioContains(el, activeEl);
                if (!focused) {{
                    return {{ status: 'unfocused' }};
                }}
                var receiver = activeEl;
                if ({receiver_editable}) {{
                    // A field that focus was delegated to is only known now, so its caret moves after focus.
                    if (receiver !== el) {{
                        wdioCaretToEnd(receiver);
                    }}
                }}
                {finish}"
  ))
}

/// JS inserting a printable run at the focused element's selection, as typing does, so text follows
/// focus when a key moves it. The field the text goes into fires `change` when focus leaves it.
pub fn build_insert_run_script(run: &str) -> String {
  let active_element = deep_active_element_js("activeEl");
  let insert_text = insert_text_js("activeEl", &js_string(run));
  element_events_script(&format!(
    r"{active_element}
                {insert_text}
                return true;"
  ))
}

/// `Input.dispatchKeyEvent` parameters. Windows sends keys through WebView2's DevTools protocol
/// because those arrive trusted, so Blink's trusted-input gates (a `<dialog>`'s Escape) accept them.
#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CdpKeyEvent {
  pub event_type: &'static str,
  pub key: String,
  pub code: String,
  /// Also sent as `nativeVirtualKeyCode`.
  pub windows_virtual_key_code: u32,
  /// CDP modifier bitmask (Alt=1, Ctrl=2, Meta=4, Shift=8).
  pub modifiers: u32,
  /// The character the key types; the renderer inserts one only when this is set.
  pub text: Option<String>,
}

#[cfg(any(target_os = "windows", test))]
impl CdpKeyEvent {
  /// Serialize to the JSON parameters object for `Input.dispatchKeyEvent`.
  pub fn to_params_json(&self) -> String {
    let mut params = serde_json::json!({
        "type": self.event_type,
        "key": self.key,
        "code": self.code,
        "windowsVirtualKeyCode": self.windows_virtual_key_code,
        "nativeVirtualKeyCode": self.windows_virtual_key_code,
        "modifiers": self.modifiers,
    });
    if let Some(text) = &self.text {
      params["text"] = serde_json::Value::String(text.clone());
      params["unmodifiedText"] = serde_json::Value::String(text.clone());
    }
    params.to_string()
  }
}

/// CDP modifier bitmask for the current modifier state.
#[cfg(any(target_os = "windows", test))]
pub fn cdp_modifiers(modifiers: &ModifierState) -> u32 {
  let mut bits = 0;
  if modifiers.alt {
    bits |= 1;
  }
  if modifiers.ctrl {
    bits |= 2;
  }
  if modifiers.meta {
    bits |= 4;
  }
  if modifiers.shift {
    bits |= 8;
  }
  bits
}

/// Resolve a WebDriver key value and modifier state into `Input.dispatchKeyEvent` parameters.
#[cfg(any(target_os = "windows", test))]
pub fn to_cdp_key_event(key: &str, is_down: bool, modifiers: &ModifierState) -> CdpKeyEvent {
  let event_type = if is_down { "keyDown" } else { "keyUp" };
  // Under a Ctrl, Alt or Meta chord a key is a shortcut, not typing; Shift still types.
  let types_text = is_down && !modifiers.ctrl && !modifiers.alt && !modifiers.meta;

  if let Some((js_key, js_code, key_code)) = map_special_key(key) {
    let text = match js_key {
      "Enter" if is_down => Some("\r".to_string()),
      _ if types_text && is_printable_key(js_key) => Some(js_key.to_string()),
      _ => None,
    };
    CdpKeyEvent {
      event_type,
      key: js_key.to_string(),
      code: js_code.to_string(),
      windows_virtual_key_code: key_code,
      modifiers: cdp_modifiers(modifiers),
      text,
    }
  } else {
    let (code, key_code, shifted) = regular_key(key);
    let modifiers = ModifierState { shift: modifiers.shift || shifted, ..*modifiers };
    CdpKeyEvent {
      event_type,
      key: key.to_string(),
      code,
      windows_virtual_key_code: key_code,
      modifiers: cdp_modifiers(&modifiers),
      text: types_text.then(|| key.to_string()),
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  const ESCAPE: &str = "\u{E00C}";
  const ENTER: &str = "\u{E007}";
  const BACKSPACE: &str = "\u{E003}";
  const TAB: &str = "\u{E004}";
  const PAGE_DOWN: &str = "\u{E00F}";
  const ARROW_DOWN: &str = "\u{E015}";
  const SHIFT: &str = "\u{E008}";
  const CONTROL: &str = "\u{E009}";
  const CONTROL_RIGHT: &str = "\u{E051}";
  const ALT: &str = "\u{E00A}";

  fn special_key_range() -> impl Iterator<Item = char> {
    '\u{E000}'..='\u{E05D}'
  }

  fn mods(ctrl: bool, shift: bool, alt: bool, meta: bool) -> ModifierState {
    ModifierState { ctrl, shift, alt, meta }
  }

  fn key(value: &str, is_down: bool, modifiers: ModifierState) -> SendKeysStep {
    SendKeysStep::Key { value: value.to_string(), is_down, modifiers }
  }

  fn text(run: &str) -> SendKeysStep {
    SendKeysStep::Text(run.to_string())
  }

  #[test]
  fn every_special_key_code_point_maps() {
    for ch in special_key_range() {
      assert!(map_special_key(&ch.to_string()).is_some(), "U+{:04X} has no mapping", ch as u32);
    }
  }

  #[test]
  fn no_mapping_leaks_a_private_use_character() {
    for ch in special_key_range() {
      let (key, code, _) = map_special_key(&ch.to_string()).unwrap();
      assert!(
        !key.chars().chain(code.chars()).any(|c| ('\u{E000}'..='\u{E05D}').contains(&c)),
        "U+{:04X} maps to a private-use value",
        ch as u32
      );
    }
  }

  #[test]
  fn map_special_key_maps_the_reported_navigation_keys() {
    assert_eq!(map_special_key("\u{E00E}"), Some(("PageUp", "PageUp", 33)));
    assert_eq!(map_special_key(PAGE_DOWN), Some(("PageDown", "PageDown", 34)));
    assert_eq!(map_special_key("\u{E010}"), Some(("End", "End", 35)));
    assert_eq!(map_special_key("\u{E011}"), Some(("Home", "Home", 36)));
    assert_eq!(map_special_key("\u{E016}"), Some(("Insert", "Insert", 45)));
  }

  #[test]
  fn map_special_key_keeps_the_existing_entries() {
    assert_eq!(map_special_key(ESCAPE), Some(("Escape", "Escape", 27)));
    assert_eq!(map_special_key(ENTER), Some(("Enter", "Enter", 13)));
    assert_eq!(map_special_key("\u{E006}"), Some(("Enter", "NumpadEnter", 13)));
    assert_eq!(map_special_key("\u{E00D}"), Some((" ", "Space", 32)));
    assert_eq!(map_special_key(ARROW_DOWN), Some(("ArrowDown", "ArrowDown", 40)));
    assert_eq!(map_special_key("\u{E03C}"), Some(("F12", "F12", 123)));
    assert_eq!(map_special_key(CONTROL), Some(("Control", "ControlLeft", 17)));
  }

  #[test]
  fn map_special_key_maps_numpad_and_right_hand_keys() {
    assert_eq!(map_special_key("\u{E01A}"), Some(("0", "Numpad0", 96)));
    assert_eq!(map_special_key("\u{E023}"), Some(("9", "Numpad9", 105)));
    assert_eq!(map_special_key("\u{E029}"), Some(("/", "NumpadDivide", 111)));
    assert_eq!(map_special_key("\u{E019}"), Some(("=", "NumpadEqual", 187)));
    assert_eq!(map_special_key("\u{E018}"), Some((";", "Semicolon", 186)));
    assert_eq!(map_special_key("\u{E050}"), Some(("Shift", "ShiftRight", 16)));
    assert_eq!(map_special_key("\u{E053}"), Some(("Meta", "MetaRight", 92)));
    assert_eq!(map_special_key("\u{E054}"), Some(("PageUp", "Numpad9", 33)));
    assert_eq!(map_special_key("\u{E05D}"), Some(("Delete", "NumpadDecimal", 46)));
  }

  #[test]
  fn map_special_key_maps_the_remaining_named_keys() {
    assert_eq!(map_special_key(NULL_KEY), Some(("Unidentified", "", 0)));
    assert_eq!(map_special_key("\u{E001}"), Some(("Cancel", "", 3)));
    assert_eq!(map_special_key("\u{E002}"), Some(("Help", "Help", 47)));
    assert_eq!(map_special_key("\u{E005}"), Some(("Clear", "", 12)));
    assert_eq!(map_special_key("\u{E00B}"), Some(("Pause", "Pause", 19)));
    assert_eq!(map_special_key("\u{E040}"), Some(("ZenkakuHankaku", "", 0)));
  }

  #[test]
  fn unassigned_code_points_map_to_unidentified() {
    for unassigned in ["\u{E02A}", "\u{E030}", "\u{E03E}", "\u{E041}", "\u{E04F}"] {
      assert_eq!(map_special_key(unassigned), Some(("Unidentified", "", 0)));
    }
  }

  #[test]
  fn map_special_key_rejects_everything_outside_the_range() {
    assert_eq!(map_special_key("a"), None);
    assert_eq!(map_special_key("5"), None);
    assert_eq!(map_special_key(""), None);
    assert_eq!(map_special_key("\u{D7FF}"), None);
    assert_eq!(map_special_key("\u{E05E}"), None);
    assert_eq!(map_special_key("\u{F8FF}"), None);
    assert_eq!(map_special_key(&format!("{PAGE_DOWN}{PAGE_DOWN}")), None);
  }

  #[test]
  fn printable_special_keys_are_single_characters() {
    let printable: Vec<char> = special_key_range()
      .filter(|ch| is_printable_key(map_special_key(&ch.to_string()).unwrap().0))
      .collect();
    let expected: Vec<char> = std::iter::once('\u{E00D}').chain('\u{E018}'..='\u{E029}').collect();
    assert_eq!(printable, expected);
  }

  #[test]
  fn is_modifier_key_covers_both_hands() {
    for modifier in
      [SHIFT, CONTROL, ALT, "\u{E03D}", "\u{E050}", "\u{E051}", "\u{E052}", "\u{E053}"]
    {
      assert!(is_modifier_key(modifier));
    }
    assert!(!is_modifier_key(ENTER));
    assert!(!is_modifier_key("a"));
  }

  #[test]
  fn regular_keys_send_their_us_keyboard_key() {
    for (key, (code, key_code, shifted)) in [
      ("a", ("KeyA", 65, false)),
      ("A", ("KeyA", 65, true)),
      ("p", ("KeyP", 80, false)),
      ("z", ("KeyZ", 90, false)),
      ("0", ("Digit0", 48, false)),
      ("5", ("Digit5", 53, false)),
      ("%", ("Digit5", 53, true)),
      ("!", ("Digit1", 49, true)),
      (")", ("Digit0", 48, true)),
      (" ", ("Space", 32, false)),
      (";", ("Semicolon", 186, false)),
      (":", ("Semicolon", 186, true)),
      ("=", ("Equal", 187, false)),
      ("+", ("Equal", 187, true)),
      (",", ("Comma", 188, false)),
      ("-", ("Minus", 189, false)),
      (".", ("Period", 190, false)),
      ("/", ("Slash", 191, false)),
      ("?", ("Slash", 191, true)),
      ("`", ("Backquote", 192, false)),
      ("~", ("Backquote", 192, true)),
      ("[", ("BracketLeft", 219, false)),
      ("\\", ("Backslash", 220, false)),
      ("]", ("BracketRight", 221, false)),
      ("'", ("Quote", 222, false)),
      ("\"", ("Quote", 222, true)),
      ("é", ("", 0, false)),
      ("ab", ("", 0, false)),
    ] {
      assert_eq!(regular_key(key), (code.to_string(), key_code, shifted), "{key:?}");
    }
  }

  #[test]
  fn shift_text_types_what_a_us_keyboard_types_with_shift() {
    assert_eq!(shift_text("abcxyz"), "ABCXYZ");
    assert_eq!(shift_text("0123456789"), ")!@#$%^&*(");
    assert_eq!(shift_text("-=[]\\;',./`"), "_+{}|:\"<>?~");
    assert_eq!(shift_text("A!:~"), "A!:~");
    assert_eq!(shift_text(" \té"), " \té");
  }

  #[test]
  fn every_unshifted_us_key_shifts_to_a_character_on_the_same_key() {
    for ch in ' '..='~' {
      let (code, key_code, shifted) = regular_key(&ch.to_string());
      if shifted || code == "Space" {
        assert_eq!(shifted_char(ch), ch, "{ch:?}");
        continue;
      }
      let shifted_ch = shifted_char(ch);
      assert_ne!(shifted_ch, ch, "{ch:?} has no shifted character");
      assert_eq!(regular_key(&shifted_ch.to_string()), (code, key_code, true), "{ch:?}");
    }
  }

  #[test]
  fn key_actions_send_the_shifted_character_while_shift_is_held() {
    let mut held = HeldModifiers::default();
    held.press(SHIFT);
    for (key, (shifted, code, key_code)) in
      [("a", ("A", "KeyA", 65)), ("1", ("!", "Digit1", 49)), (";", (":", "Semicolon", 186))]
    {
      let down = build_regular_key_script(key, true, &held.state());
      assert!(down.contains(&format!("key: {}", js_string(shifted))), "{down}");
      assert!(down.contains(&format!("code: \"{code}\"")), "{down}");
      assert!(down.contains(&format!("keyCode: {key_code}")), "{down}");
      assert!(down.contains("shiftKey: true"), "{down}");
      assert!(down.contains(&format!("var insertedText = {}", js_string(shifted))), "{down}");
    }
    held.release(SHIFT);
    let up = build_regular_key_script("a", false, &held.state());
    assert!(up.contains("key: \"a\"") && up.contains("shiftKey: false"), "{up}");
  }

  #[test]
  fn shift_keeps_control_shortcuts_and_shifts_only_main_keyboard_keys() {
    let ctrl_shift = mods(true, true, false, false);
    let select_all = build_regular_key_script("a", true, &ctrl_shift);
    assert!(select_all.contains("key: \"A\"") && select_all.contains("activeEl.select()"));

    let shift = mods(false, true, false, false);
    for (key, code, key_code, shifted) in
      [(";", "Semicolon", 186, ":"), ("=", "NumpadEqual", 187, "+")]
    {
      let script = build_printable_key_script(key, code, key_code, true, &shift);
      assert!(script.contains(&format!("key: {}", js_string(shifted))), "{script}");
      assert!(script.contains(&format!("var insertedText = {}", js_string(shifted))), "{script}");
    }
    for (key, code, key_code) in [("5", "Numpad5", 101), (" ", "Space", 32), ("e\u{301}", "", 0)] {
      let script = build_printable_key_script(key, code, key_code, true, &shift);
      assert!(script.contains(&format!("key: {}", js_string(key))), "{script}");
      assert!(script.contains(&format!("var insertedText = {}", js_string(key))), "{script}");
    }
  }

  #[test]
  fn send_keys_types_shifted_text_until_shift_is_released() {
    let none = ModifierState::default();
    let shift = mods(false, true, false, false);
    let steps = plan_send_keys(&format!("{SHIFT}a1;{NULL_KEY}a1;"));
    assert_eq!(
      steps,
      vec![key(SHIFT, true, shift), text("A!:"), key(SHIFT, false, none), text("a1;")]
    );
    assert_eq!(typed_text(&steps), "A!:a1;");

    let ctrl_shift = mods(true, true, false, false);
    assert_eq!(
      plan_send_keys(&format!("{SHIFT}{CONTROL}a"))[2..4],
      [key("a", true, ctrl_shift), key("a", false, ctrl_shift)]
    );
  }

  #[test]
  fn control_characters_press_the_keys_chromedriver_sends() {
    assert_eq!(map_special_key("\n"), map_special_key(ENTER));
    assert_eq!(map_special_key("\u{8}"), map_special_key(BACKSPACE));
    assert!(is_skipped_key("\r") && map_special_key("\r").is_none());
    assert_eq!(map_special_key("\t"), map_special_key(TAB));
    let none = mods(false, false, false, false);
    assert_eq!(
      plan_send_keys("a\r\nb\u{8}\tc"),
      vec![
        text("a"),
        key("\n", true, none),
        key("\n", false, none),
        text("b"),
        key("\u{8}", true, none),
        key("\u{8}", false, none),
        key("\t", true, none),
        key("\t", false, none),
        text("c"),
      ]
    );
  }

  #[test]
  fn letters_dont_share_numpad_or_function_key_codes() {
    let special_codes: Vec<u32> = special_key_range()
      .filter_map(|ch| map_special_key(&ch.to_string()))
      .map(|(_, _, key_code)| key_code)
      .collect();
    for ch in ('a'..='z').chain('A'..='Z') {
      let (_, key_code, _) = regular_key(&ch.to_string());
      assert!(
        !special_codes.contains(&key_code),
        "{ch} shares keyCode {key_code} with a special key"
      );
    }
  }

  #[test]
  fn build_special_key_script_dispatches_keyboard_event() {
    let none = ModifierState::default();
    let script = build_special_key_script("PageDown", "PageDown", 34, true, &none);
    assert!(script.contains("new KeyboardEvent('keydown'"));
    assert!(script.contains("key: \"PageDown\""));
    assert!(script.contains("keyCode: 34"));
    assert!(script.contains("shiftKey: false"));
    assert_eq!(script.matches("new KeyboardEvent(").count(), 1);

    let up = build_special_key_script("PageDown", "PageDown", 34, false, &none);
    assert!(up.contains("new KeyboardEvent('keyup'"));
  }

  #[test]
  fn build_special_key_script_carries_held_modifiers_on_every_event() {
    let shift = mods(false, true, false, false);
    let ctrl_alt_meta = mods(true, false, true, true);
    for script in [
      build_special_key_script("Enter", "Enter", 13, true, &shift),
      build_special_key_script("Enter", "Enter", 13, false, &shift),
      build_special_key_script("Backspace", "Backspace", 8, true, &shift),
      build_special_key_script("ArrowDown", "ArrowDown", 40, true, &shift),
    ] {
      assert!(script.contains("shiftKey: true"), "{script}");
      assert!(script.contains("ctrlKey: false"), "{script}");
    }
    let chord = build_special_key_script("Home", "Home", 36, true, &ctrl_alt_meta);
    assert!(chord.contains("ctrlKey: true"));
    assert!(chord.contains("altKey: true"));
    assert!(chord.contains("metaKey: true"));
    assert!(chord.contains("shiftKey: false"));
  }

  #[test]
  fn build_regular_key_script_carries_modifiers_and_value_mutation() {
    let script = build_regular_key_script("a", true, &mods(false, false, false, false));
    assert!(script.contains("key: \"a\""));
    assert!(script.contains("code: \"KeyA\""));
    assert!(script.contains("keyCode: 65"));
    assert!(script.contains("shiftKey: false"));
    let capital = build_regular_key_script("A", true, &mods(false, false, false, false));
    assert!(capital.contains("keyCode: 65") && capital.contains("shiftKey: true"));
    assert!(script.contains("inputType: 'insertText'"));

    let select_all = build_regular_key_script("a", true, &mods(true, false, false, false));
    assert!(select_all.contains("activeEl.select()"));
    assert!(!select_all.contains("insertedText"));
  }

  #[test]
  fn build_printable_key_script_uses_the_given_key_code() {
    let script =
      build_printable_key_script("5", "Numpad5", 101, true, &mods(false, false, false, false));
    assert!(script.contains("key: \"5\""));
    assert!(script.contains("code: \"Numpad5\""));
    assert!(script.contains("keyCode: 101"));
    assert!(script.contains("var insertedText = \"5\""));
  }

  #[test]
  fn build_printable_key_script_types_into_contenteditable() {
    let script =
      build_printable_key_script(" ", "Space", 32, true, &mods(false, false, false, false));
    assert!(script.contains("activeEl.isContentEditable"));
    assert!(script.contains("document.execCommand('insertText', false, insertedText)"));
  }

  #[test]
  fn typed_text_replaces_the_selection() {
    let none = mods(false, false, false, false);
    for script in
      [build_printable_key_script("5", "Numpad5", 101, true, &none), build_insert_run_script("new")]
    {
      assert!(script
        .contains("currentValue.slice(0, selStart) + insertedText + currentValue.slice(selEnd)"));
      assert!(script.contains("setSelectionRange(caret, caret)"));
    }
  }

  #[test]
  fn only_text_fields_and_editors_take_typed_text() {
    let field = is_text_field_js("el");
    assert!(field.contains("el.tagName === 'TEXTAREA'"));
    assert!(field.contains("el.tagName === 'INPUT' && WDIO_TEXT_FIELD_TYPES.includes(el.type)"));
    let insert = insert_text_js("activeEl", &js_string("x"));
    assert!(insert.contains(&format!("if ({})", is_editable_text_field_js("activeEl"))));
    let script = build_insert_run_script("x");
    assert!(script.contains(&insert));
    assert!(is_editable_text_field_js("el").contains(&field));
    assert!(!script.contains("el.tagName === 'INPUT' || el.tagName === 'TEXTAREA'"));
  }

  #[test]
  fn js_string_escapes_line_breaks_and_quotes() {
    let text = "a'\"\\\n";
    let literal = js_string(text);
    assert!(literal.starts_with('"') && literal.ends_with('"'));
    assert!(!literal.contains('\n'));
    assert_eq!(serde_json::from_str::<String>(&literal).unwrap(), text);
  }

  #[test]
  fn key_text_is_spliced_as_escaped_literals() {
    let none = mods(false, false, false, false);
    for key in ["\"", "\\"] {
      let script = build_regular_key_script(key, true, &none);
      assert!(script.contains(&format!("key: {}", js_string(key))), "{key}");
      assert!(script.contains(&format!("var insertedText = {}", js_string(key))), "{key}");
    }
    let run = build_insert_run_script("a`$\\b\n'");
    assert!(run.contains(&format!("var insertedText = {}", js_string("a`$\\b\n'"))));
  }

  #[test]
  fn key_scripts_target_the_deep_active_element() {
    let none = mods(false, false, false, false);
    for script in [
      build_special_key_script("Escape", "Escape", 27, true, &none),
      build_insert_run_script("x"),
      build_send_keys_start_script("v", "", None),
    ] {
      assert!(script.contains("activeEl.shadowRoot.activeElement"), "{script}");
    }
    for script in [
      build_special_key_script("Enter", "Enter", 13, true, &none),
      build_printable_key_script(" ", "Space", 32, true, &none),
    ] {
      let body = after_helpers(&script).trim_start();
      assert!(body.starts_with("var activeEl = wdioDeepActiveElement();"), "{script}");
    }
  }

  #[test]
  fn default_actions_wait_for_an_uncanceled_keydown() {
    let none = mods(false, false, false, false);
    let ctrl = mods(true, false, false, false);
    let dispatch = "var canceled = !activeEl.dispatchEvent(keyEvent);";
    let guard = "if (canceled) {";
    for (script, side_effect) in [
      (build_printable_key_script(" ", "Space", 32, true, &none), "var insertedText"),
      (build_regular_key_script("x", true, &none), "var insertedText"),
      (build_regular_key_script("a", true, &ctrl), "activeEl.select()"),
      (
        build_special_key_script("Backspace", "Backspace", 8, true, &none),
        "nativeInputValueSetter",
      ),
      (build_special_key_script("Delete", "Delete", 46, true, &none), "nativeInputValueSetter"),
      (build_special_key_script("ArrowDown", "ArrowDown", 40, true, &none), "nextRadio.checked"),
    ] {
      let dispatch_at = script.find(dispatch).unwrap_or_else(|| panic!("no dispatch in {script}"));
      let guard_at = script.find(guard).unwrap_or_else(|| panic!("no guard in {script}"));
      let effect_at = script.find(side_effect).unwrap();
      assert!(dispatch_at < guard_at, "the guard comes before the dispatch in {script}");
      assert!(guard_at < effect_at, "{side_effect} runs before the guard in {script}");
      assert_eq!(script.matches("dispatchEvent(keyEvent)").count(), 1, "{script}");
    }
  }

  #[test]
  fn enter_breaks_lines_in_textareas_and_editors_only() {
    let none = mods(false, false, false, false);
    let shift = mods(false, true, false, false);
    let enter = build_special_key_script("Enter", "Enter", 13, true, &none);
    assert!(enter.contains("if (activeEl.tagName === 'TEXTAREA')"));
    assert!(enter.contains(&format!("var insertedText = {}", js_string("\n"))));
    assert!(enter.contains("document.execCommand('insertParagraph', false, null)"));
    let shift_enter = build_special_key_script("Enter", "Enter", 13, true, &shift);
    assert!(shift_enter.contains("document.execCommand('insertLineBreak', false, null)"));
    let enter_up = build_special_key_script("Enter", "Enter", 13, false, &none);
    assert!(!enter_up.contains("insertedText"));
    for chord in [
      mods(true, false, false, false),
      mods(false, false, true, false),
      mods(false, false, false, true),
    ] {
      let script = build_special_key_script("Enter", "Enter", 13, true, &chord);
      assert!(!script.contains("insertedText") && !script.contains("insertParagraph"));
    }
  }

  #[test]
  fn delete_keys_edit_text_fields_at_the_end_without_a_selection_api() {
    let none = mods(false, false, false, false);
    let backspace = build_special_key_script("Backspace", "Backspace", 8, true, &none);
    assert!(backspace.contains(&format!("if ({})", is_editable_text_field_js("activeEl"))));
    let fallback = backspace.find("if (!hasSelectionApi) {").unwrap();
    let to_end = backspace.find("selStart = selEnd = currentValue.length;").unwrap();
    assert!(fallback < to_end);
    assert!(after_helpers(&backspace).contains("deleteContentBackward"));
    let delete = build_special_key_script("Delete", "Delete", 46, true, &none);
    assert!(delete.contains("deleteContentForward"));
  }

  #[test]
  fn radio_navigation_escapes_the_group_name() {
    let script = build_special_key_script(
      "ArrowDown",
      "ArrowDown",
      40,
      true,
      &mods(false, false, false, false),
    );
    assert!(script.contains("CSS.escape(keydownTarget.name)"));
    assert!(script.contains("keydownTarget.getRootNode().querySelectorAll("));
  }

  #[test]
  fn segment_send_keys_splits_text_and_special_keys() {
    assert_eq!(segment_send_keys("hello"), vec![KeySegment::Text("hello".into())]);
    assert_eq!(segment_send_keys(""), vec![]);
    assert_eq!(segment_send_keys(ESCAPE), vec![KeySegment::Special(ESCAPE.into())]);

    assert_eq!(
      segment_send_keys(&format!("hi{ENTER}")),
      vec![KeySegment::Text("hi".into()), KeySegment::Special(ENTER.into())]
    );

    assert_eq!(
      segment_send_keys(&format!("a{ARROW_DOWN}bc")),
      vec![
        KeySegment::Text("a".into()),
        KeySegment::Special(ARROW_DOWN.into()),
        KeySegment::Text("bc".into()),
      ]
    );

    assert_eq!(
      segment_send_keys(&format!("{ESCAPE}{ENTER}")),
      vec![KeySegment::Special(ESCAPE.into()), KeySegment::Special(ENTER.into())]
    );
  }

  #[test]
  fn segment_send_keys_never_leaves_a_special_key_in_text() {
    let everything: String = special_key_range().flat_map(|ch| ['x', ch]).collect();
    for segment in segment_send_keys(&everything) {
      if let KeySegment::Text(run) = segment {
        assert_eq!(run, "x");
      }
    }
  }

  #[test]
  fn plan_send_keys_types_plain_text_in_one_step() {
    assert_eq!(plan_send_keys("hello"), vec![text("hello")]);
    assert_eq!(plan_send_keys(""), vec![]);
  }

  #[test]
  fn plan_send_keys_drops_null_keys() {
    assert_eq!(plan_send_keys(&format!("a{NULL_KEY}b")), vec![text("ab")]);
    assert_eq!(plan_send_keys(NULL_KEY), vec![]);
  }

  #[test]
  fn held_modifiers_start_from_keys_still_pressed() {
    let pressed = vec![SHIFT.to_string(), "a".to_string(), CONTROL_RIGHT.to_string()];
    let held = HeldModifiers::from_keys(&pressed);
    assert_eq!(held.state(), mods(true, true, false, false));
    assert_eq!(held.keys(), vec![SHIFT, CONTROL_RIGHT]);
  }

  #[test]
  fn held_modifiers_track_each_hand() {
    let mut held = HeldModifiers::default();
    assert!(held.press(CONTROL));
    assert!(held.press(CONTROL_RIGHT));
    assert!(!held.press(CONTROL));
    assert!(!held.press("a"));
    assert!(held.release(CONTROL_RIGHT));
    assert_eq!(held.state(), mods(true, false, false, false));
    assert!(held.release(CONTROL));
    assert_eq!(held.state(), ModifierState::default());
    assert!(!held.release(CONTROL));
  }

  #[test]
  fn held_modifiers_map_every_modifier_key() {
    let mut held = HeldModifiers::default();
    for key in ["\u{E050}", "\u{E052}", "\u{E053}"] {
      held.press(key);
    }
    assert_eq!(held.state(), mods(false, true, true, true));
    assert_eq!(held.keys(), vec!["\u{E050}", "\u{E052}", "\u{E053}"]);
  }

  #[test]
  fn plan_send_keys_presses_special_keys_between_text_runs() {
    let none = ModifierState::default();
    assert_eq!(
      plan_send_keys(&format!("abc{BACKSPACE}d{PAGE_DOWN}")),
      vec![
        text("abc"),
        key(BACKSPACE, true, none),
        key(BACKSPACE, false, none),
        text("d"),
        key(PAGE_DOWN, true, none),
        key(PAGE_DOWN, false, none),
      ]
    );
  }

  #[test]
  fn plan_send_keys_holds_modifiers_until_the_end() {
    let none = ModifierState::default();
    let shift = mods(false, true, false, false);
    assert_eq!(
      plan_send_keys(&format!("{SHIFT}ab{ENTER}")),
      vec![
        key(SHIFT, true, shift),
        text("AB"),
        key(ENTER, true, shift),
        key(ENTER, false, shift),
        key(SHIFT, false, none),
      ]
    );
  }

  #[test]
  fn plan_send_keys_presses_text_as_shortcuts_under_control() {
    let none = ModifierState::default();
    let ctrl = mods(true, false, false, false);
    assert_eq!(
      plan_send_keys(&format!("{CONTROL}a{BACKSPACE}")),
      vec![
        key(CONTROL, true, ctrl),
        key("a", true, ctrl),
        key("a", false, ctrl),
        key(BACKSPACE, true, ctrl),
        key(BACKSPACE, false, ctrl),
        key(CONTROL, false, none),
      ]
    );
  }

  #[test]
  fn plan_send_keys_null_key_releases_modifiers() {
    let none = ModifierState::default();
    let ctrl = mods(true, false, false, false);
    assert_eq!(
      plan_send_keys(&format!("{CONTROL}a{NULL_KEY}b")),
      vec![
        key(CONTROL, true, ctrl),
        key("a", true, ctrl),
        key("a", false, ctrl),
        key(CONTROL, false, none),
        text("b"),
      ]
    );
  }

  #[test]
  fn plan_send_keys_toggles_a_repeated_modifier_and_releases_in_code_point_order() {
    let none = ModifierState::default();
    let alt = mods(false, false, true, false);
    let shift = mods(false, true, false, false);
    let alt_shift = mods(false, true, true, false);
    let ctrl = mods(true, false, false, false);
    let ctrl_shift = mods(true, true, false, false);
    assert_eq!(
      plan_send_keys(&format!("{ALT}{SHIFT}{ALT}{CONTROL}")),
      vec![
        key(ALT, true, alt),
        key(SHIFT, true, alt_shift),
        key(ALT, false, shift),
        key(CONTROL, true, ctrl_shift),
        key(SHIFT, false, ctrl),
        key(CONTROL, false, none),
      ]
    );
  }

  #[test]
  fn plan_send_keys_keeps_control_while_the_other_hand_holds_it() {
    let ctrl = mods(true, false, false, false);
    let steps = plan_send_keys(&format!("{CONTROL}{CONTROL_RIGHT}a"));
    assert_eq!(steps[2], key("a", true, ctrl));
    assert_eq!(
      steps[4..],
      [key(CONTROL, false, ctrl), key(CONTROL_RIGHT, false, ModifierState::default()),]
    );
  }

  #[test]
  fn build_send_keys_start_script_appends_to_the_field_that_receives_the_text() {
    let script = build_send_keys_start_script("__wd_el_abc", "", None);
    let body = after_helpers(&script);
    let field_caret = body.find("wdioCaretToEnd(el);").unwrap();
    let focus = body.find("focusTarget.focus()").unwrap();
    let editor_caret = body.find("range.collapse(false)").unwrap();
    let delegated_caret = body.find("wdioCaretToEnd(receiver);").unwrap();
    assert!(field_caret < focus && focus < editor_caret && editor_caret < delegated_caret);
    assert!(body.contains("if (!wasFocused && el.isContentEditable)"));
    assert!(body.contains(&format!("if ({}) {{", is_editable_text_field_js("receiver"))));
    assert!(delegated_caret < body.find("return { status: 'focused' };").unwrap());
    assert!(!body.contains("wdioRecordPendingChange(receiver"));
  }

  #[test]
  fn build_send_keys_start_script_accepts_the_body_editing_hosts_and_focus_inside() {
    let script = build_send_keys_start_script("__wd_el_abc", "", None);
    assert!(script.contains(
      "el === document.body || el === document.documentElement || activeEl === focusTarget"
    ));
    assert!(script.contains("focusTarget = focusTarget.parentElement;"));
    assert!(script.contains("|| wdioContains(el, activeEl);"));
    assert!(script.contains("return { status: 'unfocused' };"));
  }

  #[test]
  fn build_send_keys_start_script_reports_a_stale_element_without_throwing() {
    let script = build_send_keys_start_script("__wd_el_abc", "x", Some("x"));
    assert!(script.contains("return { status: 'stale' };"));
    assert!(!script.contains("throw"));
  }

  #[test]
  fn build_send_keys_start_script_types_plain_text_in_the_same_script() {
    let plain = build_send_keys_start_script("__wd_el_abc", "hi", Some("hi"));
    let focus = plain.find("focusTarget.focus()").unwrap();
    let insert = plain.find("var insertedText = \"hi\"").unwrap();
    assert!(focus < insert);
    assert!(plain[insert..].contains("wdioRecordPendingChange(receiver, currentValue);"));
    assert!(plain.contains("return { status: 'done' };"));
    let empty = build_send_keys_start_script("__wd_el_abc", "", Some(""));
    assert!(!empty.contains("insertedText") && empty.contains("return { status: 'done' };"));
  }

  #[test]
  fn build_insert_run_script_records_the_owed_change_inserts_and_fires_input() {
    let script = build_insert_run_script("hi");
    let body = after_helpers(&script);
    let focused = body.find("var activeEl = document.activeElement || document.body;").unwrap();
    let insert = body.find(&insert_text_js("activeEl", &js_string("hi"))).unwrap();
    assert!(focused < insert, "{body}");
    assert!(body.contains("inputType: 'insertText'"));
    assert!(body.contains("document.execCommand('insertText', false, insertedText)"));
    assert!(!body.contains("new Event('change'"));
  }

  #[test]
  fn enter_acts_on_the_element_focused_after_its_keydown() {
    let none = mods(false, false, false, false);
    let shift = mods(false, true, false, false);
    for modifiers in [none, shift] {
      let enter = build_special_key_script("Enter", "Enter", 13, true, &modifiers);
      let body = after_helpers(&enter);
      let dispatch = body.find("var canceled = !activeEl.dispatchEvent(keyEvent);").unwrap();
      let guard = body.find("if (canceled) {").unwrap();
      let refocus = guard + body[guard..].find("activeEl = wdioDeepActiveElement();").unwrap();
      let textarea = body.find("if (activeEl.tagName === 'TEXTAREA') {").unwrap();
      let editor = body.find("} else if (activeEl.isContentEditable) {").unwrap();
      let enter_key = body.find("wdioEnterKey(activeEl);").unwrap();
      assert!(dispatch < guard && guard < refocus, "{enter}");
      assert!(refocus < textarea && textarea < editor && editor < enter_key, "{enter}");
    }
    for held in [
      mods(true, false, false, false),
      mods(false, false, true, false),
      mods(false, false, false, true),
    ] {
      let enter = build_special_key_script("Enter", "Enter", 13, true, &held);
      assert!(!enter.contains("wdio"), "{enter}");
    }
    let enter_up = build_special_key_script("Enter", "Enter", 13, false, &none);
    assert!(!enter_up.contains("wdio"), "{enter_up}");
  }

  #[test]
  fn space_presses_and_releases_a_button_whether_or_not_the_event_was_canceled() {
    let none = mods(false, false, false, false);
    let shift = mods(false, true, false, false);
    for (is_down, call) in [(true, "wdioSpaceDown"), (false, "wdioSpaceUp")] {
      let script = build_printable_key_script(" ", "Space", 32, is_down, &shift);
      let dispatch = script.find("var canceled = !activeEl.dispatchEvent(keyEvent);").unwrap();
      let space = script.find(&format!("{call}(activeEl, canceled || false);")).unwrap();
      let guard = script.find("if (canceled) {").unwrap();
      assert!(dispatch < space && space < guard, "{script}");
      assert!(helpers_taken(&script).contains(&call), "{script}");
    }
    for held in [
      mods(true, false, false, false),
      mods(false, false, true, false),
      mods(false, false, false, true),
    ] {
      let up = build_printable_key_script(" ", "Space", 32, false, &held);
      assert!(up.contains("wdioSpaceUp(activeEl, canceled || true);"), "{up}");
    }
    assert!(!after_helpers(&build_regular_key_script("x", true, &none)).contains("wdioSpace"));
  }

  #[test]
  fn edits_that_change_a_text_field_record_the_change_it_owes() {
    let record = "wdioRecordPendingChange(activeEl, currentValue);";
    for (edit, edits) in [
      (insert_text_js("activeEl", &js_string("x")), "if (edited) {"),
      (delete_js(true), "if (removeStart !== removeEnd) {"),
      (delete_js(false), "if (removeStart !== removeEnd) {"),
    ] {
      assert!(edit.find(edits).unwrap() < edit.find(record).unwrap(), "{edit}");
    }
    let none = mods(false, false, false, false);
    let ctrl = mods(true, false, false, false);
    for script in [
      build_printable_key_script("x", "KeyX", 88, true, &none),
      build_special_key_script("Backspace", "Backspace", 8, true, &none),
      build_special_key_script("Delete", "Delete", 46, true, &none),
      build_special_key_script("Enter", "Enter", 13, true, &none),
      build_insert_run_script("x"),
    ] {
      assert!(after_helpers(&script).contains(record), "{script}");
    }
    for script in [
      build_printable_key_script("x", "KeyX", 88, false, &none),
      build_printable_key_script("x", "KeyX", 88, true, &ctrl),
      build_printable_key_script("a", "KeyA", 65, true, &ctrl),
    ] {
      assert!(!script.contains(record), "{script}");
    }
  }

  #[test]
  fn typing_deleting_and_select_all_act_on_the_element_focused_after_the_keydown() {
    let none = mods(false, false, false, false);
    let ctrl = mods(true, false, false, false);
    let lookup = "activeEl = wdioDeepActiveElement();";
    for (script, action) in [
      (build_printable_key_script("x", "KeyX", 88, true, &none), "var insertedText ="),
      (build_printable_key_script("a", "KeyA", 65, true, &ctrl), "activeEl.select();"),
      (build_special_key_script("Backspace", "Backspace", 8, true, &none), "var removeStart ="),
      (build_special_key_script("Delete", "Delete", 46, true, &none), "var removeStart ="),
    ] {
      let body = after_helpers(&script);
      let guard = body.find("if (canceled) {").unwrap();
      let acts = body.find(action).unwrap();
      assert!(guard < acts && body[guard..acts].contains(lookup), "{script}");
    }
    let arrow = build_special_key_script("ArrowDown", "ArrowDown", 40, true, &none);
    let body = after_helpers(&arrow);
    let target = body.find("var keydownTarget = activeEl;").unwrap();
    let step = body.find("if (keydownTarget.tagName === 'INPUT'").unwrap();
    assert!(body[target..step].contains(lookup) && !body[step..].contains("activeEl"), "{arrow}");
    let up = build_printable_key_script("x", "KeyX", 88, false, &none);
    assert!(!up.contains(lookup), "{up}");
  }

  #[test]
  fn keys_that_act_take_the_helpers_from_the_page() {
    let none = mods(false, false, false, false);
    let ctrl = mods(true, false, false, false);
    for script in [
      build_printable_key_script(" ", "Space", 32, true, &none),
      build_printable_key_script(" ", "Space", 32, false, &none),
      build_printable_key_script("x", "KeyX", 88, true, &none),
      build_printable_key_script("a", "KeyA", 65, true, &ctrl),
      build_special_key_script("Backspace", "Backspace", 8, true, &none),
      build_special_key_script("Enter", "Enter", 13, true, &none),
      build_special_key_script("Tab", "Tab", 9, true, &ctrl),
      build_special_key_script("ArrowDown", "ArrowDown", 40, true, &none),
    ] {
      assert!(
        !helpers_taken(&script).is_empty() && !script.contains(ELEMENT_EVENTS_JS),
        "{script}"
      );
    }
    for script in [
      build_printable_key_script("x", "KeyX", 88, false, &none),
      build_printable_key_script("x", "KeyX", 88, true, &ctrl),
      build_special_key_script("Escape", "Escape", 27, true, &none),
      build_special_key_script("Enter", "Enter", 13, true, &ctrl),
      build_special_key_script("Tab", "Tab", 9, false, &none),
    ] {
      assert!(!script.contains("wdio"), "{script}");
    }
  }

  #[test]
  fn tab_runs_the_shared_tab_key_action_after_its_keydown() {
    let none = mods(false, false, false, false);
    for modifiers in [none, mods(false, true, false, false), mods(true, false, false, false)] {
      let script = build_special_key_script("Tab", "Tab", 9, true, &modifiers);
      let body = after_helpers(&script);
      let dispatch = body.find("var canceled = !activeEl.dispatchEvent(keyEvent);").unwrap();
      let tab = body.find("wdioTabKey(keyEvent);").unwrap();
      let guard = body.find("if (canceled) {").unwrap();
      assert!(dispatch < tab && tab < guard, "{script}");
      assert_eq!(helpers_taken(&script), ["wdioDeepActiveElement", "wdioTabKey"], "{script}");
    }
    let tab_up = build_special_key_script("Tab", "Tab", 9, false, &none);
    let enter = build_special_key_script("Enter", "Enter", 13, true, &none);
    for script in [tab_up, enter] {
      assert!(!script.contains("wdioTabKey(keyEvent)"), "{script}");
    }
  }

  #[test]
  fn send_keys_start_records_a_change_only_when_it_types() {
    let focused = build_send_keys_start_script("__wd_el_abc", "x", None);
    assert!(!after_helpers(&focused).contains("wdioRecordPendingChange("), "{focused}");
    let typed = build_send_keys_start_script("__wd_el_abc", "x", Some("x"));
    let body = after_helpers(&typed);
    let focus = body.find("focusTarget.focus();").unwrap();
    assert!(focus < body.find("wdioRecordPendingChange(receiver, currentValue);").unwrap());
    assert!(!body.contains("new Event('change'"));
  }

  #[test]
  fn key_and_input_events_cross_shadow_boundaries() {
    let none = mods(false, false, false, false);
    for script in [
      build_special_key_script("Backspace", "Backspace", 8, true, &none),
      build_printable_key_script("x", "KeyX", 88, true, &none),
      build_printable_key_script(" ", "Space", 32, true, &none),
    ] {
      let keyboard = script.find("new KeyboardEvent(").unwrap();
      let input = script.find("new InputEvent('input'").unwrap();
      assert!(script[keyboard..].contains("composed: true"));
      assert!(script[input..].contains("composed: true"));
      assert_eq!(script.matches("composed: true").count(), 2, "{script}");
    }
    assert!(build_special_key_script("End", "End", 35, false, &none).contains("composed: true"));
  }

  #[test]
  fn typing_skips_read_only_and_disabled_fields() {
    let none = mods(false, false, false, false);
    let editable = is_editable_text_field_js("activeEl");
    assert!(editable.contains("!activeEl.readOnly && !activeEl.disabled"));
    for script in [
      build_printable_key_script("x", "KeyX", 88, true, &none),
      build_special_key_script("Enter", "Enter", 13, true, &none),
      build_special_key_script("Backspace", "Backspace", 8, true, &none),
      build_special_key_script("Delete", "Delete", 46, true, &none),
    ] {
      assert!(script.contains(&format!("if ({editable})")), "{script}");
    }
    let insert = insert_text_js("activeEl", &js_string("x"));
    assert!(insert.contains(&format!("if ({editable})")));
    assert!(build_insert_run_script("x").contains(&insert));
  }

  #[test]
  fn send_keys_start_sets_a_value_controls_value_before_focusing_a_text_field() {
    let script = build_send_keys_start_script("__wd_el_abc", "2026-10-21", Some("2026-10-21"));
    let file = script.find("el.type === 'file'").unwrap();
    let set = script
      .find(&format!(
        "var valueControlStatus = wdioSetValueControl(el, {});",
        js_string("2026-10-21")
      ))
      .unwrap();
    let returned = script.find("return { status: valueControlStatus };").unwrap();
    assert!(
      file < set && set < returned && returned < script.find("focusTarget.focus();").unwrap()
    );
  }

  #[test]
  fn typed_text_keeps_only_the_text_runs() {
    let steps = plan_send_keys(&format!("20{BACKSPACE}26-10-21{SHIFT}"));
    assert_eq!(typed_text(&steps), "2026-10-21");
    assert_eq!(typed_text(&plan_send_keys(NULL_KEY)), "");
  }

  #[test]
  fn cdp_modifiers_bitmask() {
    assert_eq!(cdp_modifiers(&mods(false, false, false, false)), 0);
    assert_eq!(cdp_modifiers(&mods(true, false, false, false)), 2);
    assert_eq!(cdp_modifiers(&mods(false, true, false, false)), 8);
    assert_eq!(cdp_modifiers(&mods(true, true, false, false)), 10);
    assert_eq!(cdp_modifiers(&mods(true, true, true, true)), 15);
  }

  #[test]
  fn cdp_escape_is_a_keydown_without_text() {
    let ev = to_cdp_key_event(ESCAPE, true, &mods(false, false, false, false));
    assert_eq!(ev.event_type, "keyDown");
    assert_eq!(ev.key, "Escape");
    assert_eq!(ev.code, "Escape");
    assert_eq!(ev.windows_virtual_key_code, 27);
    assert_eq!(ev.text, None);

    let up = to_cdp_key_event(ESCAPE, false, &mods(false, false, false, false));
    assert_eq!(up.event_type, "keyUp");
    assert_eq!(up.text, None);
  }

  #[test]
  fn cdp_printable_char_carries_text_and_virtual_key() {
    let ev = to_cdp_key_event("a", true, &mods(false, false, false, false));
    assert_eq!(ev.key, "a");
    assert_eq!(ev.code, "KeyA");
    assert_eq!(ev.windows_virtual_key_code, 65);
    assert_eq!(ev.text.as_deref(), Some("a"));

    let digit = to_cdp_key_event("5", true, &mods(false, false, false, false));
    assert_eq!(digit.code, "Digit5");
    assert_eq!(digit.windows_virtual_key_code, 53);
    assert_eq!(digit.text.as_deref(), Some("5"));
  }

  #[test]
  fn cdp_chord_types_no_text_but_shift_does() {
    let ctrl_a = to_cdp_key_event("a", true, &mods(true, false, false, false));
    assert_eq!(ctrl_a.text, None);
    assert_eq!(ctrl_a.modifiers, 2);

    let shift_a = to_cdp_key_event("A", true, &mods(false, true, false, false));
    assert_eq!(shift_a.text.as_deref(), Some("A"));
    assert_eq!(shift_a.modifiers, 8);
  }

  #[test]
  fn cdp_printable_char_carries_its_us_keyboard_key_and_shift() {
    let none = mods(false, false, false, false);
    let capital = to_cdp_key_event("A", true, &none);
    assert_eq!((capital.code.as_str(), capital.windows_virtual_key_code), ("KeyA", 65));
    assert_eq!(capital.modifiers, 8);
    let semicolon = to_cdp_key_event(";", true, &none);
    assert_eq!((semicolon.code.as_str(), semicolon.windows_virtual_key_code), ("Semicolon", 186));
    assert_eq!(semicolon.modifiers, 0);
    let bang = to_cdp_key_event("!", true, &none);
    assert_eq!(
      (bang.code.as_str(), bang.windows_virtual_key_code, bang.modifiers),
      ("Digit1", 49, 8)
    );
  }

  #[test]
  fn cdp_enter_space_and_numpad_keys_carry_their_text() {
    let no_mods = mods(false, false, false, false);
    assert_eq!(to_cdp_key_event(ENTER, true, &no_mods).text.as_deref(), Some("\r"));

    let space = to_cdp_key_event("\u{E00D}", true, &no_mods);
    assert_eq!(space.key, " ");
    assert_eq!(space.code, "Space");
    assert_eq!(space.text.as_deref(), Some(" "));

    let numpad_seven = to_cdp_key_event("\u{E021}", true, &no_mods);
    assert_eq!(numpad_seven.code, "Numpad7");
    assert_eq!(numpad_seven.windows_virtual_key_code, 103);
    assert_eq!(numpad_seven.text.as_deref(), Some("7"));
    assert_eq!(to_cdp_key_event("\u{E021}", false, &no_mods).text, None);
  }

  #[test]
  fn cdp_newline_is_the_enter_key() {
    let ev = to_cdp_key_event("\n", true, &mods(false, false, false, false));
    assert_eq!(ev.key, "Enter");
    assert_eq!(ev.code, "Enter");
    assert_eq!(ev.windows_virtual_key_code, 13);
    assert_eq!(ev.text.as_deref(), Some("\r"));
  }

  #[test]
  fn cdp_modifier_key_maps() {
    let ev = to_cdp_key_event(CONTROL, true, &mods(false, false, false, false));
    assert_eq!(ev.key, "Control");
    assert_eq!(ev.code, "ControlLeft");
    assert_eq!(ev.windows_virtual_key_code, 17);
    assert_eq!(ev.text, None);
  }

  #[test]
  fn cdp_params_json_shape() {
    let ev = to_cdp_key_event("a", true, &mods(false, false, false, false));
    let v: serde_json::Value = serde_json::from_str(&ev.to_params_json()).expect("valid json");
    assert_eq!(v["type"], "keyDown");
    assert_eq!(v["key"], "a");
    assert_eq!(v["code"], "KeyA");
    assert_eq!(v["windowsVirtualKeyCode"], 65);
    assert_eq!(v["nativeVirtualKeyCode"], 65);
    assert_eq!(v["modifiers"], 0);
    assert_eq!(v["text"], "a");
    assert_eq!(v["unmodifiedText"], "a");

    let esc = to_cdp_key_event(ESCAPE, true, &mods(false, false, false, false));
    let v: serde_json::Value = serde_json::from_str(&esc.to_params_json()).expect("valid json");
    assert!(v.get("text").is_none());
    assert!(v.get("unmodifiedText").is_none());
  }

  #[test]
  fn element_events_names_are_the_files_top_level_declarations() {
    let names = element_events_names();
    for name in ["WDIO_TEXT_FIELD_TYPES", "WDIO_CLICK_FOCUSABLE", "wdioDeepActiveElement"] {
      assert!(names.contains(&name), "{name}");
    }
    assert!(names.iter().all(|name| !name.is_empty() && name.chars().all(is_identifier_char)));
    assert_eq!(names.iter().collect::<BTreeSet<_>>().len(), names.len());
    assert!(!names.contains(&"onFocusLoss"), "nested declarations stay inside the helpers");
  }

  #[test]
  fn mentions_matches_whole_identifiers_only() {
    assert!(mentions("wdioPress(el);", "wdioPress"));
    assert!(mentions("a || wdioContains(el, b)", "wdioContains"));
    for js in ["var wdioPressed = el;", "_wdioPress(el);", "$wdioPress(el);"] {
      assert!(!mentions(js, "wdioPress"), "{js}");
    }
  }

  #[test]
  fn element_events_script_takes_only_the_helpers_its_body_calls() {
    let script = element_events_script("wdioCaretToEnd(el);\nwdioRelease(el);\nreturn true;");
    assert_eq!(helpers_taken(&script), ["wdioRelease", "wdioCaretToEnd"]);
    assert!(after_helpers(&script).trim_start().starts_with("wdioCaretToEnd(el);"), "{script}");
    assert!(script.starts_with("(function() {") && script.ends_with("})()"), "{script}");
    let plain = element_events_script("return document.title;");
    assert!(!plain.contains(ELEMENT_EVENTS_GLOBAL) && helpers_taken(&plain).is_empty(), "{plain}");
  }

  #[test]
  fn scripts_check_for_the_helpers_before_anything_else() {
    let none = mods(false, false, false, false);
    let expected = format!("(function(){{if(!window.{ELEMENT_EVENTS_GLOBAL}){{return'");
    for script in [
      build_printable_key_script("x", "KeyX", 88, true, &none),
      build_printable_key_script(" ", "Space", 32, false, &none),
      build_special_key_script("Tab", "Tab", 9, true, &none),
      build_special_key_script("Backspace", "Backspace", 8, true, &none),
      build_insert_run_script("x"),
      build_send_keys_start_script("__wd_el_abc", "x", Some("x")),
    ] {
      let missing = script.find(ELEMENT_EVENTS_MISSING).unwrap();
      let before: String = script[..missing].split_whitespace().collect();
      assert_eq!(before, expected, "{script}");
    }
  }

  #[test]
  fn install_element_events_js_installs_every_helper_unless_installed() {
    let script = install_element_events_js();
    let guard = script.find(&format!("if (!window.{ELEMENT_EVENTS_GLOBAL}) {{")).unwrap();
    assert!(guard < script.find(ELEMENT_EVENTS_JS).unwrap());
    let names = element_events_names().join(", ");
    assert!(script.contains(&format!("return {{ {names} }};")));
  }
}
