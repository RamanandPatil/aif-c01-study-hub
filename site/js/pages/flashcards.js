// Flip cards with spaced review, and an export to Anki.
import { indexSyllabus, loadFlashcards, loadSyllabus } from '../core/data.js';
import { dayString, daysBetween } from '../core/dates.js';
import { ID_PATTERNS, domainOf, mainObjective } from '../core/ids.js';
import { sourceList } from '../core/references.js';
import { applyReview, dueItems, dueOn, goalOf, interleave, recordCard } from '../core/review.js';
import { shuffle } from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, h, inline, pageHeader, parseInline, toast, verifyBadge } from '../core/ui.js';
import { choices, loadForObjectives, objectivesIn, reviewFlags, save, scopeOptions } from './quiz.js';

export const NEW_CARDS_A_DAY = 20;
const GRADES = [['again', 'Again'], ['hard', 'Hard'], ['good', 'Good'], ['easy', 'Easy']];

/** How many cards were new today, in all sessions together. */
const newToday = (progress, today) => (progress.newCards?.day === today ? progress.newCards.ids.length : 0);

/** Cards that are due (oldest first), then new cards, up to `newLimit` a day. */
export function cardQueue(cards, progress, { today = dayString(), newLimit = NEW_CARDS_A_DAY } = {}) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  const due = dueItems(progress.reviews, today, goalOf(progress).examDate).map((id) => byId.get(id)).filter(Boolean);
  const fresh = cards.filter((card) => !progress.reviews[card.id]);
  const limit = Math.max(0, newLimit - newToday(progress, today));
  return { due, fresh: fresh.slice(0, limit), newLeft: Math.max(0, fresh.length - limit) };
}

/** Everything for today: due cards of any topic, and new cards of finished lessons. */
export async function todaysCards(progress, today = dayString()) {
  const dueObjectives = dueItems(progress.reviews, today, goalOf(progress).examDate).map((id) => id.match(ID_PATTERNS.flashcard)?.[1]).filter(Boolean);
  const finished = Object.keys(progress.lessons).filter((id) => progress.lessons[id].completedAt);
  const cards = await loadForObjectives(loadFlashcards, [...new Set([...dueObjectives, ...finished])]);
  const { due } = cardQueue(cards, progress, { today });
  const { fresh } = cardQueue(cards.filter((card) => finished.includes(mainObjective(card))), progress, { today });
  return { due, fresh };
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text) => text.replace(/[&<>"]/g, (char) => ESCAPES[char]);
const toHtml = (text) => parseInline(text).map((token) => {
  const inner = escapeHtml(token.text);
  if (token.type === 'bold') return `<b>${inner}</b>`;
  if (token.type === 'code') return `<code>${inner}</code>`;
  if (token.type === 'link') return `<a href="${escapeHtml(token.href)}">${inner}</a>`;
  return inner;
}).join('').replace(/\n/g, '<br>');
const csvField = (text) => `"${text.replace(/"/g, '""')}"`;

/**
 * Anki text import (2.1.54 or newer reads the # lines). The front is the first field,
 * so a second import updates a card in place and keeps its schedule in Anki.
 */
export function ankiCsv(cards) {
  const rows = cards.map((card) => [
    toHtml(card.front), toHtml(card.back),
    ['AIF-C01', `D${domainOf(mainObjective(card))}`, mainObjective(card), card.id, ...(card.status === 'needs-review' ? ['verify'] : [])].join(' '),
  ].map(csvField).join(','));
  return ['#separator:Comma', '#html:true', '#columns:Front,Back,Tags', '#tags column:3', ...rows].join('\n') + '\n';
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const inDays = (count) => (count <= 0 ? 'today' : count === 1 ? 'tomorrow' : `in ${count} days`);

export async function render(root, { page, params, query, isCurrent }) {
  const syllabus = await loadSyllabus();
  const { objectives } = indexSyllabus(syllabus);
  const flags = await reviewFlags();
  const host = h('div', {});
  const today = dayString();
  let onKey = null;
  function keydown(event) {
    if (onKey && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest('input, select, textarea')) onKey(event);
  }

  function study(cards, daily) {
    const queue = [...cards];
    const total = cards.length;
    const againIds = new Set();
    let done = 0;

    function finish() {
      onKey = null;
      if (daily) {
        save((progress) => {
          const day = dayString(); // the page can be open since yesterday
          if (progress.daily?.day !== day) progress.daily = { day, done: [] };
          if (!progress.daily.done.includes('cards')) progress.daily.done.push('cards');
        });
      }
      const heading = h('h2', { tabindex: '-1' }, 'All cards done');
      clear(host).append(h('div', { class: 'state' }, heading,
        h('p', {}, `${total} ${total === 1 ? 'card' : 'cards'} reviewed. ${againIds.size ? `${againIds.size} needed "Again" and come back tomorrow.` : 'You knew every card.'}`),
        h('div', { class: 'row' }, daily
          ? h('a', { class: 'button', href: '#/today' }, 'Continue today\'s session')
          : h('button', { type: 'button', class: 'button', onclick: () => setup() }, 'Choose more cards'))));
      heading.focus({ preventScroll: true });
    }

    function show() {
      const card = queue[0];
      if (!card) { finish(); return; }
      const box = h('div', { class: 'flashcard' });
      const front = h('div', { class: 'front', tabindex: '-1' }, h('p', {}, inline(card.front)));
      const flip = h('button', { type: 'button', class: 'button', onclick: reveal }, 'Show answer');
      onKey = (event) => { if (event.key === ' ' && event.target.tagName !== 'BUTTON' && event.target.tagName !== 'A') { event.preventDefault(); reveal(); } };

      function reveal() {
        const record = store.get().reviews[card.id] ?? null;
        const { examDate } = goalOf(store.get());
        const grade = (value) => {
          save((progress) => recordCard(progress, card.id, value));
          queue.shift();
          if (value === 'again') { againIds.add(card.id); queue.push(card); } else done += 1;
          show();
        };
        const back = h('div', { class: 'back', tabindex: '-1' }, h('p', {}, inline(card.back)),
          h('div', { class: 'row' }, verifyBadge(card, flags), h('a', { class: 'link-row', href: `#/learn/${mainObjective(card)}` }, `Lesson ${mainObjective(card)}`)),
          sourceList(card.sourceUrls));
        flip.replaceWith(h('div', { class: 'grades', role: 'group', 'aria-label': 'How well did you know it?' }, GRADES.map(([value, label], i) =>
          h('button', { type: 'button', class: `button${value === 'good' ? '' : ' button-quiet'}`, onclick: () => grade(value) },
            h('span', {}, label), h('small', {}, value === 'again' ? 'repeat now' : inDays(daysBetween(today, dueOn(applyReview(record, value, { today, examDate }), examDate))),
              h('span', { class: 'key', 'aria-hidden': 'true' }, ` (${i + 1})`))))));
        box.append(back);
        back.focus({ preventScroll: true });
        onKey = (event) => { const picked = GRADES[Number(event.key) - 1]; if (picked) grade(picked[0]); };
      }
      box.append(front);
      clear(host).append(h('section', { class: 'deck' }, h('p', { class: 'question-count', role: 'status' }, `${done} of ${total} done`), box, flip));
      front.focus({ preventScroll: true });
      if (host.getBoundingClientRect().top < 60) host.scrollIntoView();
    }
    show();
  }

  function setup() {
    const progress = store.get();
    const status = h('p', { role: 'status' });
    const select = h('select', { id: 'card-scope', name: 'scope' }, scopeOptions(syllabus, [
      ['today', 'Today: due, and new from finished lessons'], ['weak', 'My weak areas'], ['all', 'Whole exam']],
    objectivesIn(params[0], objectives, progress) ? params[0] : 'today'));
    const chosen = () => {
      const scope = select.value;
      return scope === 'today' ? todaysCards(store.get(), today).then(({ due, fresh }) => [...due, ...fresh])
        : loadForObjectives(loadFlashcards, objectivesIn(scope, objectives, store.get()));
    };
    const guarded = (run) => async (event) => {
      event.preventDefault();
      const button = event.submitter ?? event.currentTarget;
      button.disabled = true;
      status.textContent = '';
      try { await run(); } catch (error) {
        console.error(error);
        status.textContent = error.userMessage ?? 'The cards could not load. Try again.';
      }
      button.disabled = false;
    };
    const form = h('form', {
      class: 'setup',
      onsubmit: guarded(async () => {
        const which = new FormData(form).get('which');
        const cards = await chosen();
        if (!isCurrent()) return;
        const { due, fresh } = cardQueue(cards, store.get(), { today });
        const limitReached = newToday(store.get(), today) >= NEW_CARDS_A_DAY;
        const list = which === 'all' && select.value !== 'today' ? interleave(shuffle(cards)) : [...due, ...fresh];
        if (list.length) study(list, select.value === 'today');
        else if (limitReached && (cards.length || select.value === 'today')) {
          status.textContent = `Nothing is due. You have seen ${NEW_CARDS_A_DAY} new cards today, so other new cards wait until tomorrow.${select.value === 'today' ? '' : ' Choose "All cards" to practise anyway.'}`;
        } else if (!cards.length) {
          status.textContent = select.value === 'today' ? 'Nothing is due. Finish a lesson to add its cards, or choose a topic.'
            : select.value === 'weak' ? 'You have no weak areas yet, or they have no cards.' : 'There are no cards for this topic yet.';
        } else status.textContent = 'Nothing is due in this topic. Choose "All cards" to practise anyway.';
      }),
    },
    h('div', { class: 'field' }, h('label', { for: 'card-scope' }, 'Topic'), select),
    choices('Cards', 'which', [['due', 'Due and new'], ['all', 'All cards, also when not due']], params[0] ? 'all' : 'due'),
    status,
    h('button', { type: 'submit', class: 'button' }, 'Start'));

    clear(host).append(form,
      h('h2', { class: 'sheet-title' }, 'Export to Anki'),
      h('p', {}, 'Downloads the cards of the topic above. In Anki, choose File, then Import, with the note type Basic. If you import again, cards with the same front are updated.'),
      h('button', {
        type: 'button', class: 'button button-quiet',
        onclick: guarded(async () => {
          const cards = await chosen();
          if (!isCurrent()) return;
          if (!cards.length) { status.textContent = 'There are no cards to export for this topic.'; toast('No cards to export.'); return; }
          download(`aif-c01-cards-${select.value}.csv`, ankiCsv(cards), 'text/csv;charset=utf-8');
          toast(`${cards.length} cards exported.`);
        }),
      }, 'Download CSV'));
  }

  root.append(pageHeader(page.title, page.about), host);
  setup();
  if (query.session === 'today') {
    const { due, fresh } = await todaysCards(store.get(), today);
    if (!isCurrent()) return;
    if (due.length + fresh.length) study([...due, ...fresh], true);
  }
  document.addEventListener('keydown', keydown);
  return () => { onKey = null; document.removeEventListener('keydown', keydown); };
}
