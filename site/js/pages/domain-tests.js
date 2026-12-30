// A test after each domain: 20 questions that are used nowhere else. The first try is the
// score, and it comes from the saved answers (domainTestScore in insight.js).
import { active, indexSyllabus, loadDomainTest, loadSyllabus } from '../core/data.js';
import { dayString } from '../core/dates.js';
import { DOMAIN_TEST_PASS, domainTestScore } from '../core/insight.js';
import { mainObjective } from '../core/ids.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, icon, pageHeader } from '../core/ui.js';
import { findQuestions, newSession, playQuestions, resultView, reviewFlags, save } from './quiz.js';

const MINUTES_EACH = 1.5;
export const domainNumber = (domain) => Number(domain.id.slice(1));
const sessionKey = (number) => `domain${number}`;
const day = (at) => new Date(`${dayString(new Date(at))}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const domainLessonsDone = (domain, progress) =>
  domain.tasks.every((task) => task.objectives.every(({ id }) => progress.lessons[id]?.completedAt));

/** The first domain whose lessons are all complete and whose test was not taken yet, or null. */
export function nextDomainTest(syllabus, progress) {
  return syllabus.domains.find((domain) => domainLessonsDone(domain, progress)
    && !domainTestScore(progress.attempts, domainNumber(domain))) ?? null;
}

/** Topics with a wrong answer in this try, in syllabus order. */
export function missedTopics({ questions, score }, objectives) {
  const missed = new Set(questions.filter((question) => !score.results[question.id]).map(mainObjective));
  return objectives.filter(({ id }) => missed.has(id));
}

function verdict(result, objectives) {
  const missed = missedTopics(result, objectives);
  const solid = result.score.percent >= DOMAIN_TEST_PASS;
  return [
    h('p', {}, h('strong', {}, solid ? 'Solid. You can go on with the next domain.' : 'Repeat the topics below first. Then go on with the next domain.')),
    missed.length > 0 && [
      h('h3', {}, solid ? 'Read these again when you have time' : 'Repeat these topics'),
      h('ul', { class: 'missed' }, missed.map(({ id, title }) => h('li', {}, h('a', { class: 'link-row', href: `#/learn/${id}` }, `${id} ${title}`)))),
    ],
  ];
}

export async function render(root, { page, params, isCurrent }) {
  const [syllabus, flags] = await Promise.all([loadSyllabus(), reviewFlags()]);
  const { objectives } = indexSyllabus(syllabus);

  if (!params[0]) {
    const progress = store.get();
    root.append(
      pageHeader(page.title, page.about),
      h('ul', {},
        h('li', {}, 'Take the test when you have finished the lessons of the domain. You can also open it earlier.'),
        h('li', {}, 'You see the answers at the end. There is no clock.'),
        h('li', {}, `${DOMAIN_TEST_PASS}% or more means: solid, go on. Your first try is the score, because the questions are new only once.`)),
      h('ul', { class: 'tests' }, syllabus.domains.map((domain) => {
        const number = domainNumber(domain);
        const score = domainTestScore(progress.attempts, number);
        const started = progress.sessions[sessionKey(number)];
        const ids = domain.tasks.flatMap((task) => task.objectives.map(({ id }) => id));
        const left = ids.filter((id) => !progress.lessons[id]?.completedAt).length;
        return h('li', {},
          h('h2', {}, `${domain.id} ${domain.title}`),
          score
            ? h('p', {}, icon(score.first.percent >= DOMAIN_TEST_PASS ? 'check' : 'alert'), ` First try on ${day(score.at)}: ${score.first.correct} of ${score.first.total} (${score.first.percent}%).${score.tries > 1 ? ` Last try: ${score.last.correct} of ${score.last.total} (${score.last.percent}%).` : ''}`)
            : h('p', {}, left ? `Not taken yet. ${left} of ${ids.length} lessons are still open.` : 'Not taken yet. All lessons are complete, so now is a good time.'),
          h('a', { class: `button${score || left ? ' button-quiet' : ''}`, href: `#/${page.id}/${number}` }, started ? `Continue test ${number}` : score ? `Take test ${number} again` : `Open test ${number}`));
      })));
    return;
  }

  const domain = syllabus.domains.find((entry) => String(domainNumber(entry)) === params[0]);
  if (!domain) {
    root.append(pageHeader(page.title), emptyState({
      title: 'Not found', message: 'There is no test for this domain.', action: h('a', { class: 'button', href: `#/${page.id}` }, 'See all domain tests'),
    }));
    return;
  }
  const number = domainNumber(domain);
  const key = sessionKey(number);
  const questions = active((await loadDomainTest(number)).items);
  const saved = structuredClone(store.get().sessions[key] ?? null);
  const found = saved ? (await findQuestions(saved.ids)).found : new Map();
  if (!isCurrent()) return;
  const host = h('div', {});
  root.append(
    h('p', { class: 'crumb' }, h('a', { href: `#/${page.id}` }, page.title), ` / ${domain.id}`),
    h('h1', {}, `Test ${domain.id}: ${domain.title}`), host);

  function play(list, session) {
    playQuestions(host, {
      questions: list, session, flags, mode: 'exam', source: 'domain-test',
      keep(progress, current) { progress.sessions[key] = current; },
      complete(progress) { delete progress.sessions[key]; },
      onFinish(result) {
        const score = domainTestScore(store.get().attempts, number);
        clear(host).append(resultView(result, {
          syllabus, flags,
          message: h('div', {},
            score?.tries > 1 && h('p', {}, `Your first try was ${score.first.correct} of ${score.first.total} (${score.first.percent}%). That one is your score.`),
            verdict(result, objectives)),
          actions: [
            h('a', { class: 'button', href: '#/today' }, 'Continue today\'s session'),
            h('a', { class: 'button button-quiet', href: '#/mistakes' }, 'Open Mistakes'),
          ],
        }));
      },
    });
  }

  if (!questions.length) {
    host.append(emptyState({ title: 'No questions yet', message: 'This test is not written yet.', action: h('a', { class: 'button', href: '#/today' }, 'Go to Today') }));
    return;
  }
  const canResume = Boolean(saved) && saved.ids.every((id) => found.has(id));
  const score = domainTestScore(store.get().attempts, number);
  host.append(
    h('ul', {},
      h('li', {}, `${questions.length} questions, about ${Math.ceil(questions.length * MINUTES_EACH)} minutes. There is no clock.`),
      h('li', {}, 'You see the answers at the end.'),
      h('li', {}, 'Say honestly when you guess. A guess goes to Mistakes, so you see it again.'),
      score && h('li', {}, `You took this test before. Your score stays the first try: ${score.first.percent}%.`)),
    h('button', {
      type: 'button', class: 'button',
      onclick() {
        if (canResume) { play(saved.ids.map((id) => found.get(id)), saved); return; }
        const session = newSession(questions);
        save((progress) => { progress.sessions[key] = session; });
        play(questions, session);
      },
    }, canResume ? `Continue at question ${saved.index + 1}` : score ? 'Take it again' : 'Start the test'));
}
