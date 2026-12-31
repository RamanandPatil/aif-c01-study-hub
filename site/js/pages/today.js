// The home page: today's session, days to the exam, reviews due, weak objectives and readiness.
import { active, indexSyllabus, loadChangelog, loadDiagnostic, loadLessons, loadMonitorStatus, loadSyllabus } from '../core/data.js';
import { dayString, daysBetween } from '../core/dates.js';
import { mainObjective } from '../core/ids.js';
import { LEVELS, confidenceReport, domainTestScore, firstAnswersByDomain, sureButWrong } from '../core/insight.js';
import { OFFICIAL_TESTS, officialResult } from '../core/official.js';
import { backupDue, goalOf, mastery, weakObjectives } from '../core/review.js';
import { checkReadiness, firstAttempts } from '../core/readiness.js';
import { mockDeadline, percent } from '../core/scoring.js';
import { store } from '../core/store.js';
import { answerSheet, h, icon, notice, pageHeader } from '../core/ui.js';
import { nextDomainTest } from './domain-tests.js';
import { todaysCards } from './flashcards.js';
import { mockHash, mockTitle, reportHash, runningAttempt, settleExpired } from './mock.js';
import { longDay } from './plan.js';
import { RECALL_COUNT, copyButton, dueQuestions, recallQuestions } from './quiz.js';

const CHECK_LIMIT_DAYS = 7;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The first lesson in syllabus order that exists and is not complete, or null. */
export async function nextLesson(tasks, progress) {
  for (const task of tasks) {
    if (task.objectives.every(({ id }) => progress.lessons[id]?.completedAt)) continue;
    const { items } = await loadLessons(task.id);
    const ready = new Set(active(items).map(mainObjective));
    const objective = task.objectives.find(({ id }) => ready.has(id) && !progress.lessons[id]?.completedAt);
    if (objective) return objective;
  }
  return null;
}

/**
 * The steps of today's session, in order: recall first, then reviews, then a domain test
 * when the lessons of a domain are complete, then a new lesson.
 * @returns {{id: string, label: string, detail: string, href: string, done: boolean}[]}
 */
export function sessionSteps({ progress, today, recall, questionsDue, cardsDue, cardsNew, next, hasDiagnostic, domainTest = null }) {
  const done = progress.daily?.day === today ? progress.daily.done : [];
  const lessonToday = Object.values(progress.lessons).some(({ completedAt }) => completedAt && dayString(new Date(completedAt)) === today);
  const steps = [];
  if (hasDiagnostic && !progress.diagnostic && !Object.keys(progress.lessons).length) {
    steps.push({ id: 'diagnostic', label: 'Take the diagnostic', detail: '20 questions to find your starting point', href: '#/diagnostic', done: false });
  }
  const recallDone = done.includes('recall');
  if (recall || recallDone) {
    steps.push({ id: 'recall', label: 'Recall older topics', detail: recallDone ? 'Done' : count(recall, 'question'), href: '#/quiz?session=recall', done: recallDone });
  }
  // Recall takes the first due questions, so only the rest is a step of its own.
  if (questionsDue > (recallDone || !recall ? 0 : RECALL_COUNT)) {
    steps.push({ id: 'questions', label: 'Review due questions', detail: count(questionsDue, 'question'), href: '#/quiz?session=due', done: false });
  }
  const cards = cardsDue + cardsNew;
  if (cards || done.includes('cards')) {
    steps.push({ id: 'cards', label: 'Review flashcards', detail: cards ? `${cardsDue} due, ${cardsNew} new` : 'Done', href: '#/flashcards?session=today', done: !cards });
  }
  if (domainTest) {
    steps.push({ id: 'domain-test', label: `Domain test ${domainTest.id}: ${domainTest.title}`, detail: '20 new questions. All lessons of this domain are complete', href: `#/domain-tests/${domainTest.id.slice(1)}`, done: false });
  }
  if (next) steps.push({ id: 'lesson', label: `Lesson ${next.id}: ${next.title}`, detail: lessonToday ? 'You finished a lesson today. This is the next one.' : 'About 40 minutes with its check', href: `#/learn/${next.id}`, done: lessonToday });
  return steps;
}

/** A short text block for Claude, for the `coach` command. */
export function progressText({ progress, syllabus, today = dayString(), reviewsDue = null }) {
  const { objectives } = indexSyllabus(syllabus);
  const { startDate, examDate, weeklyHours, autoTarget } = goalOf(progress, today);
  const objective = new Map(objectives.map((entry) => [entry.id, entry]));
  const openIds = Object.entries(progress.mistakes).filter(([, mistake]) => !mistake.resolvedAt);
  const states = objectives.map(({ id }) => mastery(progress, id));
  const domains = syllabus.domains.map((domain) => {
    const ids = objectives.filter((o) => o.domainId === domain.id).map((o) => o.id);
    const answers = progress.attempts.filter((a) => ids.includes(a.objectiveId) && !['beyond', 'diagnostic'].includes(a.source));
    const right = answers.filter((a) => a.correct).length;
    const guessed = answers.filter((a) => a.correct && a.confidence === 'guess').length;
    const first = progress.diagnostic?.byDomain[Number(domain.id.slice(1))];
    return `- ${domain.id} ${domain.title} (${domain.weight}%): ${answers.length ? `${percent(right, answers.length)}% of ${answers.length} answers correct, ${guessed} of them guessed` : 'no answers yet'}; lessons ${ids.filter((id) => progress.lessons[id]?.completedAt).length} of ${ids.length}${first ? `; diagnostic ${first.correct} of ${first.total}` : ''}`;
  });
  const weak = weakObjectives(progress, objectives.map((o) => o.id)).slice(0, 10)
    .map(({ id, strength }) => `- ${id} ${objective.get(id).title}: ${Math.round(strength * 100)}% strong in the last answers`);
  const first = firstAnswersByDomain(progress.attempts);
  const { levels } = confidenceReport(progress.attempts);
  const sureWrong = sureButWrong(progress, objectives.map((o) => o.id)).slice(0, 10);
  const byObjective = {};
  for (const entry of openIds) (byObjective[entry[1].objectiveId] ??= []).push(entry);
  const mistakes = Object.entries(byObjective)
    .sort(([, a], [, b]) => b.length - a.length).slice(0, 10)
    .map(([id, list]) => `- ${id} ${objective.get(id)?.title ?? ''}: ${list.map(([item, m]) => `${item}${m.kind === 'guess' ? ' (guess)' : ''}`).join(', ')}`);
  const counted = new Set(firstAttempts(progress.mocks));
  const mocks = progress.mocks.map((m) => `- ${m.mockId}, ${dayString(new Date(m.submittedAt))}: ${m.percent}%${counted.has(m) ? '' : m.mockId === 'mini' ? ' (mini-mock, 20 questions)' : m.mockId.startsWith('pretest-') ? ' (free test of this site, not by AWS, does not count)' : ' (repeat, does not count)'}${m.byDomain ? ` (${Object.entries(m.byDomain).map(([d, s]) => `D${d} ${s.percent}%`).join(', ')})` : ''}`);
  const block = (title, lines) => `${title}\n${lines.length ? lines.join('\n') : '- none'}`;
  return [
    'coach', '', `My AIF-C01 progress on ${today}`,
    `Plan start: ${startDate}. Exam target: ${examDate} (${daysBetween(today, examDate)} days${autoTarget ? ', calculated, not booked' : ''}). Study time: ${weeklyHours} hours a week. Days studied: ${progress.studyDays.length}.`,
    `Mastered: ${states.filter((s) => s.state === 'full').length} of ${objectives.length}. Lessons done: ${states.filter((s) => s.lessonDone).length}.${reviewsDue === null ? '' : ` Reviews due now: ${reviewsDue}.`}`,
    '', block('Scores by domain', domains), '', block('First answers only, so without repeated questions', Object.entries(first).map(([d, s]) => `- D${d}: ${s.percent}% of ${s.total}`)),
    '', block('Domain tests, first try', syllabus.domains.map((domain) => [domain, domainTestScore(progress.attempts, Number(domain.id.slice(1)))]).filter(([, s]) => s)
      .map(([domain, s]) => `- ${domain.id}: ${s.first.correct} of ${s.first.total} (${s.first.percent}%)`)),
    '', block('How often I was right', LEVELS.filter((level) => levels[level].total).map((level) => `- when I said ${level}: ${levels[level].percent}% of ${levels[level].total}`)),
    '', block('Sure but wrong, not fixed yet', sureWrong.map(({ id, count: n }) => `- ${id} ${objective.get(id).title}: ${n}`)),
    '', block('Weak objectives', weak), '', block(`Open mistakes (${openIds.length})`, mistakes), '', block('Mock exams', mocks),
    '', block('Official AWS tests', OFFICIAL_TESTS.filter(({ id }) => progress.officialTests[id]).map(({ id, title }) => {
      const { score, text } = officialResult(id, progress.officialTests[id]);
      return `- ${title}, ${progress.officialTests[id].day}: ${score}${text ? `. ${text}` : ''}`;
    })),
    '', 'Find the patterns and give me the next 3 actions.',
  ].join('\n');
}

function readinessBar(result) {
  const passed = result.gates.filter((gate) => gate.passed).length;
  const checks = `${passed} of ${result.gates.length} checks passed.`;
  return h('section', {}, h('h2', {}, 'Readiness'),
    h('div', { class: 'gates', role: 'img', 'aria-label': `${passed} of ${result.gates.length} readiness checks passed` },
      [...result.gates].sort((a, b) => b.passed - a.passed).map((gate) => h('span', { class: gate.passed ? 'passed' : '' }))),
    h('p', {}, result.ready ? 'All checks passed: ready to book.' : result.level === 'on-track' ? `You are on track. ${checks} Not ready to book yet.` : `${checks} Not ready to book yet.`),
    h('a', { class: 'link-row', href: '#/progress' }, result.ready ? 'See the checks' : 'See what is missing'));
}

/** A running mock comes before everything else, because its clock never stops. */
function mockNotice(running, ended) {
  const box = (title, text, href, label) => h('section', { class: 'state running-mock' }, h('h2', {}, title), h('p', {}, text), h('a', { class: 'button', href }, label));
  if (ended) return box(`${mockTitle(ended.mockId)} is over`, 'The time ran out while you were away, so your answers were submitted for you.', reportHash(ended), 'See the report');
  const end = new Date(mockDeadline(running)).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return box(`${mockTitle(running.mockId)} is running`, `The clock does not stop. The exam ends at ${end}.`, mockHash(running.mockId), 'Go back to the exam');
}

function awsCheck(status, siteVersion, today) {
  const day = status.lastSuccess ? dayString(new Date(status.lastSuccess)) : null;
  const text = `This site follows exam guide ${siteVersion}.`;
  if (!day) return h('p', {}, `${text} The automatic AWS check has not run yet.`);
  const old = daysBetween(day, today) > CHECK_LIMIT_DAYS;
  return old ? notice('warning', `${text} The last successful AWS check was on ${longDay(day)}, more than ${CHECK_LIMIT_DAYS} days ago.`)
    : h('p', {}, `${text} Last AWS check: ${longDay(day)}.`);
}

export async function render(root, { page, isCurrent }) {
  const syllabus = await loadSyllabus();
  const { tasks, objectives } = indexSyllabus(syllabus);
  // One broken file must not hide the rest of the page, but it must be visible.
  const problems = [];
  const safely = async (promise, fallback) => {
    try { return await promise; } catch (error) {
      console.error(error);
      problems.push(error.userMessage ?? 'A part of this page could not load.');
      return fallback;
    }
  };
  const ended = await safely(settleExpired(), null);
  if (!isCurrent()) return;
  const progress = store.get();
  const today = dayString();
  const { startDate, examDate } = goalOf(progress);
  const running = runningAttempt(progress);
  const [recall, questions, cards, next, diagnostic, changelog, monitor] = await Promise.all([
    safely(recallQuestions(progress, today), []), safely(dueQuestions(progress, today), []),
    safely(todaysCards(progress, today), { due: [], fresh: [] }), safely(nextLesson(tasks, progress), null),
    safely(loadDiagnostic(), { items: [] }), safely(loadChangelog(), null), safely(loadMonitorStatus(), null),
  ]);
  const steps = sessionSteps({
    progress, today, recall: recall.length, questionsDue: questions.length, cardsDue: cards.due.length, cardsNew: cards.fresh.length,
    next, hasDiagnostic: active(diagnostic.items).length > 0,
    domainTest: nextDomainTest(syllabus, progress),
  });
  const open = steps.find((step) => !step.done);
  const started = progress.daily?.day === today || progress.studyDays.includes(today);
  const reviews = questions.length + cards.due.length;
  const weak = weakObjectives(progress, objectives.map((objective) => objective.id)).slice(0, 3);
  const days = daysBetween(today, examDate);

  root.append(
    pageHeader(page.title),
    ...[...new Set(problems)].map((text) => notice('warning', text)),
    ...(running || ended ? [mockNotice(running, ended)] : []),
    h('dl', { class: 'facts' },
      h('div', {}, h('dt', {}, 'Days to the exam'), h('dd', {}, days < 0 ? h('a', { href: '#/plan' }, 'Set a new date') : days === 0 ? 'Today' : String(days))),
      h('div', {}, h('dt', {}, 'Reviews due now'), h('dd', {}, String(reviews))),
      h('div', {}, h('dt', {}, 'Mastered'), h('dd', {}, String(objectives.filter(({ id }) => mastery(progress, id).state === 'full').length), h('small', {}, ` of ${objectives.length}`)))),
    ...(startDate > today ? [notice('info', h('p', {}, `Your plan starts on ${longDay(startDate)}. You can study earlier, or `, h('a', { href: '#/plan' }, 'change the date'), '.'))] : []),
    h('section', { class: 'session' }, h('h2', {}, 'Today\'s session'),
      steps.length ? h('ol', {}, steps.map((step) => h('li', { class: step.done ? 'is-done' : '' }, h('a', { href: step.href },
        step.done ? icon('check') : h('span', { class: 'dot', 'aria-hidden': 'true' }),
        h('span', {}, step.label, h('small', {}, step.done && step.id !== 'lesson' ? 'Done' : step.detail))))))
        : h('p', {}, 'Nothing is due, and every lesson that exists is complete.'),
      open ? h('a', { class: 'button big', href: open.href }, started ? `Continue: ${open.label}` : 'Start today\'s session')
        : h('p', { class: 'all-done' }, icon('check'), h('span', {}, steps.length ? 'Today\'s session is done. ' : '', h('a', { href: '#/quiz' }, 'Take a mixed quiz'), ' if you have more time.')),
      steps.length > 0 && !next && h('p', {}, 'Every lesson that exists is complete. New ones appear here when they are ready.'),
      open?.id === 'diagnostic' && next && h('p', {}, h('a', { href: `#/learn/${next.id}` }, 'Skip it and start with the first lesson'))),
    ...(backupDue(progress, today) ? [notice('warning', h('span', {}, 'Your last backup is 7 or more days old, or missing. ', h('a', { href: '#/settings' }, 'Export your progress'), '.'))] : []),
    h('section', {}, h('h2', {}, 'Weakest objectives'),
      weak.length ? h('ul', { class: 'weak' }, weak.map(({ id }) => h('li', {}, h('a', { class: 'link-row', href: `#/quiz/${id}` }, `${id} ${objectives.find((o) => o.id === id).title}`))))
        : h('p', {}, progress.attempts.length ? 'None right now.' : 'They appear after you answer some questions.')),
    ...(changelog ? [readinessBar(checkReadiness({ progress, objectiveIds: objectives.map((o) => o.id), changes: changelog.entries }))] : []),
    ...(monitor ? [h('section', {}, h('h2', {}, 'Exam updates'), awsCheck(monitor, syllabus.guideVersion, today), h('a', { class: 'link-row', href: '#/updates' }, 'Open Updates'))] : []),
    copyButton('Copy progress for Claude', () => progressText({ progress: store.get(), syllabus, reviewsDue: reviews })),
    h('h2', { class: 'sheet-title' }, 'Your answer sheet'),
    h('p', {}, `One bubble for each of the ${objectives.length} objectives. A bubble fills in when you master its objective.`),
    answerSheet(syllabus, (id) => mastery(progress, id).state, { empty: 'not started', part: 'started', full: 'mastered' }));
}
