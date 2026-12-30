import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DEFAULT_PAGE, GROUPS, PAGES } from '../../site/js/core/pages.js';
import { buildHash, parseHash } from '../../site/js/core/router.js';
import { parseInline } from '../../site/js/core/ui.js';

const site = new URL('../../site/', import.meta.url);
const read = (path) => readFile(new URL(path, site), 'utf8');

test('every page has a code file with render() and a style file', async () => {
  assert.equal(PAGES.length, 21);
  assert.equal(new Set(PAGES.map((page) => page.id)).size, PAGES.length);
  for (const page of PAGES) {
    const module = await import(new URL(`js/pages/${page.id}.js`, site));
    assert.equal(typeof module.render, 'function', page.id);
    await read(`css/pages/${page.id}.css`);
    assert.ok(page.group === null || GROUPS.includes(page.group), page.id);
  }
});

test('there are no page files that the menu does not know', async () => {
  const ids = PAGES.map((page) => page.id).sort();
  assert.deepEqual((await readdir(new URL('js/pages/', site))).map((name) => name.replace('.js', '')).sort(), ids);
  assert.deepEqual((await readdir(new URL('css/pages/', site))).map((name) => name.replace('.css', '')).sort(), ids);
});

test('hash routes', () => {
  assert.deepEqual(parseHash(''), { id: DEFAULT_PAGE, params: [], query: {} });
  assert.deepEqual(parseHash('#/'), { id: DEFAULT_PAGE, params: [], query: {} });
  assert.deepEqual(parseHash('#/learn/1.1.1?from=today'), { id: 'learn', params: ['1.1.1'], query: { from: 'today' } });
  assert.deepEqual(parseHash('#/search?q=a%3Fb%20%26c'), { id: 'search', params: [], query: { q: 'a?b &c' } });
  assert.equal(parseHash('#/%E0%A4%A').id, '%E0%A4%A');
  assert.deepEqual(parseHash(buildHash('learn', ['a/b'], { q: 'x&y' })), { id: 'learn', params: ['a/b'], query: { q: 'x&y' } });
});

test('index.html and css use relative links, so the sub-path works', async () => {
  const html = await read('index.html');
  for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) assert.doesNotMatch(link, /^\//, link);
  assert.doesNotMatch(await read('css/base.css'), /url\(\s*['"]?\//);
  assert.match(html, /Not affiliated with or endorsed by AWS/);
});

test('text can never become code: a strict policy, and no unsafe calls', async () => {
  const [, policy] = (await read('index.html')).match(/Content-Security-Policy" content="([^"]+)"/);
  assert.match(policy, /^default-src 'self';/);
  assert.doesNotMatch(policy, /unsafe|https?:|\*|data:|blob:/);
  for (const name of await readdir(new URL('js/', site), { recursive: true })) {
    if (!name.endsWith('.js')) continue;
    assert.doesNotMatch(await read(`js/${name}`), /\b(?:innerHTML|outerHTML|insertAdjacentHTML|srcdoc|DOMParser)\b|document\.write|\beval\(|new Function|javascript:/, name);
  }
});

test('sw.js has the build marker that deploy.yml replaces', async () => {
  assert.match(await read('sw.js'), /'__BUILD_ID__'/);
  assert.match(await readFile(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8'), /__BUILD_ID__/);
});

test('rich text: bold, code and safe links only', () => {
  assert.deepEqual(parseInline('a **b** `c` [d](https://e.com)'), [
    { type: 'text', text: 'a ' }, { type: 'bold', text: 'b' }, { type: 'text', text: ' ' },
    { type: 'code', text: 'c' }, { type: 'text', text: ' ' }, { type: 'link', text: 'd', href: 'https://e.com' },
  ]);
  for (const text of ['[x](javascript:alert(1))', '<b>x</b>', '2 * 3 ** 4']) assert.deepEqual(parseInline(text), [{ type: 'text', text }]);
});
