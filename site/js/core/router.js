// Hash router. '#/learn/1.1.1?from=today' opens the page 'learn' with
// params ['1.1.1'] and query { from: 'today' }. Refreshing never gives a 404,
// because the server only ever sees index.html.
//
// Page contract (js/pages/<id>.js):
//   export async function render(root, ctx) { ...; return cleanup? }
//   ctx = { page, params, query, navigate, isCurrent }
//   - root is an empty element. Fill it.
//   - Throw (or let a loader throw) and the shell shows a clear error with "Try again".
//   - Return a function to clean up timers and listeners when the user leaves.
//   - After a slow await, check ctx.isCurrent() before you touch anything outside root.

import { DEFAULT_PAGE, findPage } from './pages.js';
import { clear, errorState, h, loadingState } from './ui.js';

const safeDecode = (text) => {
  try { return decodeURIComponent(text); } catch { return text; }
};

export function parseHash(hash) {
  const raw = String(hash ?? '').replace(/^#\/?/, '');
  const cut = raw.indexOf('?');
  const path = cut === -1 ? raw : raw.slice(0, cut);
  const query = Object.fromEntries(new URLSearchParams(cut === -1 ? '' : raw.slice(cut + 1)));
  const [id, ...params] = path.split('/').filter(Boolean).map(safeDecode);
  return { id: id ?? DEFAULT_PAGE, params, query };
}

export function buildHash(id, params = [], query = {}) {
  const path = [id, ...params].map(encodeURIComponent).join('/');
  const search = new URLSearchParams(query).toString();
  return `#/${path}${search ? `?${search}` : ''}`;
}

export function navigate(id, params, query) {
  location.hash = buildHash(id, params, query);
}

function loadPageCss(id) {
  const key = `page-css-${id}`;
  if (document.getElementById(key)) return Promise.resolve();
  return new Promise((resolve) => {
    // A missing stylesheet must not block the page, so an error also resolves.
    // Remove a failed link so a later visit can try again once the connection is back.
    const link = h('link', {
      id: key, rel: 'stylesheet', href: `css/pages/${id}.css`, onload: resolve,
      onerror: () => { link.remove(); resolve(); },
    });
    document.head.append(link);
  });
}

/** Loads the code of a page. A browser remembers a failed download, so only a reload can try again. */
const loadPage = (id) => import(`../pages/${id}.js`).catch((error) => {
  throw Object.assign(new Error(error.message), { needsReload: true, userMessage: 'This page did not download. Check your connection, then try again. Your saved progress is safe.' });
});

export function startRouter({ main, onChange = () => {} }) {
  let visit = 0;
  let cleanup = null;

  async function show({ moveFocus }) {
    const mine = ++visit;
    const isCurrent = () => mine === visit;
    const { id, params, query } = parseHash(location.hash);
    const page = findPage(id);

    try { cleanup?.(); } catch (error) { console.error(error); }
    cleanup = null;
    onChange({ page, params, query });
    document.title = `${page ? page.title : 'Page not found'} | AIF-C01 Study Hub`;

    const root = h('div', { class: `page page-${page ? page.id : 'missing'}` });
    clear(main).append(loadingState());

    try {
      if (page) {
        const [module] = await Promise.all([loadPage(page.id), loadPageCss(page.id)]);
        if (!isCurrent()) return;
        const result = await module.render(root, { page, params, query, navigate, isCurrent });
        if (!isCurrent()) {
          if (typeof result === 'function') result();
          return;
        }
        if (typeof result === 'function') cleanup = result;
      } else {
        root.append(errorState({
          title: 'Page not found',
          message: `There is no page called "${id}".`,
          action: h('a', { class: 'button', href: '#/today' }, 'Go to Today'),
        }));
      }
    } catch (error) {
      if (!isCurrent()) return;
      console.error(error);
      clear(root).append(errorState({
        title: `${page.title} could not open`,
        message: error?.userMessage ?? 'Something went wrong while opening this page.',
        details: error?.message,
        action: h('button', { type: 'button', class: 'button', onclick: () => (error?.needsReload ? location.reload() : show({ moveFocus: true })) }, 'Try again'),
      }));
    }

    clear(main).append(root);
    if (moveFocus) {
      window.scrollTo(0, 0);
      const heading = main.querySelector('h1');
      if (heading) heading.tabIndex = -1;
      (heading ?? main).focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', () => show({ moveFocus: true }));
  show({ moveFocus: false });
  /** Draws the open page again, for example on a new day. Pages save their work as it happens, so nothing is lost. */
  return { refresh: ({ moveFocus = false } = {}) => show({ moveFocus }) };
}
