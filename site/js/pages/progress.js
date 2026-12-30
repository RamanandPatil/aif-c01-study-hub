// Readiness gate, mastery map, scores over time, mock history and study streak.
import { indexSyllabus, loadChangelog, loadSyllabus } from '../core/data.js';
import { addDays, dayString, daysBetween } from '../core/dates.js';
import { beforeAndNow, confidenceReport, CONFIDENCE_WINDOW, NOW_NEEDED, NOW_WINDOW, REAL_CHANGE, SURE_NEEDED, TRUST } from '../core/insights.js';
import { checkReadiness, firstAttempts, MOCK_PASS } from '../core/readiness.js';
import { countedAttempts, dueItems, goalOf, mastery } from '../core/review.js';
import { clockText, percent } from '../core/scoring.js';
import { store } from '../core/store.js';
import { answerSheet, clear, h, icon, notice, pageHeader } from '../core/ui.js';
import { isPretest, OFFICIAL_URL } from '../core/official.js';
import { examSlug, mockTitle, reportHash, runningAttempt, settleExpired, settleMini } from './mock.js';
import { officialSection } from '../parts/official-tests.js';
import { choice, copyButton, save } from './quiz.js';
import { progressText } from './today.js';
import { markRead } from './updates.js';

const COLUMNS = 6; // more do not fit on a phone
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const fullDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Study days in a row. The current row is still alive when the last study day was yesterday. */
export function streaks(studyDays, today = dayString()) {
  const days = [...new Set(studyDays)].filter((day) => day <= today).sort();
  let best = 0;
  let row = 0;
  days.forEach((day, i) => {
    row = i > 0 && daysBetween(days[i - 1], day) === 1 ? row + 1 : 1;
    best = Math.max(best, row);
  });
  const alive = days.length > 0 && daysBetween(days.at(-1), today) <= 1;
  return { current: alive ? row : 0, best, total: days.length };
}

/** Share of correct answers in each week with answers, oldest first: [{ week, correct, total, percent }]. Weeks start on Monday. */
export function weeklyScores(attempts, limit = COLUMNS) {
  const weeks = {};
  for (const attempt of attempts) {
    if (!['check', 'practice', 'compare'].includes(attempt.source)) continue; // mocks have their own chart
    const day = dayString(new Date(attempt.at));
    const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
    const week = weeks[monday] ??= { week: monday, correct: 0, total: 0 };
    week.total += 1;
    if (attempt.correct) week.correct += 1;
  }
  return Object.values(weeks).sort((a, b) => a.week.localeCompare(b.week)).slice(-limit)
    .map((week) => ({ ...week, percent: percent(week.correct, week.total) }));
}

/** What a started objective still needs before it is mastered. */
export function masteryGaps(progress, objectiveId, today = dayString()) {
  const { state, lessonDone, recentOk, laterReviewOk } = mastery(progress, objectiveId);
  if (state !== 'part') return [];
  const answers = countedAttempts(progress, objectiveId).length;
  const gaps = [];
  if (!lessonDone) gaps.push('finish the lesson');
  if (!recentOk) gaps.push(answers < 5 ? `answer ${count(5 - answers, 'more question')}` : 'get the last 5 answers right, without a guess');
  if (!laterReviewOk) {
    const from = lessonDone ? addDays(dayString(new Date(progress.lessons[objectiveId].completedAt)), 7) : null;
    gaps.push(from && from > today ? `answer one correctly on ${shortDay(from)} or later` : from ? 'answer one more correctly now' : 'answer one correctly 7 days after the lesson');
  }
  return gaps;
}

/** A column for each score, with its value on top. `line`: a target, drawn across. */
function columns(label, bars, line = null) {
  return h('figure', { class: 'chart' },
    h('figcaption', {}, label),
    h('div', { class: 'plot' },
      line !== null && h('div', { class: 'target-line', style: `bottom:${line}%`, 'aria-hidden': 'true' }, h('span', {}, `${line}%`)),
      h('ol', {}, bars.map((bar) => h('li', { title: bar.title },
        h('span', { class: 'value', style: `bottom:${bar.percent}%` }, `${Math.floor(bar.percent)}%`),
        h('span', { class: `column${bar.hollow ? ' hollow' : ''}`, style: `height:${bar.percent}%`, 'aria-hidden': 'true' }))))),
    h('ol', { class: 'ticks' }, bars.map((bar) => h('li', {}, bar.tick))));
}

const ofTotal = ({ correct, total, percent: share }) => `${share}% (${correct} of ${total})`;
const bar = (share, hollow = false) => h('span', { class: `bar${hollow ? ' hollow' : ''}`, 'aria-hidden': 'true' }, h('span', { style: `width:${share}%` }));

/** The diagnostic next to the score of today, for each domain. */
function beforeSection(progress, syllabus) {
  const { before, now, domains } = beforeAndNow(progress, syllabus.domains);
  const words = (change) => (change >= REAL_CHANGE ? `Up ${change} points` : change <= -REAL_CHANGE ? `Down ${-change} points` : 'About the same');
  const section = h('section', { class: 'before' }, h('h2', {}, 'Before and now'));
  if (before === null) {
    section.append(h('p', {}, 'Take the diagnostic first. Then this part shows how far you have come in each domain. ', h('a', { href: '#/diagnostic' }, 'Open Diagnostic')));
    if (domains.every((domain) => !domain.now.total)) return section;
  } else {
    section.append(h('p', {}, now === null
      ? `You started at ${before}%. Your score of today for the whole exam appears when each domain has ${NOW_NEEDED} new answers.`
      : h('span', {}, 'You started at ', h('strong', {}, `${before}%`), '. On new questions you are now at ', h('strong', {}, `${now}%`), ', weighted like the exam.')));
  }
  section.append(
    h('ul', { class: 'domain-scores' }, domains.map(({ id, title, before: start, now: today, enough, change }) => h('li', {},
      h('h3', {}, `${id} ${title}`),
      change !== null && h('p', { class: `change${change >= REAL_CHANGE ? ' is-up' : ''}` }, change >= REAL_CHANGE && icon('check'), words(change)),
      start && h('p', { class: 'pair' }, h('span', {}, 'Before'), h('span', { class: 'score-number' }, ofTotal(start))),
      start && bar(start.percent, true),
      h('p', { class: 'pair' }, h('span', {}, 'Now'), h('span', { class: 'score-number' }, enough ? ofTotal(today) : `${today.total} of ${NOW_NEEDED} new answers`)),
      enough && bar(today.percent)))),
    h('p', { class: 'soft' }, `Now: your last ${NOW_WINDOW} answers in each domain, from quizzes, comparisons and mocks. Only the first answer to each question counts, and the check inside a lesson does not, so you see what you know and not what you remember from the page. The diagnostic is short, so read it as a rough start.`));
  return section;
}

const LEVELS = {
  over: ['cross', 'Too sure'], check: ['alert', 'Be careful'], trust: ['check', 'You can trust it'], few: ['info', 'Too few answers to judge'],
};
const TOPICS_SHOWN = 5;

/** How often "Sure" was right. First the tasks where it was wrong. */
function confidenceSection(progress, tasks, titles) {
  const { total, sure, unsure, guess, tasks: rows } = confidenceReport(progress.attempts, tasks);
  const section = h('section', { class: 'confidence' }, h('h2', {}, 'Can you trust your "Sure"?'));
  if (!total) {
    section.append(h('p', {}, 'This appears after your first questions. Say honestly how sure you are: Sure, Unsure or Guess.'));
    return section;
  }
  const level = ({ level: name }) => h('p', { class: `level is-${name}` }, icon(LEVELS[name][0]), LEVELS[name][1]);
  const wrong = rows.filter((row) => row.wrong);
  const trusted = rows.filter((row) => row.level === 'trust');
  const topic = (row) => h('li', {},
    h('h4', {}, `${row.id} ${row.title}`), level(row),
    h('p', {}, `Sure, but wrong: ${row.wrong} of ${row.sure.total}.`),
    h('ul', { class: 'plain' }, row.objectives.map(([id, n]) => h('li', {},
      h('a', { class: 'link-row', href: `#/learn/${id}` }, `${id} ${titles.get(id) ?? ''}${n > 1 ? ` (${n} times)` : ''}`)))),
    h('a', { class: 'link-row', href: `#/quiz/${row.id}` }, `Take a quiz on ${row.id}`));
  const list = (items) => h('ul', { class: 'plain topics' }, items.map(topic));

  section.append(
    h('p', {}, sure.total < SURE_NEEDED ? `You said "Sure" ${count(sure.total, 'time')} so far. ${SURE_NEEDED} are needed to say more.`
      : sure.percent >= TRUST ? `Yes. When you said "Sure", you were right ${sure.correct} of ${sure.total} times. In the exam, keep such an answer and move on.`
        : `Not always. When you said "Sure", you were wrong ${sure.total - sure.correct} of ${sure.total} times. These are the mistakes that you do not see in the exam.`),
    ...(unsure.total >= SURE_NEEDED && unsure.percent >= TRUST
      ? [h('p', {}, `You know more than you think: your "Unsure" answers were right ${unsure.correct} of ${unsure.total} times.`)] : []),
    h('ul', { class: 'domain-scores' }, [['Sure', sure], ['Unsure', unsure], ['Guess', guess]].filter(([, result]) => result.total).map(([name, result]) => h('li', {},
      h('span', {}, name), h('span', { class: 'score-number' }, `${ofTotal(result)} right`), bar(result.percent)))),
    h('h3', {}, 'Sure, but wrong'),
    wrong.length ? list(wrong.slice(0, TOPICS_SHOWN)) : h('p', {}, 'None in your recent answers.'),
    ...(wrong.length > TOPICS_SHOWN ? [h('details', {}, h('summary', {}, `Show ${count(wrong.length - TOPICS_SHOWN, 'more topic')}`), list(wrong.slice(TOPICS_SHOWN)))] : []),
    h('h3', {}, 'Topics you can trust'),
    trusted.length ? h('ul', { class: 'plain trusted' }, trusted.map((row) => h('li', {}, icon('check'), h('span', {}, `${row.id} ${row.title}: ${row.sure.correct} of ${row.sure.total}`))))
      : h('p', {}, `None yet. A topic comes here with ${SURE_NEEDED} or more "Sure" answers and ${TRUST}% of them right.`),
    h('p', { class: 'soft' }, `From your last ${CONFIDENCE_WINDOW} answers in each task, so a gap that you close leaves this list. Mocks do not ask how sure you are, so they are not in it.`));
  return section;
}

function gateLinks(gate, { titles, changes, onRead }) {
  if (gate.passed) return null;
  if (gate.id === 'coverage') {
    return h('details', {}, h('summary', {}, `Show ${gate.missing.length === 1 ? 'it' : `all ${gate.missing.length}`}`),
      h('ul', { class: 'plain' }, gate.missing.map((id) => h('li', {}, h('a', { class: 'link-row', href: `#/learn/${id}` }, `${id} ${titles.get(id)}`)))));
  }
  if (gate.id === 'changes') {
    return h('ul', { class: 'plain' }, changes.filter((change) => gate.missing.includes(change.id)).map((change) => h('li', {},
      h('p', {}, h('strong', {}, change.title), ` ${change.summary}`),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'button button-quiet', onclick: () => onRead(change.id) }, 'I have read this'),
        h('a', { class: 'link-row', href: '#/updates' }, 'Open Updates')))));
  }
  const [href, text] = { mocks: ['#/mock', 'Open Mock exam'], domains: ['#/mock', 'Open Mock exam'], mistakes: ['#/mistakes', 'Open Mistakes'], outside: [OFFICIAL_URL, 'Open AWS Skill Builder'] }[gate.id] ?? [];
  return href && h('a', { class: 'link-row', href, rel: 'noopener' }, text);
}

export async function render(root, { page, params, isCurrent }) {
  const [syllabus, changelog] = await Promise.all([loadSyllabus(), loadChangelog()]);
  const problems = [];
  // An exam whose time ran out while the page was closed counts now.
  try { await Promise.all([settleExpired(), settleMini()]); } catch (error) {
    console.error(error);
    problems.push(`A finished mock exam could not be marked yet. ${error.userMessage ?? 'Open Mock exam to try again.'}`);
  }
  if (!isCurrent()) return;
  const { objectives } = indexSyllabus(syllabus);
  const titles = new Map(objectives.map(({ id, title }) => [id, title]));
  const tasks = syllabus.domains.flatMap((domain) => domain.tasks);
  const today = dayString();
  const progress = store.get();

  const gateBox = h('section', { class: 'readiness', 'aria-labelledby': 'readiness-title' });
  function drawGates(focusId) {
    const { ready, gates } = checkReadiness({ progress: store.get(), objectiveIds: [...titles.keys()], changes: changelog.entries });
    const left = gates.filter((gate) => !gate.passed).length;
    clear(gateBox).append(
      h('h2', { id: 'readiness-title', tabindex: '-1' }, ready ? 'Ready to book' : 'Not ready to book yet'),
      h('p', {}, ready ? 'Every check passed. This is a strong sign, not a promise about the real exam.' : `${count(left, 'check is', 'checks are')} still open.`),
      h('ul', { class: 'gate-list' }, gates.map((gate) => h('li', { class: gate.passed ? 'is-passed' : 'is-open' },
        icon(gate.passed ? 'check' : 'cross'),
        h('div', {},
          h('h3', {}, gate.label, h('span', { class: 'visually-hidden' }, gate.passed ? ': passed' : ': open')),
          h('p', {}, gate.detail),
          gate.id === 'mocks' && gate.missing.length > 0 && h('p', {}, `Below ${MOCK_PASS}%: ${gate.missing.join('; ')}.`),
          gate.id === 'outside' && choice({
            type: 'checkbox', name: 'outside', value: 'yes', checked: gate.passed,
            onchange(event) {
              const passed = event.target.checked;
              save((next) => { next.outsideExamPassedAt = passed ? new Date().toISOString() : null; });
              drawGates('outside');
              official.redraw();
            },
          }, 'I passed one'),
          gateLinks(gate, {
            titles, changes: changelog.entries,
            onRead(id) {
              markRead(id);
              drawGates('title');
            },
          }))))));
    if (focusId === 'outside') gateBox.querySelector('input[name="outside"]').focus();
    if (focusId === 'title') gateBox.querySelector('h2').focus();
  }
  drawGates();

  const states = new Map(objectives.map(({ id }) => [id, mastery(progress, id).state]));
  const total = (state) => [...states.values()].filter((entry) => entry === state).length;
  const streak = streaks(progress.studyDays, today);
  const running = runningAttempt(progress) ?? progress.miniInProgress;
  const fact = (name, value, small) => h('div', {}, h('dt', {}, name), h('dd', {}, String(value), small && h('small', {}, ` ${small}`)));

  const mocks = [...progress.mocks].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const counted = new Set(firstAttempts(progress.mocks));
  const mockBars = mocks.slice(-COLUMNS).map((mock) => ({
    percent: mock.percent ?? 0, hollow: !counted.has(mock), tick: mockTitle(mock.mockId).replace(/^\D+/, isPretest(mock.mockId) ? 'P' : 'M'),
    title: `${mockTitle(mock.mockId)}, ${fullDay(dayString(new Date(mock.submittedAt)))}: ${mock.percent}%`,
  }));
  const weeks = weeklyScores(progress.attempts);
  const started = objectives.filter(({ id }) => states.get(id) === 'part');

  // A saved result changes the check "Passed an outside practice exam" and the amount of work in the plan.
  const official = officialSection({ objectives, onSaved: () => drawGates() });

  root.append(pageHeader(page.title, page.about),
    ...problems.map((text) => notice('warning', text)),
    ...(running ? [notice('info', h('span', {}, `${mockTitle(running.mockId)} is running. `, h('a', { href: `#/mock/${examSlug(running.mockId)}` }, 'Go back to it'), '.'))] : []),
    h('dl', { class: 'facts' },
      fact('Mastered', total('full'), `of ${objectives.length}`),
      fact('Study streak', streak.current, streak.current === 1 ? 'day' : 'days'),
      fact('Days studied', streak.total, streak.best > 1 ? `best row ${streak.best}` : '')),
    gateBox,
    official,
    beforeSection(progress, syllabus),
    confidenceSection(progress, tasks, titles),
    h('section', {},
      h('h2', {}, 'Scores over time'),
      mocks.length ? columns(`Mock exams, oldest first${mocks.length > COLUMNS ? `, last ${COLUMNS}` : ''}`, mockBars, MOCK_PASS)
        : h('p', {}, 'Your mock scores appear here after the first mock exam.'),
      progress.minis.length > 0 && columns(`Mini-mocks, oldest first${progress.minis.length > COLUMNS ? `, last ${COLUMNS}` : ''}`,
        progress.minis.slice(-COLUMNS).map((mini) => ({ percent: mini.percent, tick: shortDay(dayString(new Date(mini.submittedAt))), title: `${fullDay(dayString(new Date(mini.submittedAt)))}: ${mini.percent}%` })), MOCK_PASS),
      mockBars.some((bar) => bar.hollow) && h('p', { class: 'soft' }, 'Filled: a first attempt of a mock (M), which counts. Outline: a repeat or a free pretest (P), which does not.'),
      weeks.length ? columns(`Practice answers correct, by week${weeks.length === COLUMNS ? `, last ${COLUMNS} weeks with answers` : ''}`,
        weeks.map((week) => ({ percent: week.percent, tick: shortDay(week.week), title: `Week of ${fullDay(week.week)}: ${week.correct} of ${week.total} correct` })))
        : h('p', {}, 'Your weekly practice scores appear here after the first questions.')),
    h('section', {},
      h('h2', {}, 'Mock history'),
      mocks.length ? h('ul', { class: 'history plain' }, [...mocks].reverse().map((mock) => h('li', {},
        h('div', { class: 'history-head' },
          h('h3', {}, mockTitle(mock.mockId)), h('strong', {}, `${mock.percent}%`)),
        h('p', {}, [
          fullDay(dayString(new Date(mock.submittedAt))),
          mock.startedAt && `${clockText(Math.max(0, Math.round((Date.parse(mock.submittedAt) - Date.parse(mock.startedAt)) / 1000)))} minutes`,
          counted.has(mock) ? 'counts towards readiness' : 'does not count',
        ].filter(Boolean).join(', ')),
        mock.byDomain && h('p', {}, Object.entries(mock.byDomain).map(([id, score]) => `D${id} ${score.percent}%`).join(' · ')),
        mock.startedAt && h('a', { class: 'link-row', href: reportHash(mock), 'aria-label': `Open the report of ${mockTitle(mock.mockId)}, ${fullDay(dayString(new Date(mock.submittedAt)))}` }, 'Open the report'))))
        : h('p', {}, 'No mock taken yet. ', h('a', { href: '#/mock' }, 'Open Mock exam'))),
    h('section', {},
      h('h2', {}, 'Mastery map'),
      h('p', {}, `${total('full')} mastered, ${total('part')} started, ${total('empty')} not started. Tap a bubble to open its lesson.`),
      h('p', { class: 'soft' }, 'Mastered means: the lesson is complete, the last 5 answers are right without a guess, and one answer 7 or more days after the lesson was right too.'),
      started.length > 0 && h('details', {}, h('summary', {}, `What ${count(started.length, 'started objective')} still ${started.length === 1 ? 'needs' : 'need'}`),
        h('ul', { class: 'plain gaps' }, started.map(({ id, title }) => {
          const text = masteryGaps(progress, id, today).join(', ');
          return h('li', {}, h('a', { class: 'link-row', href: `#/quiz/${id}` }, `${id} ${title}`), h('p', {}, `${text[0].toUpperCase()}${text.slice(1)}.`));
        }))),
      answerSheet(syllabus, (id) => states.get(id), { empty: 'not started', part: 'started', full: 'mastered' })),
    copyButton('Copy progress for Claude', () => progressText({
      progress: store.get(), syllabus, today, reviewsDue: dueItems(store.get().reviews, today, goalOf(store.get()).examDate).length,
    })));
  if (params[0] === 'official') setTimeout(() => official.scrollIntoView()); // after the router has moved to the top
}
