// The diagnostic: 20 questions, one time. Gives a starting score for each domain.
import { active, indexSyllabus, loadDiagnostic, loadSyllabus } from '../core/data.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, pageHeader } from '../core/ui.js';
import { updateTarget } from './plan.js';
import { domainScores, findQuestions, newSession, playQuestions, resultView, reviewFlags, save } from './quiz.js';

export async function render(root, { page }) {
  const [syllabus, file, flags] = await Promise.all([loadSyllabus(), loadDiagnostic(), reviewFlags()]);
  const host = h('div', {});
  root.append(pageHeader(page.title, page.about), host);
  const questions = active(file.items);
  const result = store.get().diagnostic;

  if (result) {
    host.append(
      h('h2', {}, 'Your starting point'),
      h('p', { class: 'score' }, h('strong', {}, `${result.correct} of ${result.total}`), ` correct (${result.percent}%)`),
      h('p', {}, `Taken on ${new Date(result.completedAt).toLocaleDateString(undefined, { dateStyle: 'long' })}. The diagnostic runs once, because you would remember the answers. Use Quiz to see how you improve.`),
      domainScores(result.byDomain, syllabus),
      h('div', { class: 'row' },
        h('a', { class: 'button', href: '#/plan' }, 'See my study plan'),
        h('a', { class: 'button button-quiet', href: '#/mistakes' }, 'Open Mistakes')));
    return;
  }
  if (!questions.length) {
    host.append(emptyState({ title: 'No diagnostic questions yet', message: 'You can start with the first lesson.', action: h('a', { class: 'button', href: '#/learn' }, 'Go to Learn') }));
    return;
  }

  function play(list, session) {
    playQuestions(host, {
      questions: list, session, flags, mode: 'exam', source: 'diagnostic',
      keep(progress, current) { progress.sessions.diagnostic = current; },
      complete(progress, { score }) {
        delete progress.sessions.diagnostic;
        progress.diagnostic = {
          completedAt: new Date().toISOString(), correct: score.correct, total: score.total, percent: score.percent, byDomain: score.byDomain,
        };
        updateTarget(progress, indexSyllabus(syllabus).objectives);
      },
      onFinish(outcome) {
        clear(host).append(resultView(outcome, {
          title: 'Your starting point', syllabus, flags,
          message: h('p', {}, 'A few questions for each domain give a hint, not a measurement. Your plan now gives more time to the weaker domains.'),
          actions: [h('a', { class: 'button', href: '#/plan' }, 'See my study plan')],
        }));
      },
    });
  }

  const saved = structuredClone(store.get().sessions.diagnostic ?? null);
  const found = Array.isArray(saved?.ids) ? (await findQuestions(saved.ids)).found : new Map();
  const canResume = saved?.ids?.length > 0 && saved.ids.every((id) => found.has(id));
  host.append(
    h('ul', {},
      h('li', {}, `${questions.length} questions, about ${Math.ceil(questions.length * 1.5)} minutes. There is no timer.`),
      h('li', {}, 'You see the answers at the end.'),
      h('li', {}, 'Say honestly when you guess. A guess shows a gap, and that makes your plan better.'),
      h('li', {}, 'A low score is normal before you study.')),
    h('button', {
      type: 'button', class: 'button',
      onclick() {
        if (canResume) { play(saved.ids.map((id) => found.get(id)), saved); return; }
        const session = newSession(questions);
        save((progress) => { progress.sessions.diagnostic = session; });
        play(questions, session);
      },
    }, canResume ? `Continue at question ${saved.index + 1}` : 'Start the diagnostic'));
}
