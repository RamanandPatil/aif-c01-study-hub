// Comparison tables with their deciding clue and test questions. Also exports the small
// parts that every reference page uses. Their styles are in css/pages/compare.css.
import { active, loadComparisons, loadSyllabus } from '../core/data.js';
import { sourceList } from '../core/references.js';
import { pickQuestions } from '../core/review.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, icon, inline, pageHeader, verifyBadge } from '../core/ui.js';
import { newSession, playQuestions, resultView, reviewFlags } from './quiz.js';

const DRILL_COUNT = 10;

// --- Parts for the reference pages ---------------------------------------------------

export const crumb = (page, here) => h('p', { class: 'crumb' }, h('a', { href: `#/${page.id}` }, page.title), ` / ${here}`);

/** A list of links: [{ href, title, text, tag }]. */
export const linkList = (entries) => h('ul', { class: 'link-list' }, entries.map(({ href, title, text, tag }) =>
  h('li', {}, h('a', { href }, h('span', {}, h('strong', {}, title), text && h('span', { class: 'link-text' }, text)), tag))));

export const lessonLinks = (objectiveIds) => h('div', { class: 'chips' }, h('span', {}, objectiveIds.length === 1 ? 'Lesson' : 'Lessons'),
  objectiveIds.map((id) => h('a', { class: 'chip', href: `#/learn/${id}`, 'aria-label': `Open lesson ${id}` }, id)));

/** The end of every item: badge, lessons and AWS sources. */
export const itemFooter = (item, flags) => [
  verifyBadge(item, flags),
  item.objectiveIds.length > 0 && lessonLinks(item.objectiveIds),
  sourceList(item.sourceUrls),
];

export function notFound(root, page, id) {
  root.append(pageHeader(page.title), emptyState({
    title: 'Not found', message: `There is nothing here called "${id}".`,
    action: h('a', { class: 'button', href: `#/${page.id}` }, `See all of ${page.title}`),
  }));
}

export const nothingYet = () => emptyState({ title: 'Nothing here yet', message: 'This content is not written yet.' });

/** Links to the item before and after. */
export function pager(page, items, item) {
  const at = items.indexOf(item);
  const link = (other, word) => other && h('a', { class: 'button button-quiet', href: `#/${page.id}/${other.id}` }, `${word}: ${other.title}`);
  return h('nav', { class: 'row pager', 'aria-label': 'Previous and next' }, link(items[at - 1], 'Previous'), link(items[at + 1], 'Next'));
}

// --- Compare ---------------------------------------------------------------------------

/** How many questions of a set the learner knows now. A guess does not count. */
export function setResult(set, progress) {
  const last = new Map();
  for (const attempt of progress.attempts) last.set(attempt.itemId, attempt);
  const answers = active(set.questions).map((question) => last.get(question.id));
  return {
    total: answers.length,
    answered: answers.filter(Boolean).length,
    known: answers.filter((attempt) => attempt?.correct && attempt.confidence !== 'guess').length,
  };
}

function resultTag({ total, answered, known }) {
  if (!answered) return h('span', { class: 'badge' }, 'Not tested');
  return h('span', { class: `badge${known === total ? ' badge-good' : ''}` }, known === total && icon('check'), `${known} of ${total} known`);
}

/** On a phone the CSS stacks the cells, and each cell shows its column name. The roles keep it a table for screen readers. */
const table = (set) => h('table', { class: `compare-table columns-${set.columns.length}`, role: 'table' },
  h('caption', { class: 'visually-hidden' }, set.title),
  h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td', { role: 'cell' }), set.columns.map((name) => h('th', { scope: 'col', role: 'columnheader' }, inline(name))))),
  h('tbody', { role: 'rowgroup' }, set.rows.map((row) => h('tr', { role: 'row' },
    h('th', { scope: 'row', role: 'rowheader' }, inline(row.aspect)),
    row.values.map((value, i) => h('td', { role: 'cell' }, h('span', { class: 'cell-name', 'aria-hidden': 'true' }, inline(set.columns[i])), h('span', {}, inline(value))))))));

export async function render(root, { page, params }) {
  const [file, syllabus, flags] = await Promise.all([loadComparisons(), loadSyllabus(), reviewFlags()]);
  const sets = active(file.items);
  const host = h('div', {});

  function test(questions, back) {
    playQuestions(host, {
      questions, session: newSession(questions), flags, mode: 'practice', source: 'compare',
      onFinish: (result) => clear(host).append(resultView(result, {
        syllabus, flags, actions: [back, h('a', { class: 'button button-quiet', href: '#/mistakes' }, 'Open Mistakes')],
      })),
    });
    const heading = host.querySelector('h2');
    heading.focus({ preventScroll: true });
    host.scrollIntoView();
  }

  const focusHeading = () => {
    const heading = root.querySelector('h1');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  };

  if (params[0]) {
    const set = sets.find((entry) => entry.id === params[0]);
    if (!set) { notFound(root, page, params[0]); return; }
    const show = () => {
      const setQuestions = active(set.questions);
      clear(host).append(...[
        h('div', { class: 'table-scroll' }, table(set)),
        h('div', { class: 'deciding' }, h('h2', {}, 'The deciding clue'), h('p', {}, inline(set.decidingClue))),
        setQuestions.length > 0 && h('div', { class: 'row' }, h('button', {
          type: 'button', class: 'button',
          onclick: () => test(pickQuestions(setQuestions, setQuestions.length, { progress: store.get() }),
            h('button', { type: 'button', class: 'button', onclick: () => { show(); window.scrollTo(0, 0); focusHeading(); } }, 'Back to the table')),
        }, `Answer ${setQuestions.length} questions`), resultTag(setResult(set, store.get()))),
        ...itemFooter(set, flags),
        pager(page, sets, set),
      ].filter(Boolean));
    };
    root.append(crumb(page, 'Table'), h('h1', {}, set.title), host);
    show();
    return;
  }

  root.append(pageHeader(page.title, page.about), host);
  if (!sets.length) { host.append(nothingYet()); return; }
  const list = () => {
    const progress = store.get();
    const allQuestions = sets.flatMap((set) => active(set.questions));
    clear(host).append(...[
      allQuestions.length > 0 && h('button', {
        type: 'button', class: 'button',
        onclick: () => test(pickQuestions(allQuestions, DRILL_COUNT, { progress: store.get() }),
          h('button', { type: 'button', class: 'button', onclick: () => { list(); window.scrollTo(0, 0); focusHeading(); } }, 'Back to the list')),
      }, `Mixed drill: ${Math.min(DRILL_COUNT, allQuestions.length)} questions`),
      linkList(sets.map((set) => ({ href: `#/compare/${set.id}`, title: set.title, tag: resultTag(setResult(set, progress)) }))),
    ].filter(Boolean));
  };
  list();
}
