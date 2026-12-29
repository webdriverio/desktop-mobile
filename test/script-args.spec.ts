// @vitest-environment jsdom
/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'packages/dioxus-embedded-driver/src/server/handlers/script-args.js';

const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';
const SHADOW_KEY = 'shadow-6066-11e4-a52e-4f735466cecf';

const scriptArgs = new Function(`${readFileSync(join(REPO_ROOT, SOURCE), 'utf8')}\nreturn __wdioScriptArgs;`)() as (
  args: unknown[],
  vars: Record<string, string>,
) => unknown[];

const page = window as unknown as Record<string, unknown>;
const vars = { 'el-id': '__test_el', 'root-id': '__test_root' };
let element: HTMLElement;
let root: ShadowRoot;

beforeEach(() => {
  element = document.body.appendChild(document.createElement('div'));
  root = element.attachShadow({ mode: 'open' });
  page.__test_el = element;
  page.__test_root = root;
});

afterEach(() => {
  element.remove();
  delete page.__test_el;
  delete page.__test_root;
});

describe('__wdioScriptArgs', () => {
  it('should leave args without references as they are', () => {
    const args = [1, 'a', null, true, [1, { b: null }], { c: [] }];

    expect(scriptArgs(args, {})).toEqual(args);
  });

  it('should resolve element and shadow root references at any depth', () => {
    const [top, list, object] = scriptArgs(
      [{ [ELEMENT_KEY]: 'el-id' }, [{ [SHADOW_KEY]: 'root-id' }], { a: { b: [{ [ELEMENT_KEY]: 'el-id' }] } }],
      vars,
    ) as [unknown, unknown[], { a: { b: unknown[] } }];

    expect(top).toBe(element);
    expect(list[0]).toBe(root);
    expect(object.a.b[0]).toBe(element);
  });

  it.each([
    ['element', { [ELEMENT_KEY]: 'el-id' }, '__wdio_stale__'],
    ['shadow root', { [SHADOW_KEY]: 'root-id' }, '__wdio_detached__'],
  ])('should throw for a removed %s', (_, reference, error) => {
    element.remove();

    expect(() => scriptArgs([[reference]], vars)).toThrow(error);
  });

  it('should throw for an element reference the session does not know', () => {
    expect(() => scriptArgs([{ [ELEMENT_KEY]: 'unknown' }], vars)).toThrow('__wdio_stale__');
  });
});
