// Mnemonics, and the "clue word to answer" trainer: say the answer first, then look.
import { active, loadMnemonics, loadSyllabus } from '../core/data.js';
import { domainOf, mainObjective } from '../core/ids.js';
import { sourceList } from '../core/references.js';
import { shuffle } from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, h, inline, pageHeader, verifyBadge } from '../core/ui.js';
import { lessonLinks, nothingYet } from './compare.js';
import { reviewFlags, save } from './quiz.js';

export const ROUND = 10;

/** The clues of a round: the ones missed last time first, then a random choice. */
export function pickClues(clues, missed, count = ROUND, random = Math.random) {
  const again = new Set(missed);
  return shuffle(clues, random).sort((a, b) => again.has(b.id) - again.has(a.id)).slice(0, count);
}

const missedIds = () => store.get().sessions.memory?.missed ?? [];

export async function render(root, { page }) {
  const [file, syllabus, flags] = await Promise.all([loadMnemonics(), loadSyllabus(), reviewFlags()]);
  const clues = active(file.clueWords ?? []);
  const mnemonics = active(file.items);
  const inDomain = (domain) => (item) => domain === 'all' || `D${domainOf(mainObjective(item))}` === domain;
  root.append(pageHeader(page.title, page.about));
  if (!clues.length && !mnemonics.length) { root.append(nothingYet()); return; }

  const trainer = h('div', { class: 'trainer' });
  const list = h('div', {});
  const select = h('select', { id: 'memory-domain', onchange: () => { drawList(); ready(); } }, h('option', { value: 'all' }, 'Whole exam'),
    syllabus.domains.map((domain) => h('option', { value: domain.id }, `${domain.id} ${domain.title}`)));

  function ready() {
    const pool = clues.filter(inDomain(select.value));
    const waiting = pool.filter((clue) => missedIds().includes(clue.id)).length;
    clear(trainer).append(
      h('p', {}, 'Read the clue and say the answer aloud before you look. That is harder than choosing from a list, and you remember more.'),
      h('p', {}, `${pool.length} clues for this topic.${waiting ? ` ${waiting} that you missed come first.` : ''}`),
      h('button', { type: 'button', class: 'button', disabled: !pool.length, onclick: () => play(pickClues(pool, missedIds())) }, `Start ${Math.min(ROUND, pool.length)} clues`));
  }

  function play(round) {
    const queue = [...round];
    const missed = new Set();
    let known = 0;

    function mark(clue, knew) {
      queue.shift();
      if (knew) known += 1; else { missed.add(clue.id); queue.push(clue); }
      save((progress) => {
        const ids = new Set(progress.sessions.memory?.missed ?? []);
        // Known only on the second try is still a miss: it comes first in the next round.
        if (!knew) ids.add(clue.id); else if (!missed.has(clue.id)) ids.delete(clue.id);
        progress.sessions.memory = { missed: [...ids] };
      });
      next();
    }

    function next() {
      const clue = queue[0];
      if (!clue) { finish(); return; }
      const heading = h('h3', { class: 'question-count', tabindex: '-1' }, `${known} of ${round.length} known`);
      const card = h('div', { class: 'clue-card' }, h('p', { class: 'clue' }, inline(clue.clue)));
      const show = h('button', {
        type: 'button', class: 'button',
        onclick() {
          const answer = h('div', { class: 'clue-answer', tabindex: '-1' },
            h('p', { class: 'clue' }, h('strong', {}, inline(clue.answer))), h('p', {}, inline(clue.why)),
            verifyBadge(clue, flags), lessonLinks(clue.objectiveIds), sourceList(clue.sourceUrls));
          card.append(answer);
          show.replaceWith(h('div', { class: 'row', role: 'group', 'aria-label': 'Did you know it?' },
            h('button', { type: 'button', class: 'button', onclick: () => mark(clue, true) }, 'I knew it'),
            h('button', { type: 'button', class: 'button button-quiet', onclick: () => mark(clue, false) }, 'I did not know it')));
          answer.focus({ preventScroll: true });
        },
      }, 'Show the answer');
      clear(trainer).append(heading, card, show);
      heading.focus({ preventScroll: true });
      if (trainer.getBoundingClientRect().top < 60) trainer.scrollIntoView();
    }

    function finish() {
      const heading = h('h3', { tabindex: '-1' }, 'Round done');
      const wrong = round.filter((clue) => missed.has(clue.id));
      clear(trainer).append(heading,
        h('p', {}, `You knew ${round.length - wrong.length} of ${round.length} at the first try.`),
        wrong.length > 0 && h('ul', {}, wrong.map((clue) => h('li', {}, inline(clue.clue), ': ', h('strong', {}, inline(clue.answer))))),
        h('button', { type: 'button', class: 'button', onclick: () => play(pickClues(clues.filter(inDomain(select.value)), missedIds())) }, 'Next round'));
      heading.focus({ preventScroll: true });
    }
    next();
  }

  function drawList() {
    const found = mnemonics.filter(inDomain(select.value));
    clear(list).append(...(found.length ? found.map((item) => h('article', { class: 'mnemonic' },
      h('h3', {}, item.title, ' ', verifyBadge(item, flags)),
      h('p', { class: 'hook' }, inline(item.hook)), h('p', {}, inline(item.explains)), lessonLinks(item.objectiveIds), sourceList(item.sourceUrls)))
      : [h('p', {}, 'No mnemonic for this topic. Each lesson has its own memory hook.')]));
  }

  root.append(h('div', { class: 'field' }, h('label', { for: 'memory-domain' }, 'Topic'), select),
    h('h2', { class: 'group-title' }, 'Clue word trainer'), trainer, h('h2', { class: 'group-title' }, 'Mnemonics'), list);
  ready();
  drawList();
}
