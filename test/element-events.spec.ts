// @vitest-environment jsdom
/// <reference lib="dom" />
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// jsdom has no delegatesFocus, so the E2E specs cover shadow hosts that keep focus.
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TAURI_COPY = 'packages/tauri-plugin-webdriver/src/platform/element-events.js';
const DIOXUS_COPY = 'packages/dioxus-embedded-driver/src/server/handlers/element-events.js';

type ElementEvents = {
  wdioDeepActiveElement(): Element;
  wdioRecordPendingChange(el: HTMLElement, value: string): void;
  wdioFocusLoss(event: Event): void;
  wdioTakePendingChange(el?: HTMLElement): { el: HTMLElement; value: string } | undefined;
  wdioCommitOnEnter(el: HTMLElement): void;
  wdioSubmitOnEnter(el: HTMLElement): void;
  wdioKeyClick(el: HTMLElement): void;
  wdioEnterKey(el: Element): void;
  wdioSpaceDown(el: HTMLElement, blocked: boolean): void;
  wdioSpaceUp(el: HTMLElement, blocked: boolean): void;
  wdioTabKey(event: KeyboardEvent): void;
  wdioTabStops(current: Element): { stops: Element[] };
  wdioPress(el: HTMLElement): void;
  wdioRelease(el: HTMLElement): void;
  wdioFocusForClick(el: HTMLElement): void;
  wdioClearElement(el: HTMLElement): 'not editable' | 'empty' | 'cleared';
  wdioSetValueControl(el: HTMLElement, typed: string): 'immutable' | 'invalid' | 'set' | undefined;
};

// Registered before the helpers install, so it hides `blur` and `focus` from their window listener
// too, as WebKitGTK does by not sending them.
let hideBlurAndFocus = false;
for (const type of ['blur', 'focus']) {
  window.addEventListener(
    type,
    (event) => {
      if (hideBlurAndFocus) {
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

const source = readFileSync(join(REPO_ROOT, TAURI_COPY), 'utf8');
const events = new Function(
  `${source}
  return { wdioDeepActiveElement, wdioRecordPendingChange, wdioFocusLoss, wdioTakePendingChange, wdioCommitOnEnter, wdioSubmitOnEnter, wdioKeyClick, wdioEnterKey, wdioSpaceDown, wdioSpaceUp, wdioTabKey, wdioTabStops, wdioPress, wdioRelease, wdioFocusForClick, wdioClearElement, wdioSetValueControl };`,
)() as ElementEvents;

let log: string[];

function $(selector: string) {
  return document.querySelector(selector) as HTMLInputElement;
}

// Logs each element's input, change, focus and blur events with its id and value.
function render(html: string) {
  document.body.innerHTML = html;
  log = [];
  for (const el of document.querySelectorAll<HTMLInputElement>('[id]:not(form)')) {
    for (const type of ['input', 'change', 'focus', 'blur']) {
      el.addEventListener(type, () => log.push(`${type} ${el.id}${el.value === undefined ? '' : `=${el.value}`}`));
    }
  }
}

// What typing does to a text field: focus it, type, and record the change it owes if that edited it.
function type(el: HTMLInputElement, text: string) {
  el.focus();
  if (text !== '') {
    const value = el.value;
    el.value += text;
    events.wdioRecordPendingChange(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  log = [];
}

// Enter as the drivers press it: on the element focused after the keydown.
function enter() {
  events.wdioEnterKey(events.wdioDeepActiveElement());
}

// Hides `blur` and `focus` from the page, as a WebKitGTK window without focus can fire neither for
// scripted focus moves.
function withoutBlurOrFocus(run: () => void) {
  hideBlurAndFocus = true;
  try {
    run();
  } finally {
    hideBlurAndFocus = false;
  }
}

// Element Click: the driver runs the press and the release as separate scripts.
function click(el: HTMLElement) {
  events.wdioPress(el);
  events.wdioRelease(el);
}

describe('element-events.js', () => {
  it('should be the same in both embedded driver crates', () => {
    expect(readFileSync(join(REPO_ROOT, DIOXUS_COPY), 'utf8'), `copy ${TAURI_COPY} over ${DIOXUS_COPY}`).toBe(source);
  });

  it.each(['packages/tauri-plugin-webdriver/src', 'packages/dioxus-embedded-driver/src'])(
    'should define every helper the Rust code in %s calls',
    (dir) => {
      const defined = new Set(Array.from(source.matchAll(/^(?:function|const) (wdio\w+)/gm), (match) => match[1]));
      const called = readdirSync(join(REPO_ROOT, dir), { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.rs'))
        .flatMap((file) =>
          Array.from(readFileSync(join(REPO_ROOT, dir, file), 'utf8').matchAll(/\b(wdio[A-Z]\w*)\(/g), (m) => m[1]),
        );
      expect(called.length).toBeGreaterThan(0);
      expect([...new Set(called)].filter((name) => !defined.has(name))).toEqual([]);
    },
  );
});

beforeEach(() => {
  events.wdioTakePendingChange();
  Reflect.deleteProperty(window, '__wdio_space_down');
  (document.activeElement as HTMLElement | null)?.blur();
});

describe('pending change', () => {
  beforeEach(() => render('<input id="a"><input id="b">'));

  it('should fire change before blur however focus leaves the field', () => {
    type($('#a'), 'x');
    $('#b').focus();
    expect(log).toEqual(['change a=x', 'blur a=x', 'focus b=']);
  });

  it('should fire no change when the value is back to what it was', () => {
    type($('#a'), 'x');
    $('#a').value = '';
    $('#a').blur();
    expect(log).toEqual(['blur a=']);
  });

  it('should keep the value from before the first edit', () => {
    type($('#a'), 'x');
    type($('#a'), 'y');
    $('#a').blur();
    expect(log).toEqual(['change a=xy', 'blur a=xy']);
  });

  it('should fire it only once', () => {
    type($('#a'), 'x');
    $('#a').blur();
    $('#a').focus();
    $('#a').blur();
    expect(log).toEqual(['change a=x', 'blur a=x', 'focus a=x', 'blur a=x']);
  });

  it('should owe none once the browser fires its own', () => {
    // jsdom fires a trusted change only for a click on a checkbox or radio button.
    render('<input type="checkbox" id="a">');
    $('#a').focus();
    events.wdioRecordPendingChange($('#a'), '');
    log = [];
    $('#a').click();
    $('#a').blur();
    expect(log).toEqual(['input a=on', 'change a=on', 'blur a=on']);
  });

  it('should fire it on focusout when no blur arrives, as can happen in a WebKitGTK window without focus', () => {
    type($('#a'), 'x');
    withoutBlurOrFocus(() => $('#b').focus());
    expect(log).toEqual(['change a=x']);
  });

  it('should fire nothing on a field the page has removed', () => {
    type($('#a'), 'x');
    $('#a').remove();
    events.wdioRecordPendingChange($('#b'), '');
    expect(log).toEqual([]);
  });

  it('should fire nothing on a blur the field keeps focus through, but still fire when focus later leaves', () => {
    type($('#a'), 'x');
    window.dispatchEvent(new FocusEvent('blur'));
    expect(log).toEqual([]);
    $('#a').dispatchEvent(new FocusEvent('blur'));
    expect(log).toEqual(['blur a=x']);
    $('#b').focus();
    expect(log).toEqual(['blur a=x', 'change a=x', 'blur a=x', 'focus b=']);
  });

  it('should keep it through a blur or focusout on another element', () => {
    type($('#a'), 'x');
    $('#b').dispatchEvent(new FocusEvent('blur'));
    $('#b').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    $('#a').blur();
    expect(log).toEqual(['blur b=', 'change a=x', 'blur a=x']);
  });

  it("should keep it through a blur the page dispatches on the field's shadow host", () => {
    render('<div id="host"></div>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="s">';
    const field = root.querySelector('#s') as HTMLInputElement;
    field.addEventListener('change', () => log.push('change s'));
    type(field, 'x');
    $('#host').dispatchEvent(new FocusEvent('blur'));
    expect(log).toEqual(['blur host']);
  });

  it('should not loop on a page element named host, which hides document.host', () => {
    // Stands in for <img name="host">, counting reads and throwing to end a loop rather than hang
    let reads = 0;
    Object.defineProperty(document, 'host', {
      configurable: true,
      get() {
        reads += 1;
        if (reads > 100) {
          throw new Error('read document.host in a loop');
        }
        return document.body;
      },
    });
    try {
      $('#a').value = 'x';
      events.wdioRecordPendingChange($('#a'), '');
      $('#b').dispatchEvent(new FocusEvent('blur'));
      expect(reads).toBe(0);
      expect(log).toEqual(['blur b=']);
    } finally {
      Reflect.deleteProperty(document, 'host');
    }
  });

  it("should fire it from the field's root when the window's listener is gone, as after document.open()", () => {
    for (const type of ['blur', 'focusout']) {
      window.removeEventListener(type, events.wdioFocusLoss, true);
    }
    try {
      type($('#a'), 'x');
      $('#b').focus();
      expect(log).toEqual(['change a=x', 'blur a=x', 'focus b=']);
    } finally {
      for (const type of ['blur', 'focusout']) {
        window.addEventListener(type, events.wdioFocusLoss, true);
      }
    }
  });

  it('should fire it rather than drop it when another field records a change', () => {
    $('#a').value = 'x';
    events.wdioRecordPendingChange($('#a'), '');
    events.wdioRecordPendingChange($('#b'), '');
    expect(log).toEqual(['change a=x']);
  });

  it('should fire change before blur when focus moves inside a shadow root', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="s"><button id="t">t</button>';
    const field = root.querySelector('#s') as HTMLInputElement;
    const shadowLog: string[] = [];
    field.addEventListener('change', () => shadowLog.push('change'));
    field.addEventListener('blur', () => shadowLog.push('blur'));
    field.focus();
    field.value = 'x';
    events.wdioRecordPendingChange(field, '');
    (root.querySelector('#t') as HTMLElement).focus();
    expect(shadowLog).toEqual(['change', 'blur']);
  });

  // The page's listeners come after the helpers' window listener, which the drivers add as the page loads.
  describe('with capture listeners the page adds to the window and document', () => {
    const listeners: [EventTarget, string, () => void][] = [];
    const listen = () => {
      for (const [target, name] of [
        [window, 'window'],
        [document, 'document'],
      ] as const) {
        for (const type of ['blur', 'focusout']) {
          const listener = () => log.push(`${name} ${type}`);
          target.addEventListener(type, listener, true);
          listeners.push([target, type, listener]);
        }
      }
    };
    afterEach(() => {
      for (const [target, type, listener] of listeners.splice(0)) {
        target.removeEventListener(type, listener, true);
      }
    });

    it('should fire change before they see the field lose focus, as Chrome does', () => {
      listen();
      type($('#a'), 'x');
      $('#b').focus();
      expect(log).toEqual([
        'change a=x',
        'window blur',
        'document blur',
        'blur a=x',
        'window focusout',
        'document focusout',
        'focus b=',
      ]);
    });

    it.each([
      ['click', () => events.wdioFocusForClick($('#b'))],
      ['Tab', () => events.wdioTabKey(new KeyboardEvent('keydown', { key: 'Tab' }))],
      [
        'clear',
        () => {
          $('#b').value = 'old';
          events.wdioClearElement($('#b'));
        },
      ],
    ])('should fire change before listeners installed before the helpers when %s moves focus', (_name, move) => {
      listen();
      for (const type of ['blur', 'focusout']) {
        window.removeEventListener(type, events.wdioFocusLoss, true);
      }
      for (const type of ['blur', 'focusout']) {
        window.addEventListener(type, events.wdioFocusLoss, true);
      }
      type($('#a'), 'x');
      move();
      expect(log.slice(0, 4)).toEqual(['change a=x', 'window blur', 'document blur', 'blur a=x']);
    });

    it.each(['open', 'closed'] as const)(
      'should fire change before they see a field in a %s shadow root lose focus, as Chrome does',
      (mode) => {
        render('<div id="host"></div><input id="b">');
        const root = $('#host').attachShadow({ mode });
        root.innerHTML = '<input id="s">';
        const field = root.querySelector('#s') as HTMLInputElement;
        field.addEventListener('change', () => log.push('change s'));
        listen();
        type(field, 'x');
        $('#b').focus();
        expect(log).toEqual([
          'change s',
          'window blur',
          'document blur',
          'blur host',
          'window focusout',
          'document focusout',
          'focus b=',
        ]);
      },
    );
  });
});

describe('wdioCommitOnEnter', () => {
  beforeEach(() => render('<input id="a"><textarea id="t"></textarea>'));

  it('should fire the change an input owes, and none again when focus leaves', () => {
    type($('#a'), 'x');
    events.wdioCommitOnEnter($('#a'));
    $('#a').blur();
    expect(log).toEqual(['change a=x', 'blur a=x']);
  });

  it('should owe a change for edits after the Enter', () => {
    type($('#a'), 'x');
    events.wdioCommitOnEnter($('#a'));
    type($('#a'), 'y');
    $('#a').blur();
    expect(log).toEqual(['change a=xy', 'blur a=xy']);
  });

  it('should leave a textarea, or an unchanged input, owing nothing', () => {
    type($('#t'), 'x');
    events.wdioCommitOnEnter($('#t'));
    expect(log).toEqual([]);
    type($('#a'), 'x');
    $('#a').value = '';
    events.wdioCommitOnEnter($('#a'));
    expect(log).toEqual([]);
  });
});

describe('wdioSubmitOnEnter', () => {
  const logClick = (event: Event) => log.push(`click ${(event.target as HTMLElement).id}`);
  // Cancels the submit, as jsdom can't navigate.
  const logSubmit = (event: Event) => {
    const { submitter } = event as SubmitEvent;
    log.push(`submit ${(event.target as HTMLElement).id}${submitter ? ` by ${submitter.id}` : ''}`);
    event.preventDefault();
  };
  beforeAll(() => {
    window.addEventListener('click', logClick, true);
    window.addEventListener('submit', logSubmit, true);
  });
  afterAll(() => {
    window.removeEventListener('click', logClick, true);
    window.removeEventListener('submit', logSubmit, true);
  });

  function enter(html: string) {
    render(html);
    $('#i').focus();
    log = [];
    events.wdioSubmitOnEnter($('#i'));
  }

  it("should click the form's default button after the change the input commits", () => {
    render('<form id="f"><input id="i"><button id="b">go</button></form>');
    type($('#i'), 'x');
    events.wdioCommitOnEnter($('#i'));
    events.wdioSubmitOnEnter($('#i'));
    expect(log).toEqual(['change i=x', 'click b', 'submit f by b']);
  });

  it.each([
    ['a button or reset button', '<button type="button" id="x">x</button><button type="reset" id="r">r</button>'],
    ['another text field', '<input id="j">'],
  ])('should click the first submit button, after %s', (_, before) => {
    enter(`<form id="f"><input id="i">${before}<input type="submit" id="b"><button id="b2">go</button></form>`);
    expect(log).toEqual(['click b', 'submit f by b']);
  });

  it.each([
    [
      'a button outside the form, associated with it and before it',
      '<button form="f" id="b">go</button><form id="f"><input id="i"><button id="b2">go</button></form>',
    ],
    ['an image input', '<form id="f"><input id="i"><input type="image" id="b" alt="go"></form>'],
  ])('should click the default button when it is %s', (_, html) => {
    enter(html);
    expect(log).toEqual(['click b', 'submit f by b']);
  });

  it.each([
    ['disabled', '<button id="b" disabled>go</button>'],
    ['in a disabled fieldset', '<fieldset disabled><button id="b">go</button></fieldset>'],
  ])('should submit nothing when the default button is %s, though a later one is enabled', (_, button) => {
    enter(`<form id="f"><input id="i">${button}<button id="b2">go</button></form>`);
    expect(log).toEqual([]);
  });

  it('should submit nothing when a click handler cancels the click', () => {
    render('<form id="f"><input id="i"><button id="b">go</button></form>');
    $('#b').addEventListener('click', (event) => event.preventDefault());
    $('#i').focus();
    log = [];
    events.wdioSubmitOnEnter($('#i'));
    expect(log).toEqual(['click b']);
  });

  it('should submit a form without a submit button whose other fields are not text fields', () => {
    enter(
      `<form id="f"><input id="i"><input type="checkbox" id="c"><input type="date" id="d"><input type="range" id="r">
        <input type="hidden" id="h"><textarea id="t"></textarea><select id="s"></select></form>`,
    );
    expect(log).toEqual(['submit f']);
  });

  it('should submit a form whose controls are named after its methods', () => {
    render('<form id="f"><input id="i" name="requestSubmit"><input type="checkbox" id="c" name="getRootNode"></form>');
    // Browsers make named controls properties of the form, hiding its methods. jsdom doesn't.
    const form = document.querySelector('form') as HTMLFormElement;
    for (const name of ['requestSubmit', 'getRootNode']) {
      Object.defineProperty(form, name, { value: form.elements.namedItem(name) });
    }
    $('#i').focus();
    log = [];
    events.wdioSubmitOnEnter($('#i'));
    expect(log).toEqual(['submit f']);
  });

  it('should submit nothing, rather than throw, where forms have no requestSubmit', () => {
    const proto = HTMLFormElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'requestSubmit') as PropertyDescriptor;
    Reflect.deleteProperty(proto, 'requestSubmit');
    try {
      enter('<form id="f"><input id="i"></form>');
      expect(log).toEqual([]);
    } finally {
      Object.defineProperty(proto, 'requestSubmit', descriptor);
    }
  });

  it.each([
    ['text field', '<input id="j">'],
    ['number input', '<input type="number" id="j">'],
    ['read-only text field', '<input id="j" readonly>'],
    ['disabled text field', '<input id="j" disabled>'],
  ])('should submit nothing from a form without a submit button and with another %s', (_, other) => {
    enter(`<form id="f"><input type="search" id="i">${other}</form>`);
    expect(log).toEqual([]);
  });

  it('should click the first enabled submit button on Enter in any other input', () => {
    enter(
      '<form id="f"><input type="checkbox" id="i"><button id="b" disabled>go</button><button id="b2">go</button></form>',
    );
    expect(log).toEqual(['click b2', 'submit f by b2']);
    enter('<form id="f"><input type="date" id="i"></form>');
    expect(log).toEqual([]);
  });

  it.each(['submit', 'image', 'reset', 'button', 'color', 'file'])(
    'should leave the form of a %s input alone',
    (inputType) => {
      enter(`<form id="f"><input type="${inputType}" id="i" alt="i"><button id="b">go</button></form>`);
      expect(log).toEqual([]);
    },
  );

  it('should submit nothing from an input outside a form, or a textarea', () => {
    enter('<input id="i"><form id="f"><button id="b">go</button></form>');
    expect(log).toEqual([]);
    enter('<form id="f"><textarea id="i"></textarea><button id="b">go</button></form>');
    expect(log).toEqual([]);
  });

  it('should find the default button of a form in a shadow root', () => {
    render('<div id="host"></div>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<form id="f"><input id="i"></form><button form="f" id="b">go</button>';
    const form = root.querySelector('form') as HTMLFormElement;
    form.addEventListener('submit', logSubmit);
    events.wdioSubmitOnEnter(root.querySelector('#i') as HTMLInputElement);
    expect(log).toEqual(['click host', 'submit f by b']);
  });
});

describe('Enter and Space on a button', () => {
  // Cancels the submit, as jsdom can't navigate.
  const logEvent = (event: Event) => {
    const { submitter } = event as SubmitEvent;
    log.push(`${event.type} ${(event.target as HTMLElement).id}${submitter ? ` by ${submitter.id}` : ''}`);
    if (event.type === 'submit') {
      event.preventDefault();
    }
  };
  beforeAll(() => {
    for (const type of ['click', 'submit', 'reset']) {
      window.addEventListener(type, logEvent, true);
    }
  });
  afterAll(() => {
    for (const type of ['click', 'submit', 'reset']) {
      window.removeEventListener(type, logEvent, true);
    }
  });

  function space(el: HTMLElement, { downCanceled = false, upCanceled = false } = {}) {
    events.wdioSpaceDown(el, downCanceled);
    events.wdioSpaceUp(el, upCanceled);
  }

  it.each([
    ['a button', '<button id="b">go</button>', ['click b', 'submit f by b']],
    ['a submit input', '<input type="submit" id="b">', ['click b', 'submit f by b']],
    ['an image input', '<input type="image" id="b" alt="go">', ['click b', 'submit f by b']],
    ['a plain button', '<button type="button" id="b">go</button>', ['click b']],
  ])('should click %s on Enter, and after Space', (_, button, expected) => {
    render(`<form id="f">${button}</form>`);
    events.wdioKeyClick($('#b'));
    expect(log).toEqual(expected);
    log = [];
    space($('#b'));
    expect(log).toEqual(expected);
  });

  it('should reset the form from a reset button', () => {
    render('<form id="f"><input id="i" value="v"><input type="reset" id="b"></form>');
    $('#i').value = 'changed';
    space($('#b'));
    expect(log).toEqual(['click b', 'reset f']);
    expect($('#i').value).toBe('v');
  });

  it('should click a button outside a form', () => {
    render('<button id="b">go</button>');
    events.wdioKeyClick($('#b'));
    space($('#b'));
    expect(log).toEqual(['click b', 'click b']);
  });

  it.each(['text', 'checkbox', 'color', 'file'])('should not click a %s input', (inputType) => {
    render(`<form id="f"><input type="${inputType}" id="b"></form>`);
    events.wdioKeyClick($('#b'));
    space($('#b'));
    expect(log).toEqual([]);
  });

  it('should not click on Space when a handler cancels the keydown or the keyup', () => {
    render('<button id="b">go</button>');
    space($('#b'), { downCanceled: true });
    space($('#b'), { upCanceled: true });
    expect(log).toEqual([]);
  });

  it('should not click on Space when the keyup goes to another element, nor on a later keyup', () => {
    render('<button id="b">go</button><button id="c">go</button>');
    events.wdioSpaceDown($('#b'), false);
    events.wdioSpaceUp($('#c'), false);
    events.wdioSpaceUp($('#b'), false);
    expect(log).toEqual([]);
  });

  it('should commit and submit from the focused field on Enter', () => {
    render('<form id="f"><input id="i"><button id="b">go</button></form>');
    type($('#i'), 'x');
    enter();
    expect(log).toEqual(['change i=x', 'click b', 'submit f by b']);
  });

  it.each([
    ['submit input', '<input type="submit" id="b">', ['click b', 'submit f by b']],
    ['submit button', '<button id="b">go</button>', ['click b', 'submit f by b']],
  ])('should click a focused %s once on Enter, without implicit submission', (_, button, expected) => {
    render(`<form id="f">${button}<button id="s">go</button></form>`);
    $('#b').focus();
    log = [];
    enter();
    expect(log).toEqual(expected);
  });

  it("should click the button a keydown handler moved focus to, after the field's change", () => {
    render('<form id="f"><input id="i"><button type="button" id="b">go</button><button id="s">go</button></form>');
    type($('#i'), 'x');
    $('#b').focus();
    enter();
    expect(log).toEqual(['change i=x', 'blur i=x', 'focus b=', 'click b']);
  });
});

describe('Tab', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Tab as the drivers press it: the keydown goes to the focused element, then its default action runs.
  function tab(init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...init });
    events.wdioDeepActiveElement().dispatchEvent(event);
    events.wdioTabKey(event);
    const el = events.wdioDeepActiveElement();
    return el.id || el.localName;
  }

  function tabs(count: number, init: KeyboardEventInit = {}) {
    return Array.from({ length: count }, () => tab(init));
  }

  it('should visit positive tabindex ascending, then tabindex 0 and natural stops in tree order, then leave the page', () => {
    render(`<input id="a"><button id="b">b</button><a id="l" href="#">l</a><a id="nohref">x</a>
      <span id="s" tabindex="0">s</span><div id="n" tabindex="-1">n</div><input id="p2" tabindex="2">
      <input id="p1" tabindex="1"><input type="hidden" id="h"><input id="p1b" tabindex="1"><select id="sel"></select>
      <textarea id="t"></textarea><iframe id="f"></iframe><audio id="silent"></audio>
      <details><summary id="sum">sum</summary></details>`);
    expect(tabs(13)).toEqual(['p1', 'p1b', 'p2', 'a', 'b', 'l', 's', 'sel', 't', 'f', 'sum', 'body', 'p1']);
  });

  it('should go back through the same stops with Shift', () => {
    render('<input id="a"><input id="p1" tabindex="1"><button id="b">b</button>');
    expect(tabs(5, { shiftKey: true })).toEqual(['b', 'a', 'p1', 'body', 'b']);
  });

  it('should skip disabled, inert and unrendered elements', () => {
    render(`<input id="a"><input id="d" disabled><fieldset disabled><input id="fd"></fieldset>
      <div inert><input id="i"></div><input id="hidden" hidden><div style="display: none"><input id="none"></div>
      <div style="visibility: hidden"><input id="vh"><input id="vv" style="visibility: visible"></div>
      <details><summary id="sum">sum</summary><input id="closed"></details>
      <details open><summary id="sum2">sum</summary><input id="open"></details><input id="z">`);
    $('#a').focus();
    expect(tabs(5)).toEqual(['vv', 'sum', 'sum2', 'open', 'z']);
  });

  it('should stop on an editing host, media with controls and slot fallback content, but not in a slot with tabindex -1', () => {
    render(`<div id="ed" contenteditable="true"><p id="ed-p">x</p></div><audio id="au" controls></audio>
      <video id="vid"></video><object id="ob"></object><embed id="em"><div id="h1"></div>
      <div id="h2"><input id="h2-slotted"></div>`);
    // jsdom has no isContentEditable.
    for (const id of ['ed', 'ed-p']) {
      Object.defineProperty($(`#${id}`), 'isContentEditable', { value: true });
    }
    $('#h1').attachShadow({ mode: 'open' }).innerHTML = '<slot><input id="fallback"></slot>';
    $('#h2').attachShadow({ mode: 'open' }).innerHTML = '<input id="h2-a"><slot tabindex="-1"></slot>';
    expect(events.wdioTabStops(document.body).stops.map((stop) => stop.id)).toEqual([
      'ed',
      'au',
      'ob',
      'em',
      'fallback',
      'h2-a',
    ]);
  });

  it('should go through a form whose controls hide its own properties', () => {
    render('<input id="a"><form id="f"><input id="kids" name="children"><input id="e"></form><input id="z">');
    // In browsers, a named control hides the form's own property of that name. jsdom doesn't.
    for (const name of ['children', 'matches']) {
      Object.defineProperty($('#f'), name, { value: $('#kids') });
    }
    $('#a').focus();
    expect(tabs(3)).toEqual(['kids', 'e', 'z']);
  });

  it('should go through open shadow roots and slots, with focus-delegating hosts no stop themselves', () => {
    render(`<input id="a"><div id="h1"><input id="h1-slotted"></div><div id="h2" tabindex="0"></div>
      <div id="h3" tabindex="-1"></div><div id="h4" tabindex="0"></div><input id="z">`);
    const shadow = (host: string, html: string) => {
      const root = $(host).attachShadow({ mode: 'open' });
      root.innerHTML = html;
      return root;
    };
    shadow('#h1', '<input id="h1-a"><slot></slot><input id="h1-b" tabindex="1">');
    shadow('#h2', '<input id="h2-a">');
    shadow('#h3', '<input id="h3-a">');
    // jsdom has no delegatesFocus.
    Object.defineProperty(shadow('#h4', '<input id="h4-a">'), 'delegatesFocus', { value: true });
    $('#a').focus();
    expect(tabs(7)).toEqual(['h1-b', 'h1-a', 'h1-slotted', 'h2', 'h2-a', 'h4-a', 'z']);
    expect(tabs(7, { shiftKey: true })).toEqual(['h4-a', 'h2-a', 'h2', 'h1-slotted', 'h1-a', 'h1-b', 'a']);
  });

  it.each([
    ['none checked', '', ['r1', 'z'], ['r3', 'a']],
    ['one checked', 'r2', ['r2', 'z'], ['r2', 'a']],
    ['a disabled one checked', 'r1', ['r2', 'z'], ['r3', 'a']],
  ])('should stop once on a radio group with %s', (_, checked, forward, backward) => {
    render(`<input id="a"><input type="radio" name="r" id="r1"><input type="radio" name="r" id="r2">
      <input type="radio" name="r" id="r3"><input id="z">`);
    if (checked) {
      $(`#${checked}`).checked = true;
    }
    $('#r1').disabled = checked === 'r1';
    $('#a').focus();
    expect(tabs(2)).toEqual(forward);
    $('#z').focus();
    expect(tabs(2, { shiftKey: true })).toEqual(backward);
  });

  it('should stop on each unnamed radio, and on radios with the same name in other forms', () => {
    render(`<input id="a"><input type="radio" id="u1"><input type="radio" id="u2">
      <form><input type="radio" name="r" id="f1"></form><form><input type="radio" name="r" id="f2"></form>`);
    $('#a').focus();
    expect(tabs(4)).toEqual(['u1', 'u2', 'f1', 'f2']);
  });

  it('should leave focus alone when a handler cancels the keydown, or Control, Alt or Meta is held', () => {
    render('<input id="a"><input id="b">');
    $('#a').addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    $('#a').focus();
    const presses = [{}, { ctrlKey: true }, { altKey: true }, { metaKey: true }];
    expect(presses.map((init) => tab(init))).toEqual(['a', 'a', 'a', 'a']);
  });

  it("should fire the field's change before blur, and select the next text field's value", () => {
    render('<input id="a"><input id="b" value="old"><textarea id="t">text</textarea>');
    type($('#a'), 'x');
    tab();
    expect(log).toEqual(['change a=x', 'blur a=x', 'focus b=old']);
    expect([$('#b').selectionStart, $('#b').selectionEnd]).toEqual([0, 3]);
    tab();
    expect([$('#t').selectionStart, $('#t').selectionEnd]).toEqual([0, 0]);
  });

  it('should select the next text field and fire the change when no blur or focus arrives, as can happen in a WebKitGTK window without focus', () => {
    render('<input id="a"><input id="b" value="old">');
    type($('#a'), 'x');
    withoutBlurOrFocus(() => tab());
    expect(events.wdioDeepActiveElement().id).toBe('b');
    expect([$('#b').selectionStart, $('#b').selectionEnd]).toEqual([0, 3]);
    expect(log).toEqual(['change a=x']);
  });

  it("should fire the field's change when Tab leaves the page", () => {
    render('<input id="a">');
    type($('#a'), 'x');
    tab();
    expect(log.filter((entry) => entry.startsWith('change'))).toEqual(['change a=x']);
  });

  it('should focus a text field once, though select() focuses it in Chromium', () => {
    const select = HTMLInputElement.prototype.select;
    vi.spyOn(HTMLInputElement.prototype, 'select').mockImplementation(function (this: HTMLInputElement) {
      select.call(this);
      this.focus();
    });
    render('<input id="a"><input id="guard" value="g"><input id="z">');
    $('#guard').addEventListener('focus', () => $('#z').focus(), { once: true });
    $('#a').focus();
    expect(tab()).toBe('z');
    expect(log.filter((entry) => entry.startsWith('focus'))).toEqual(['focus a=', 'focus guard=g', 'focus z=']);
  });

  it("should select the next text field's value after the field focus leaves fires its change", () => {
    render('<input id="zip"><input id="city">');
    $('#zip').addEventListener('change', () => {
      $('#city').value = 'Shelbyville';
    });
    type($('#zip'), '1');
    tab();
    expect([$('#city').selectionStart, $('#city').selectionEnd]).toEqual([0, 11]);
  });

  it('should leave the caret where the focus handler of the text field Tab moves to puts it', () => {
    render('<input id="a"><input id="ph" value="+1 ">');
    $('#ph').addEventListener('focus', () => $('#ph').setSelectionRange(3, 3));
    $('#a').focus();
    tab();
    expect([$('#ph').selectionStart, $('#ph').selectionEnd]).toEqual([3, 3]);
  });

  it('should go from an element Tab skips to the nearest stop in tree order, or leave the page when there is none', () => {
    render(`<div id="t1" tabindex="-1">t</div><input id="a"><div id="t2" tabindex="-1">t</div><input id="b">
      <div id="t3" tabindex="-1">t</div>`);
    const from = (id: string, init: KeyboardEventInit = {}) => {
      $(`#${id}`).focus();
      return tab(init);
    };
    expect([from('t2'), from('t2', { shiftKey: true }), from('t3'), from('t1', { shiftKey: true })]).toEqual([
      'b',
      'a',
      'body',
      'body',
    ]);
  });

  it('should keep focus within a modal dialog', () => {
    render('<input id="a"><dialog id="d" open><input id="d1"><input id="d2"></dialog><input id="z">');
    // jsdom has no showModal.
    const dialog = $('#d');
    Object.defineProperty(dialog, 'matches', {
      value: (selector: string) => selector === ':modal' || Element.prototype.matches.call(dialog, selector),
    });
    $('#d1').focus();
    expect(tabs(4)).toEqual(['d2', 'body', 'd1', 'd2']);
  });

  it("should keep focus within a shadow root's modal dialog, including the fields slotted into it", () => {
    render('<input id="a"><div id="host"><input id="s1"><input id="s2"></div><input id="z">');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<dialog open><slot></slot></dialog>';
    const dialog = root.querySelector('dialog') as HTMLDialogElement;
    Object.defineProperty(dialog, 'matches', {
      value: (selector: string) => selector === ':modal' || Element.prototype.matches.call(dialog, selector),
    });
    $('#s1').focus();
    expect(tabs(4)).toEqual(['s2', 'body', 's1', 's2']);
  });

  it('should leave focus where a focus trap sends it back', () => {
    render(
      '<input id="o1"><button id="g1">g1</button><button id="only">only</button><button id="g2">g2</button><input id="o2">',
    );
    for (const id of ['g1', 'g2']) {
      $(`#${id}`).addEventListener('focus', () => $('#only').focus());
    }
    $('#only').focus();
    expect([tab(), tab({ shiftKey: true })]).toEqual(['only', 'only']);
  });

  it('should leave focus where a focus trap in a shadow root sends it back', () => {
    render('<input id="o1"><div id="host"></div><input id="o2">');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<button id="g1">g1</button><button id="only">only</button><button id="g2">g2</button>';
    const only = root.querySelector('#only') as HTMLElement;
    for (const id of ['#g1', '#g2']) {
      root.querySelector(id)?.addEventListener('focus', () => only.focus());
    }
    only.focus();
    expect([tab(), tab({ shiftKey: true })]).toEqual(['only', 'only']);
  });

  it('should focus each stop itself, never through a focus() the page defines', () => {
    render('<input id="a"><div id="host" tabindex="0"></div><input id="z">');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="inner">';
    $('#host').focus = () => (root.querySelector('#inner') as HTMLElement).focus();
    $('#a').focus();
    expect(tabs(3)).toEqual(['host', 'inner', 'z']);
  });

  describe('with focus listeners the page registers in the capture phase', () => {
    let removeListener = () => {};
    const listen = (target: EventTarget, handler: (event: FocusEvent) => void) => {
      target.addEventListener('focus', handler as EventListener, true);
      removeListener = () => target.removeEventListener('focus', handler as EventListener, true);
    };
    afterEach(() => removeListener());

    it("should leave a document focus trap's redirect alone, though select() focuses in Chromium", () => {
      const select = HTMLInputElement.prototype.select;
      vi.spyOn(HTMLInputElement.prototype, 'select').mockImplementation(function (this: HTMLInputElement) {
        select.call(this);
        this.focus();
      });
      render('<div id="modal"><button id="first">first</button><button id="last">last</button></div><input id="out">');
      listen(document, (event) => {
        if (!$('#modal').contains(event.target as Node)) {
          $('#first').focus();
        }
      });
      $('#last').focus();
      expect(tab()).toBe('first');
    });

    it('should leave a focus trap that stops the focus event holding focus', () => {
      render('<div id="modal"><button id="only">only</button></div><input id="out">');
      listen(document, (event) => {
        if (!$('#modal').contains(event.target as Node)) {
          event.stopImmediatePropagation();
          $('#only').focus();
        }
      });
      $('#only').focus();
      expect(tab()).toBe('only');
    });
  });

  it.each([
    ['a window in front', ['blur', 'focusout']],
    ['a WebKitGTK window that sends only focusout', ['focusout']],
  ])('should stay on a field whose blur or change handler sends focus back to it, in %s', (_, eventTypes) => {
    render('<input id="qty"><input id="name"><input id="email">');
    // In Chrome and WebKit, a handler that refocuses the field cancels the move, so focus stays.
    // jsdom moves focus anyway, so this fakes the engine.
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      if (this.id === 'name') {
        for (const eventType of eventTypes) {
          $('#qty').dispatchEvent(new FocusEvent(eventType, { bubbles: eventType === 'focusout', composed: true }));
        }
      } else {
        focus.call(this);
      }
    });
    $('#qty').focus();
    expect(tab()).toBe('qty');
  });

  it("should pass Tab on from a stop the page won't focus", () => {
    render('<input id="x"><a id="bad" tabindex="foo">bad</a><input id="y">');
    $('#x').focus();
    expect(tabs(2)).toEqual(['y', 'body']);
    $('#y').focus();
    expect(tab({ shiftKey: true })).toBe('x');
  });
});

describe('wdioPress and wdioRelease', () => {
  const CLICK_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];

  beforeEach(() => {
    render('<input id="a"><button id="b">b</button>');
    for (const name of CLICK_EVENTS) {
      $('#b').addEventListener(name, () => log.push(`${name} b`));
    }
  });

  it("should send a real click's events, moving focus as mousedown's default action", () => {
    type($('#a'), 'x');
    click($('#b'));
    expect(log).toEqual([
      'pointerdown b',
      'mousedown b',
      'change a=x',
      'blur a=x',
      'focus b=',
      'pointerup b',
      'mouseup b',
      'click b',
    ]);
  });

  it.each(['#d', '#inside'])(
    'should send %s, in a disabled control, pointer events but no mouse events or click, and still move focus',
    (selector) => {
      render('<input id="a"><div id="wrap"><button id="d" disabled><span id="inside">d</span></button></div>');
      for (const name of CLICK_EVENTS) {
        $('#wrap').addEventListener(name, () => log.push(name), true);
      }
      type($('#a'), 'x');
      click($(selector));
      expect(log).toEqual(['pointerdown', 'change a=x', 'blur a=x', 'pointerup']);
    },
  );

  it('should send no click to a control that a mouseup handler disables', () => {
    $('#b').addEventListener('mouseup', () => {
      ($('#b') as unknown as HTMLButtonElement).disabled = true;
    });
    click($('#b'));
    expect(log).toEqual(['pointerdown b', 'mousedown b', 'focus b=', 'pointerup b', 'mouseup b']);
  });

  it("should click a button that the click's own change enables", () => {
    render('<input id="a"><button id="save" disabled>save</button>');
    $('#a').addEventListener('change', () => {
      $('#save').disabled = false;
    });
    $('#save').addEventListener('click', () => log.push('click save'));
    type($('#a'), 'x');
    click($('#save'));
    expect(log).toEqual(['change a=x', 'blur a=x', 'click save']);
  });

  it('should leave focus where it is when the page cancels the mousedown', () => {
    $('#b').addEventListener('mousedown', (event) => event.preventDefault());
    type($('#a'), 'x');
    click($('#b'));
    expect(log).toEqual(['pointerdown b', 'mousedown b', 'pointerup b', 'mouseup b', 'click b']);
    expect(document.activeElement).toBe($('#a'));
  });

  it('should send no mousedown or mouseup, and leave focus, when the page cancels the pointerdown', () => {
    $('#b').addEventListener('pointerdown', (event) => event.preventDefault());
    type($('#a'), 'x');
    click($('#b'));
    expect(log).toEqual(['pointerdown b', 'pointerup b', 'click b']);
    expect(document.activeElement).toBe($('#a'));
  });

  it('should leave focus where it is when the page cancels the mousedown and stops it there', () => {
    $('#b').addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    type($('#a'), 'x');
    click($('#b'));
    expect(document.activeElement).toBe($('#a'));
  });

  it("should shape the events as Chrome's are", () => {
    const shapes: string[] = [];
    for (const name of CLICK_EVENTS) {
      $('#b').addEventListener(name, (event) => {
        const { detail, pointerType, pointerId, isPrimary } = event as PointerEvent;
        shapes.push(`${name} ${event.constructor.name} ${detail} ${pointerType} ${pointerId} ${isPrimary}`);
      });
    }
    click($('#b'));
    expect(shapes).toEqual([
      'pointerdown PointerEvent 0 mouse 1 true',
      'mousedown MouseEvent 0 undefined undefined undefined',
      'pointerup PointerEvent 0 mouse 1 true',
      'mouseup MouseEvent 0 undefined undefined undefined',
      'click PointerEvent 1 mouse 1 false',
    ]);
  });

  it('should put the caret at the end of a text field before focusing it', () => {
    render('<input id="f" value="hello">');
    $('#f').setSelectionRange(0, 0);
    click($('#f'));
    expect([$('#f').selectionStart, document.activeElement]).toEqual([5, $('#f')]);
  });

  it("should leave a field's selection alone when the page cancels the mousedown", () => {
    render('<input id="f" value="hello">');
    $('#f').setSelectionRange(1, 3);
    $('#f').addEventListener('mousedown', (event) => event.preventDefault());
    click($('#f'));
    expect([$('#f').selectionStart, $('#f').selectionEnd]).toEqual([1, 3]);
  });

  it("should click through a component's own click()", () => {
    render('<div id="host"></div>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<button id="inner">inner</button>';
    const inner = root.querySelector('#inner') as HTMLButtonElement;
    $('#host').click = () => inner.click();
    inner.addEventListener('click', () => log.push('click inner'));
    click($('#host'));
    expect(log).toEqual(['click inner']);
  });

  it('should click an SVG element, which has no click()', () => {
    render('<svg id="icon"></svg>');
    const icon = document.querySelector('#icon') as Element;
    icon.addEventListener('click', () => log.push('click icon'));
    click(icon as HTMLElement);
    expect(log).toEqual(['click icon']);
  });
});

describe('wdioFocusForClick', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() =>
    render(`<input id="a"><button id="b"><span id="inner">b</span></button><div id="plain">plain</div>
      <label id="label" for="a">A</label><div id="box" tabindex="-1"><span id="text">text</span></div>`),
  );

  it('should move focus to the target, firing the owed change before blur', () => {
    type($('#a'), 'x');
    events.wdioFocusForClick($('#b'));
    expect(log).toEqual(['change a=x', 'blur a=x', 'focus b=']);
  });

  it('should stop when focus leaves the field, as when WebKitGTK cancels a move in a window without focus', () => {
    type($('#a'), 'x');
    // WebKit takes focus off the field and sends focusout, then cancels the move when a focusout
    // handler undoes it. jsdom doesn't cancel, so this fakes it.
    const { blur, focus } = HTMLElement.prototype;
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {
      withoutBlurOrFocus(() => {
        blur.call($('#a'));
        focus.call($('#a'));
      });
    });
    events.wdioFocusForClick($('#b'));
    expect(document.activeElement?.id).toBe('a');
    expect(log).toEqual(['change a=x']);
  });

  it('should focus the nearest focusable ancestor', () => {
    events.wdioFocusForClick($('#inner'));
    events.wdioFocusForClick($('#text'));
    expect(log).toEqual(['focus b=', 'blur b=', 'focus box']);
  });

  it('should take focus off the field when nothing there can take it', () => {
    type($('#a'), 'x');
    events.wdioFocusForClick($('#plain'));
    expect(log).toEqual(['change a=x', 'blur a=x']);
    expect(document.activeElement).toBe(document.body);
  });

  it("should take focus off the field when the click lands on the field's label", () => {
    type($('#a'), 'x');
    events.wdioFocusForClick($('#label'));
    expect(log).toEqual(['change a=x', 'blur a=x']);
  });

  it("should take focus off a field in a shadow host that doesn't delegate focus", () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="s">';
    const field = root.querySelector('#s') as HTMLInputElement;
    const shadowLog: string[] = [];
    field.addEventListener('change', () => shadowLog.push('change'));
    field.addEventListener('blur', () => shadowLog.push('blur'));
    field.focus();
    field.value = 'x';
    events.wdioRecordPendingChange(field, '');
    events.wdioFocusForClick(host);
    expect(shadowLog).toEqual(['change', 'blur']);
  });

  it("should fire change before a component's own capture blur listener", () => {
    render('<div id="host"></div><button id="b">b</button>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="s">';
    const field = root.querySelector('#s') as HTMLInputElement;
    const order: string[] = [];
    root.addEventListener('blur', () => order.push('root blur'), true);
    field.addEventListener('change', () => order.push('change'));
    field.addEventListener('blur', () => order.push('blur'));
    type(field, 'x');
    events.wdioFocusForClick($('#b'));
    expect(order).toEqual(['change', 'root blur', 'blur']);
  });

  it('should focus the shadow button a slotted label is shown in', () => {
    render('<div id="host"><span id="label">save</span></div>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<button id="inner"><slot></slot></button>';
    events.wdioFocusForClick($('#label'));
    expect(root.activeElement).toBe(root.querySelector('#inner'));
  });

  it("should leave focus where a component's own focus() sends it", () => {
    render('<div id="host"><input id="inner"></div>');
    $('#host').focus = () => $('#inner').focus();
    events.wdioFocusForClick($('#host'));
    expect(document.activeElement).toBe($('#inner'));
  });

  it('should leave focus where a focus handler hands it back', () => {
    render('<div id="wrap" tabindex="-1"><input id="f"><span id="icon">icon</span></div>');
    $('#wrap').addEventListener('focus', () => $('#f').focus());
    type($('#f'), 'x');
    events.wdioFocusForClick($('#icon'));
    expect(document.activeElement).toBe($('#f'));
  });

  it("should leave focus in a component's field when its own focus() keeps it there", () => {
    render('<div id="wrap" tabindex="-1"><my-field id="host"></my-field></div>');
    const root = $('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="inner">';
    const inner = root.querySelector('#inner') as HTMLInputElement;
    $('#host').focus = () => inner.focus();
    type(inner, 'x');
    events.wdioFocusForClick($('#host'));
    expect(root.activeElement).toBe(inner);
  });

  it('should leave focus where a focus handler passes it', () => {
    render('<div id="bar" tabindex="0"><button id="item">item</button><span id="words">text</span></div>');
    $('#bar').addEventListener('focus', () => $('#item').focus());
    events.wdioFocusForClick($('#words'));
    expect(document.activeElement).toBe($('#item'));
  });

  it('should leave focus on a focused target', () => {
    type($('#a'), 'x');
    events.wdioFocusForClick($('#a'));
    expect(log).toEqual([]);
    expect(document.activeElement).toBe($('#a'));
  });
});

describe('wdioClearElement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() =>
    render(`<input id="a" value="old"><input id="empty"><input id="ro" readonly value="r">
      <input id="dis" disabled value="d"><fieldset disabled><input id="fs" value="f"></fieldset>
      <input id="cb" type="checkbox"><select id="sel"><option>1</option></select><div id="div">text</div>`),
  );

  it.each(['#ro', '#dis', '#fs', '#cb', '#sel', '#div'])('should refuse %s as not editable', (selector) => {
    expect(events.wdioClearElement($(selector))).toBe('not editable');
    expect(log).toEqual([]);
  });

  it('should leave an empty field alone', () => {
    expect(events.wdioClearElement($('#empty'))).toBe('empty');
    expect(log).toEqual([]);
  });

  it('should focus, empty the field with change and no input, then blur, as chromedriver does', () => {
    expect(events.wdioClearElement($('#a'))).toBe('cleared');
    expect(log).toEqual(['focus a=old', 'change a=', 'blur a=']);
  });

  // jsdom has no isContentEditable, and focuses a div only with a tabindex.
  function renderEditor(html: string) {
    render(html);
    Object.defineProperty($('#ed'), 'isContentEditable', { value: true });
  }

  it('should empty a contenteditable with no input or change, then blur it, as chromedriver does', () => {
    renderEditor('<div id="ed" contenteditable="true" tabindex="0">old</div>');
    expect(events.wdioClearElement($('#ed'))).toBe('cleared');
    expect($('#ed').textContent).toBe('');
    expect(log).toEqual(['focus ed', 'blur ed']);
    expect(document.activeElement).toBe(document.body);
  });

  it('should focus and blur an empty contenteditable, firing the change another field owes, as chromedriver does', () => {
    renderEditor('<input id="f"><div id="ed" contenteditable="true" tabindex="0"></div>');
    type($('#f'), 'x');
    expect(events.wdioClearElement($('#ed'))).toBe('cleared');
    expect(log).toEqual(['change f=x', 'blur f=x', 'focus ed', 'blur ed']);
  });

  it('should take focus off another field when the element to clear cannot take it, as chromedriver does', () => {
    renderEditor('<input id="f"><div id="ed" contenteditable="true"><p id="p">text</p></div>');
    Object.defineProperty($('#p'), 'isContentEditable', { value: true });
    type($('#f'), 'x');
    expect(events.wdioClearElement($('#p'))).toBe('cleared');
    expect($('#p').textContent).toBe('');
    expect(log).toEqual(['change f=x', 'blur f=x']);
    expect(document.activeElement).toBe(document.body);
  });

  it("should blur the element a field's change handler moves focus to, as chromedriver does", () => {
    render('<input id="a" value="old"><input id="next">');
    $('#a').addEventListener('change', () => $('#next').focus());
    events.wdioClearElement($('#a'));
    expect(log).toEqual(['focus a=old', 'change a=', 'blur a=', 'focus next=', 'blur next=']);
    expect(document.activeElement).toBe(document.body);
  });

  // jsdom can't hold unparseable text in a number input; an empty one also reads ''.
  it("should empty a number input that reads '' and leave it focused, with no change, as chromedriver does", () => {
    render('<input id="num" type="number">');
    const setValue = vi.spyOn(HTMLInputElement.prototype, 'value', 'set');
    expect(events.wdioClearElement($('#num'))).toBe('cleared');
    expect(setValue).toHaveBeenCalledExactlyOnceWith('');
    expect(setValue.mock.contexts[0]).toBe($('#num'));
    expect(log).toEqual(['focus num=']);
    expect(document.activeElement).toBe($('#num'));
  });

  it("should fire the change another field owes when clearing a number input that reads '', as chromedriver does", () => {
    render('<input id="f"><input id="num" type="number">');
    type($('#f'), 'x');
    events.wdioClearElement($('#num'));
    expect(log).toEqual(['change f=x', 'blur f=x', 'focus num=']);
    expect(document.activeElement).toBe($('#num'));
  });

  it('should fire change and blur when clearing a number input holding a value, as chromedriver does', () => {
    render('<input id="num" type="number" value="5">');
    events.wdioClearElement($('#num'));
    expect(log).toEqual(['focus num=5', 'change num=', 'blur num=']);
  });

  it('should fire change when clearing a value Send Keys typed, as chromedriver does', () => {
    type($('#empty'), 'x');
    events.wdioClearElement($('#empty'));
    expect(log).toEqual(['change empty=', 'blur empty=']);
  });

  it('should fire the change another field owes before that field blurs', () => {
    type($('#empty'), 'x');
    events.wdioClearElement($('#a'));
    expect(log.slice(0, 3)).toEqual(['change empty=x', 'blur empty=x', 'focus a=old']);
  });
});

describe('wdioSetValueControl', () => {
  beforeEach(() =>
    render(`<input id="d" type="date" value="2026-01-01"><input id="ro" type="date" readonly>
      <fieldset disabled><input id="fs" type="date"></fieldset><input id="t">`),
  );

  it('should set the value with input and change at once', () => {
    expect(events.wdioSetValueControl($('#d'), '2026-10-21')).toBe('set');
    expect(log).toEqual(['focus d=2026-01-01', 'input d=2026-10-21', 'change d=2026-10-21']);
  });

  it('should restore the value and report an invalid one', () => {
    expect(events.wdioSetValueControl($('#d'), 'not a date')).toBe('invalid');
    expect($('#d').value).toBe('2026-01-01');
  });

  it.each(['#ro', '#fs'])('should refuse %s as immutable', (selector) => {
    expect(events.wdioSetValueControl($(selector), '2026-10-21')).toBe('immutable');
  });

  it('should leave other elements, and empty text, to typing', () => {
    expect(events.wdioSetValueControl($('#t'), 'x')).toBeUndefined();
    expect(events.wdioSetValueControl($('#d'), '')).toBeUndefined();
    expect(log).toEqual([]);
  });
});
