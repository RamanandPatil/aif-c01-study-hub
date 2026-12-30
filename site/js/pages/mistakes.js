// Every wrong or guessed answer with its fix, and a retest with a different question.
import { loadQuestions, loadSyllabus } from '../core/data.js';
import { mainObjective } from '../core/ids.js';
import { shuffle } from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, icon, inline, notice, pageHeader, toast } from '../core/ui.js';
import { findQuestions, loadForObjectives, newSession, playQuestions, questionReview, resultView, reviewFlags } from './quiz.js';

const RETEST_LIMIT = 10;

/**
 * Chooses one practice question for each mistake: a different question on the same
 * objective, new ones first. Falls back to the same question when there is no other.
 * @param mistakes [{ id, objectiveId }]
 * @param pool     active practice questions
 * @param original Map of mistake ID to its own question
 * @returns {{question: object, mistakeId: string}[]}
 */
export function chooseRetests(mistakes, pool, original, progress, random = Math.random) {
  const used = new Set();
  const seen = new Set(progress.attempts.map((attempt) => attempt.itemId));
  const open = (id) => Boolean(progress.mistakes[id]) && !progress.mistakes[id].resolvedAt;
  const rank = (question) => (open(question.id) ? 2 : seen.has(question.id) ? 1 : 0);
  return mistakes.flatMap(({ id, objectiveId }) => {
    const options = shuffle(pool.filter((q) => mainObjective(q) === objectiveId && q.id !== id && !used.has(q.id)), random)
      .sort((a, b) => rank(a) - rank(b));
    const question = options[0] ?? (original.get(id)?.retired || used.has(id) ? null : original.get(id));
    if (!question) return [];
    used.add(question.id);
    return [{ question, mistakeId: id }];
  });
}

export async function render(root, { page, isCurrent }) {
  const [syllabus, flags] = await Promise.all([loadSyllabus(), reviewFlags()]);
  const host = h('div', {});
  root.append(pageHeader(page.title, page.about), host);

  async function retest(mistakes, original) {
    const pool = await loadForObjectives(loadQuestions, mistakes.map((mistake) => mistake.objectiveId));
    if (!isCurrent()) return;
    const pairs = chooseRetests(mistakes.slice(0, RETEST_LIMIT), pool, original, store.get());
    if (!pairs.length) { toast('There is no question to retest this yet.'); return; }
    const questions = pairs.map((pair) => pair.question);
    const asked = pairs.map((pair) => pair.mistakeId);
    playQuestions(host, {
      questions, session: newSession(questions), flags, mode: 'practice', source: 'practice',
      retests: Object.fromEntries(pairs.map(({ question, mistakeId }) => [question.id, mistakeId])),
      onFinish(result) {
        const fixed = asked.filter((id) => store.get().mistakes[id]?.resolvedAt).length;
        clear(host).append(resultView(result, {
          title: 'Retest result', syllabus, flags,
          message: h('p', {}, `${fixed} of ${asked.length} mistakes fixed.`,
            fixed < asked.length && ' A mistake stays open after a wrong or guessed answer. If you got the same question again, it counts from tomorrow.'),
          actions: [h('button', { type: 'button', class: 'button', onclick: () => list(true) }, 'Back to the list')],
        }));
      },
    });
    host.scrollIntoView();
  }

  async function list(moveFocus = false) {
    const all = Object.entries(store.get().mistakes).map(([id, mistake]) => ({ id, ...mistake }))
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    const open = all.filter((mistake) => !mistake.resolvedAt);
    const fixed = all.filter((mistake) => mistake.resolvedAt);
    const { found, errors } = await findQuestions(all.map((mistake) => mistake.id));
    if (!isCurrent()) return;

    const button = (label, mistakes, quiet = false) => h('button', {
      type: 'button', class: `button${quiet ? ' button-quiet' : ''}`,
      async onclick(event) {
        event.target.disabled = true;
        try { await retest(mistakes, found); } catch (error) {
          console.error(error);
          toast(error.userMessage ?? 'The retest could not start. Try again.');
        }
        event.target.disabled = false;
      },
    }, label);
    const entry = (mistake) => {
      const question = found.get(mistake.id);
      const label = mistake.resolvedAt ? 'Fixed' : mistake.kind === 'guess' ? 'Guessed' : 'Wrong';
      return h('details', { class: 'explained' },
        h('summary', {}, icon(mistake.resolvedAt ? 'check' : mistake.kind === 'guess' ? 'info' : 'cross'),
          h('span', {}, h('strong', {}, `${label}, ${mistake.objectiveId}: `), question ? inline(question.stem) : `Question ${mistake.id} is not available now.`)),
        question && questionReview(question, {
          selected: mistake.selected ?? [], confidence: mistake.kind === 'guess' ? 'guess' : null, flags, past: true,
        }),
        !mistake.resolvedAt && h('div', { class: 'row' }, button('Retest this', [mistake], true)));
    };
    clear(host).append(
      ...errors.map((error) => notice('warning', error.userMessage ?? 'Some questions could not load.')),
      ...(open.length ? [
        h('p', {}, `${open.length} open. A retest uses a different question on the same objective. Answer it correctly, without a guess, to fix the mistake.`),
        button(open.length > RETEST_LIMIT ? `Retest ${RETEST_LIMIT} of them` : open.length === 1 ? 'Retest it' : `Retest all ${open.length}`, open),
        h('h2', { class: 'sheet-title' }, 'Open'), ...open.map(entry),
      ] : [emptyState({
        title: all.length ? 'Every mistake is fixed' : 'No mistakes yet',
        message: all.length ? 'New ones appear here after a wrong or guessed answer.' : 'Wrong and guessed answers appear here, each with its fix.',
        action: h('a', { class: 'button', href: '#/quiz' }, 'Take a quiz'),
      })]),
      ...(fixed.length ? [h('h2', { class: 'sheet-title' }, `Fixed (${fixed.length})`), ...fixed.map(entry)] : []));
    if (moveFocus) {
      window.scrollTo(0, 0);
      const heading = root.querySelector('h1');
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    }
  }
  await list();
}
