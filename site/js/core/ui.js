// Small DOM helpers shared by every page. Text always goes in as text, never as
// HTML, so content and user input cannot inject code.

/** h('a', { class: 'button', href: '#/quiz' }, 'Start quiz') */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    // Through the style object, because the content security policy refuses style attributes.
    if (name === 'style') element.style.cssText = value;
    else if (name.startsWith('on') && typeof value === 'function') element.addEventListener(name.slice(2), value);
    else element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export function clear(element) {
  element.replaceChildren();
  return element;
}

// --- Rich text -------------------------------------------------------------
// Content may use **bold**, `code` and [text](https://link). Nothing else.

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+|#\/[^\s)]*)\)/g;

/** Splits text into tokens. No DOM, so it can be tested. */
export function parseInline(text) {
  const tokens = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) tokens.push({ type: 'text', text: text.slice(last, match.index) });
    if (match[1] !== undefined) tokens.push({ type: 'bold', text: match[1] });
    else if (match[2] !== undefined) tokens.push({ type: 'code', text: match[2] });
    else tokens.push({ type: 'link', text: match[3], href: match[4] });
    last = match.index + match[0].length;
  }
  if (last < text.length) tokens.push({ type: 'text', text: text.slice(last) });
  return tokens;
}

/** A link to another site. It opens in a new tab, shows an arrow, and says so to a screen reader. */
export const external = (href, ...label) => h('a', { class: 'external', href, rel: 'noopener', target: '_blank' },
  ...label, h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));

/** One line of content -> array of nodes. */
export function inline(text) {
  return parseInline(text).map((token) => {
    if (token.type === 'bold') return h('strong', {}, token.text);
    if (token.type === 'code') return h('code', {}, token.text);
    if (token.type === 'link') return token.href.startsWith('#') ? h('a', { href: token.href }, token.text) : external(token.href, token.text);
    return token.text;
  });
}

/** Text with blank lines between paragraphs -> array of <p>. */
export const paragraphs = (text) => text.split(/\n{2,}/).map((part) => h('p', {}, inline(part)));

// --- Page parts --------------------------------------------------------------

const ICONS = {
  check: 'm5 12.5 4.5 4.5L19 7.5',
  cross: 'M6 6l12 12M18 6 6 18',
  alert: 'M12 4 2.8 20h18.4zM12 10v4.5M12 17.2v.3',
  info: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5M12 7.8v.3',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

export const pageHeader = (title, about) =>
  h('header', { class: 'page-header' }, h('h1', {}, title), about && h('p', { class: 'lead' }, about));

export const loadingState = (message = 'Loading…') =>
  h('div', { class: 'state', role: 'status' }, h('p', {}, message));

/** Nothing to show yet. Say why, and what to do next. */
export const emptyState = ({ title, message, action }) =>
  h('div', { class: 'state' }, h('h2', {}, title), message && h('p', {}, message), action);

export const errorState = ({ title, message, details, action }) =>
  h('div', { class: 'state state-error', role: 'alert' },
    h('h1', {}, icon('alert'), title),
    h('p', {}, message),
    action,
    details && h('details', {}, h('summary', {}, 'Technical details'), h('code', {}, details)));

/** kind: 'info' | 'warning' | 'correct' | 'wrong'. The label repeats the colour in words. */
export function notice(kind, content) {
  const [name, label] = {
    info: ['info', 'Note'], warning: ['alert', 'Warning'], correct: ['check', 'Correct'], wrong: ['cross', 'Wrong'],
  }[kind];
  return h('div', { class: `notice notice-${kind}` }, icon(name), h('div', {}, h('strong', {}, `${label}: `), content));
}

/**
 * The "Verify" badge. Shown when a fact was not checked, or when an exam change
 * touched the objective. Returns null when no badge is needed.
 * @param item  any content item
 * @param flags the `flags` list from review-flags.json
 */
export function verifyBadge(item, flags = []) {
  const flag = flags.find((entry) => item.objectiveIds?.includes(entry.objectiveId));
  if (item.status !== 'needs-review' && !flag) return null;
  const why = flag ? `The exam guide changed: ${flag.reason}` : 'This was not checked against an AWS page yet.';
  return h('span', { class: 'badge badge-verify', title: why }, icon('alert'), 'Verify', h('span', { class: 'visually-hidden' }, `. ${why}`));
}

/**
 * The answer sheet: one row per task, one bubble per objective.
 * @param syllabus loaded syllabus.json
 * @param stateOf  (objectiveId) => 'empty' | 'part' | 'full'
 * @param words    what each state means, e.g. { empty: 'not started', part: 'started', full: 'mastered' }
 */
export function answerSheet(syllabus, stateOf, words) {
  return h('div', { class: 'sheet' }, syllabus.domains.map((domain) =>
    h('section', { class: 'sheet-domain', 'aria-labelledby': `sheet-${domain.id}` },
      h('h2', { id: `sheet-${domain.id}` }, domain.title, h('span', { class: 'sheet-weight' }, ` ${domain.weight}%`)),
      domain.tasks.map((task) => h('div', { class: 'sheet-row' },
        h('span', { class: 'sheet-task', title: task.title }, task.id),
        h('ol', {}, task.objectives.map((objective, index) => {
          const state = stateOf(objective.id);
          return h('li', {}, h('a', {
            class: `bubble bubble-${state}`,
            href: `#/learn/${objective.id}`,
            title: `${objective.id} ${objective.title}`,
            'aria-label': `${objective.id} ${objective.title}, ${words[state]}`,
          }, h('span', {}, String(index + 1))));
        })))))));
}

/** The first version of a page that a later package builds. */
export function comingSoon(root, page, ...extra) {
  root.append(
    pageHeader(page.title, page.about),
    h('div', { class: 'state' }, h('h2', {}, 'Coming soon'), h('p', {}, 'This page is not built yet.'), ...extra),
  );
}

// --- Actions -----------------------------------------------------------------

let toastTimer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('visible'), 4000);
}

/** Copies text and tells the user. Returns true when it worked. */
export async function copyText(text, doneMessage = 'Copied. Paste it into Claude.') {
  try {
    await navigator.clipboard.writeText(text);
    toast(doneMessage);
    return true;
  } catch {
    toast('Your browser blocked copying. Select the text and copy it by hand.');
    return false;
  }
}
