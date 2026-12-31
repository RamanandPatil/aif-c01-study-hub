// Readiness gate, mastery map, scores over time, mock history and study streak.
import { indexSyllabus, loadChangelog, loadSyllabus } from '../core/data.js';
import { addDays, dayString, daysBetween, isDay } from '../core/dates.js';
import { beforeAndNow, domainTestScore, ENOUGH_ANSWERS, LEVELS, confidenceReport, firstAnswers, firstAnswersByDomain, sureButWrong } from '../core/insight.js';
import { comparePretest, DISCLAIMER, OFFICIAL_TESTS, officialResult, PASS_SCORE, QUESTION_SET_SIZE, setOfficialResult } from '../core/official.js';
import { checkReadiness, firstAttempts, MOCK_PASS, SHOWN_POINTS } from '../core/readiness.js';
import { countedAttempts, dueItems, goalOf, mastery } from '../core/review.js';
import { clockText, percent } from '../core/scoring.js';
import { store } from '../core/store.js';
import { answerSheet, clear, external, h, icon, notice, pageHeader } from '../core/ui.js';
import { mockHash, mockTitle, reportHash, runningAttempt, settleExpired } from './mock.js';
import { loadCourse, updateTarget } from './plan.js';
import { choice, choices, copyButton, domainScores, save } from './quiz.js';
import { progressText } from './today.js';
import { markRead } from './updates.js';

const COLUMNS = 6; // more do not fit on a phone
const SHOWN_TOPICS = 5;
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
    if (!['check', 'practice', 'compare', 'domain-test'].includes(attempt.source)) continue; // mocks have their own chart
    const day = dayString(new Date(attempt.at));
    const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
    const week = weeks[monday] ??= { week: monday, correct: 0, total: 0 };
    week.total += 1;
    if (attempt.correct) week.correct += 1;
  }
  return Object.values(weeks).sort((a, b) => a.week.localeCompare(b.week)).slice(-limit)
    .map((week) => ({ ...week, percent: percent(week.correct, week.total) }));
}

/** The weekly scores of new questions and of repeated ones, apart. */
export function newAndRepeated(attempts) {
  const first = new Set(firstAnswers(attempts));
  return { fresh: weeklyScores([...first]), repeated: weeklyScores(attempts.filter((attempt) => !first.has(attempt))) };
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

const LEVEL_STEPS = [['learning', 'Learning'], ['on-track', 'On track'], ['ready', 'Ready to book']];

/** The three levels, with the current one marked by a sign, by text for screen readers, and by weight. */
function levelSteps(level) {
  const now = LEVEL_STEPS.findIndex(([id]) => id === level);
  return h('ol', { class: 'levels' }, LEVEL_STEPS.map(([, label], i) => h('li', { class: i < now ? 'is-reached' : i === now ? 'is-now' : '', 'aria-current': i === now ? 'step' : null },
    h('span', { class: 'step-mark', 'aria-hidden': 'true' }), label)));
}

/** The diagnostic next to the newest first answers in each domain. */
function beforeSection(progress, syllabus) {
  if (!progress.diagnostic) return null;
  const rows = beforeAndNow(progress, syllabus.domains.map((domain) => Number(domain.id.slice(1))));
  const part = (label, score) => h('div', {}, h('dt', {}, label), h('dd', {}, score ? [h('strong', {}, `${Math.floor(score.percent)}%`), ` ${score.correct} of ${score.total}`] : 'Not enough answers yet'));
  return h('section', { class: 'before' }, h('h2', {}, 'Before and now'),
    h('p', { class: 'soft' }, 'Before: your diagnostic. Now: your last 20 new questions in the domain, so no repeats. The diagnostic has only 3 to 5 questions for each domain, so read this as a hint.'),
    h('ul', { class: 'plain' }, rows.map(({ domain, before, now }) => h('li', {},
      h('h3', {}, `D${domain} ${syllabus.domains.find((entry) => entry.id === `D${domain}`).title}`),
      h('dl', {}, part('Before', before), part('Now', now))))));
}

/** The first try of each domain test. */
function domainTestSection(progress, syllabus) {
  return h('section', { class: 'domain-tests' }, h('h2', {}, 'Domain tests'),
    h('p', { class: 'soft' }, 'Your first try, with questions that you had never seen. 80% or more is solid.'),
    h('ul', { class: 'domain-scores' }, syllabus.domains.map((domain) => {
      const score = domainTestScore(progress.attempts, Number(domain.id.slice(1)));
      return h('li', {}, h('span', {}, `${domain.id} ${domain.title}`),
        h('span', { class: 'score-number' }, score ? `${score.first.correct} of ${score.first.total} (${score.first.percent}%)` : 'Not taken yet'),
        h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: `width:${score?.first.percent ?? 0}%` })));
    })),
    h('a', { class: 'link-row', href: '#/domain-tests' }, 'Open Domain tests'));
}

const CONFIDENCE_WORDS = { sure: 'Sure', unsure: 'Unsure', guess: 'Guess' };

/** Does "Sure" mean right? From the first answer to each question. */
function confidenceSection(progress, titles) {
  const { levels, verdicts } = confidenceReport(progress.attempts);
  const topics = sureButWrong(progress, [...titles.keys()]);
  const answered = LEVELS.some((level) => levels[level].total > 0);
  return h('section', { class: 'confidence' },
    h('h2', {}, 'Can you trust "Sure"?'),
    !answered ? h('p', {}, 'After each question you say Sure, Unsure or Guess. Here you will see how often each one was right.') : [
      h('p', { class: 'soft' }, 'How often you were right, from your first answer to each question. Mock exams do not ask how sure you are, so they are not in here.'),
      h('ul', { class: 'domain-scores' }, LEVELS.map((level) => h('li', {}, h('span', {}, `You said ${CONFIDENCE_WORDS[level]}`),
        h('span', { class: 'score-number' }, levels[level].total ? `${levels[level].correct} of ${levels[level].total} right (${levels[level].percent}%)` : 'No answers yet'),
        h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: `width:${levels[level].percent}%` }))))),
      verdicts.length ? verdicts.map((text) => h('p', {}, text))
        : levels.sure.total < ENOUGH_ANSWERS && h('p', {}, `After ${ENOUGH_ANSWERS} Sure answers you get a verdict here.`),
      h('h3', {}, 'Sure, but wrong'),
      topics.length ? [
        h('p', {}, 'Repeat these first. You would not check them again in the exam, because you feel sure.'),
        h('ul', { class: 'plain' }, topics.slice(0, SHOWN_TOPICS).map(({ id, count: n }) => h('li', {}, h('a', { class: 'link-row', href: `#/learn/${id}` }, `${id} ${titles.get(id)}: ${count(n, 'answer')}`)))),
        topics.length > SHOWN_TOPICS && h('p', { class: 'soft' }, `And ${count(topics.length - SHOWN_TOPICS, 'more topic')}.`),
        h('a', { class: 'link-row', href: '#/mistakes' }, 'Retest them in Mistakes'),
      ] : h('p', {}, 'None open. A topic leaves this list when you answer it correctly in a retest.'),
    ]);
}

/** The fields for the result of one official test, and how to read them. `read` returns the result, or the problem as text. */
function resultFields(id, saved) {
  const number = (name, label, value, attributes) => {
    const input = h('input', { type: 'number', id: `result-${name}`, name, value: value ?? '', step: '1', inputmode: 'numeric', ...attributes });
    return { input, field: h('div', { class: 'field' }, h('label', { for: input.id }, label), input) };
  };
  const between = (input, low, high) => input.value !== '' && Number(input.value) >= low && Number(input.value) <= high;
  if (id === 'questionSet') {
    const { input, field } = number('correct', `Correct answers, out of ${QUESTION_SET_SIZE}`, saved?.correct, { min: 0, max: QUESTION_SET_SIZE });
    return { fields: [field], read: () => (between(input, 0, QUESTION_SET_SIZE) && Number.isInteger(Number(input.value)) ? { correct: Number(input.value) } : [input, `Enter a whole number from 0 to ${QUESTION_SET_SIZE}.`]) };
  }
  if (id === 'pretest') {
    const { input, field } = number('percent', 'Your score in percent', saved?.percent, { min: 0, max: 100, step: 'any', inputmode: 'decimal' });
    return { fields: [field], read: () => (between(input, 0, 100) ? { percent: Number(input.value) } : [input, 'Enter a number from 0 to 100.']) };
  }
  const passed = choices('Result', 'result-passed', [['yes', 'Passed'], ['no', 'Not passed']], saved ? (saved.passed ? 'yes' : 'no') : undefined);
  const { input, field } = number('score', 'Scaled score, 100 to 1,000 (optional)', saved?.score, { min: 100, max: 1000 });
  return {
    fields: [passed, field],
    read() {
      const picked = passed.querySelector('input:checked')?.value;
      if (!picked) return [passed.querySelector('input'), 'Choose Passed or Not passed.'];
      if (input.value === '' && !input.validity.badInput) return { passed: picked === 'yes' };
      if (!between(input, 100, 1000)) return [input, 'Enter a score from 100 to 1,000, or leave it empty.'];
      if ((Number(input.value) >= PASS_SCORE) !== (picked === 'yes')) return [input, `AWS needs ${PASS_SCORE} for a pass. Check the score and the result.`];
      return { passed: picked === 'yes', score: Number(input.value) };
    },
  };
}

/** These choices change the amount of work, so a calculated target moves with them, as after the diagnostic. */
async function saveWithPlan(change) {
  const course = await loadCourse().catch(() => null); // without it only the target waits, until the next Save on Plan
  save((next) => { change(next); if (course) updateTarget(next, course); });
}

/** The official AWS tests: links, results, and our free versions. `onChange` runs after each saved change. */
function officialSection(onChange) {
  const box = h('section', { class: 'official' });
  function form(test) {
    const saved = store.get().officialTests[test.id];
    const { fields, read } = resultFields(test.id, saved);
    const day = h('input', { type: 'date', id: 'result-day', name: 'day', value: saved?.day ?? dayString(), max: dayString() });
    const problem = h('p', { class: 'form-problem', role: 'alert' });
    const keep = async (result) => {
      await saveWithPlan((progress) => setOfficialResult(progress, test.id, result));
      draw(null, test.id);
      onChange();
    };
    return h('form', {
      class: 'official-form', novalidate: true,
      onsubmit(event) {
        event.preventDefault();
        const result = read();
        const [field, text] = Array.isArray(result) ? result : isDay(day.value) && day.value <= dayString() ? [] : [day, 'Choose the day of the test, today or earlier.'];
        if (field) { problem.textContent = text; field.focus(); return; }
        keep({ day: day.value, ...result });
      },
    }, fields, h('div', { class: 'field' }, h('label', { for: 'result-day' }, 'Date'), day), problem,
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'button' }, 'Save'),
      h('button', { type: 'button', class: 'button button-quiet', onclick: () => draw(null, test.id) }, 'Cancel'),
      saved && h('button', { type: 'button', class: 'button button-quiet', onclick: () => keep(null) }, 'Remove')));
  }
  /** `editing`: the test whose form is open. `focus`: the test whose button gets the focus. */
  function draw(editing = null, focus = null) {
    const progress = store.get();
    const compared = comparePretest(progress);
    clear(box).append(
      h('h2', { id: 'official-title', tabindex: '-1' }, 'Official AWS tests'),
      h('p', {}, 'AWS wrote these questions, so they show whether this site prepares you well. Enter the result of your first try: AWS repeats the same questions.'),
      h('ul', { class: 'gate-list' }, OFFICIAL_TESTS.map((test) => {
        const result = progress.officialTests[test.id];
        const shown = result && officialResult(test.id, result);
        const own = test.free && progress.mocks.filter((mock) => mock.mockId === test.free).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))[0];
        const text = shown && [shown.text, test.id === 'pretest' && compared && `Your last ${compared.mocks === 1 ? 'mock' : `${compared.mocks} mocks`} on this site: ${compared.average}%.`, `Taken on ${fullDay(result.day)}.`].filter(Boolean).join(' ');
        return h('li', { class: shown ? 'is-passed' : 'is-todo', 'data-test': test.id },
          shown ? icon(test.id === 'practiceExam' && !result.passed ? 'info' : 'check') : h('span', { class: 'ring', 'aria-hidden': 'true' }),
          h('div', {},
            h('div', { class: 'history-head' }, h('h3', {}, test.title), shown && h('strong', {}, shown.score)),
            h('p', {}, text || test.about),
            own && h('p', {}, `Free version of this site: ${own.percent}%, first attempt.`),
            editing === test.id ? form(test) : h('div', { class: 'row' },
              h('button', { type: 'button', class: `button${shown ? ' button-quiet' : ''}`, 'aria-label': `${shown ? 'Change' : 'Enter'} my result: ${test.title}`, onclick: () => draw(test.id) }, shown ? 'Change' : 'Enter my result'),
              !shown && external(test.url, 'Open on AWS'),
              test.free && h('a', { class: 'link-row', href: mockHash(test.free) }, mockTitle(test.free)))));
      })),
      ...(compared?.warning ? [notice('warning', `Your AWS score is ${compared.gap} points below your mocks here. Trust the lower number, and study the topics that AWS marked wrong before you go on.`)] : []),
      choice({
        type: 'checkbox', name: 'noSubscription', value: 'yes', checked: progress.noSubscription,
        async onchange(event) {
          const { checked } = event.target;
          await saveWithPlan((next) => { next.noSubscription = checked; });
          draw();
          onChange();
          box.querySelector('input[name="noSubscription"]').focus();
        },
      }, 'I will not buy the subscription. Put the free versions of this site in my plan.'),
      h('details', {}, h('summary', {}, 'About the free versions'), h('p', {}, DISCLAIMER)));
    if (editing) box.querySelector('form input').focus();
    if (focus) box.querySelector(`[data-test="${focus}"] button`).focus();
  }
  draw();
  return box;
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
  const details = gate.id === 'domains' && gate.missing.length > SHOWN_POINTS && h('details', {}, h('summary', {}, `Show all ${gate.missing.length}`),
    h('ul', { class: 'plain' }, gate.missing.map((text) => h('li', {}, text))));
  const [href, text] = { mocks: ['#/mock', 'Open Mock exam'], domains: ['#/mock', 'Open Mock exam'], mistakes: ['#/mistakes', 'Open Mistakes'] }[gate.id] ?? [];
  return [details, href && h('a', { class: 'link-row', href }, text)];
}

export async function render(root, { page, params, isCurrent }) {
  const [syllabus, changelog] = await Promise.all([loadSyllabus(), loadChangelog()]);
  const problems = [];
  // An exam whose time ran out while the page was closed counts now.
  try { await settleExpired(); } catch (error) {
    console.error(error);
    problems.push(`A finished mock exam could not be marked yet. ${error.userMessage ?? 'Open Mock exam to try again.'}`);
  }
  if (!isCurrent()) return;
  const { objectives } = indexSyllabus(syllabus);
  const titles = new Map(objectives.map(({ id, title }) => [id, title]));
  const today = dayString();
  const progress = store.get();

  const gateBox = h('section', { class: 'readiness', 'aria-labelledby': 'readiness-title' });
  function drawGates(focusId) {
    const { ready, level, track, gates } = checkReadiness({ progress: store.get(), objectiveIds: [...titles.keys()], changes: changelog.entries });
    const left = gates.filter((gate) => !gate.passed).length;
    clear(gateBox).append(...[
      h('h2', { id: 'readiness-title', tabindex: '-1' }, ready ? 'Ready to book' : level === 'on-track' ? 'On track, but not ready to book yet' : 'Not ready to book yet'),
      levelSteps(level),
      h('p', {}, ready ? 'Every check passed. This is a strong sign, not a promise about the real exam.' : level === 'on-track' ? 'Your last new mocks were good in every domain. That is a good sign, not a promise about the real exam. The checks below aim higher, for a top score.'
        : 'First step: reach "On track".'),
      !ready && level === 'learning' && h('ul', { class: 'gate-list track-list' }, track.checks.map((check) => h('li', { class: check.passed ? 'is-passed' : 'is-open' },
        icon(check.passed ? 'check' : 'cross'),
        h('div', {}, h('h3', {}, check.label, h('span', { class: 'visually-hidden' }, check.passed ? ': passed' : ': open')), h('p', {}, check.detail))))),
      !ready && h('h3', { class: 'gate-title' }, `Checks for "Ready to book": ${left} still open`),
      h('ul', { class: 'gate-list' }, gates.map((gate) => h('li', { class: gate.passed ? 'is-passed' : 'is-open' },
        icon(gate.passed ? 'check' : 'cross'),
        h('div', {},
          h('h3', {}, gate.label, h('span', { class: 'visually-hidden' }, gate.passed ? ': passed' : ': open')),
          h('p', {}, gate.detail),
          gate.id === 'mocks' && gate.missing.length > 0 && h('p', {}, `Below ${MOCK_PASS}%: ${gate.missing.join('; ')}.`),
          gate.id === 'outside' && choice({
            type: 'checkbox', name: 'outside', value: 'yes', checked: gate.passed,
            async onchange(event) {
              const passed = event.target.checked;
              await saveWithPlan((next) => { next.outsideExamPassedAt = passed ? new Date().toISOString() : null; });
              drawGates('outside');
            },
          }, 'I passed one'),
          gateLinks(gate, {
            titles, changes: changelog.entries,
            onRead(id) {
              markRead(id);
              drawGates('title');
            },
          })))))].filter(Boolean));
    if (focusId === 'outside') gateBox.querySelector('input[name="outside"]').focus();
    if (focusId === 'title') gateBox.querySelector('h2').focus();
  }
  drawGates();

  const states = new Map(objectives.map(({ id }) => [id, mastery(progress, id).state]));
  const total = (state) => [...states.values()].filter((entry) => entry === state).length;
  const streak = streaks(progress.studyDays, today);
  const running = runningAttempt(progress);
  const fact = (name, value, small) => h('div', {}, h('dt', {}, name), h('dd', {}, String(value), small && h('small', {}, ` ${small}`)));

  const mocks = [...progress.mocks].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const counted = new Set(firstAttempts(progress.mocks));
  const mockBars = mocks.filter((mock) => mock.mockId.startsWith('mock-')).slice(-COLUMNS).map((mock) => ({
    percent: mock.percent ?? 0, hollow: !counted.has(mock), tick: `M${mock.mockId.replace('mock-', '')}`,
    title: `${mockTitle(mock.mockId)}, ${fullDay(dayString(new Date(mock.submittedAt)))}: ${mock.percent}%`,
  }));
  const { fresh, repeated } = newAndRepeated(progress.attempts);
  const weekBars = (weeks) => weeks.map((week) => ({ percent: week.percent, tick: shortDay(week.week), title: `Week of ${fullDay(week.week)}: ${week.correct} of ${week.total} correct` }));
  const lastWeeks = (weeks) => (weeks.length === COLUMNS ? `, last ${COLUMNS} weeks with answers` : '');
  const started = objectives.filter(({ id }) => states.get(id) === 'part');

  root.append(pageHeader(page.title, page.about),
    ...problems.map((text) => notice('warning', text)),
    ...(running ? [notice('info', h('span', {}, `${mockTitle(running.mockId)} is running. `, h('a', { href: mockHash(running.mockId) }, 'Go back to it'), '.'))] : []),
    h('dl', { class: 'facts' },
      fact('Mastered', total('full'), `of ${objectives.length}`),
      fact('Study streak', streak.current, streak.current === 1 ? 'day' : 'days'),
      fact('Days studied', streak.total, streak.best > 1 ? `best row ${streak.best}` : '')),
    gateBox,
    officialSection(() => drawGates()),
    h('section', {},
      h('h2', {}, 'Scores over time'),
      mockBars.length ? columns(`Mock exams, oldest first${mockBars.length === COLUMNS ? `, last ${COLUMNS}` : ''}`, mockBars, MOCK_PASS)
        : h('p', {}, 'Your mock scores appear here after the first mock exam.'),
      mockBars.some((bar) => bar.hollow) && h('p', { class: 'soft' }, 'Filled: a first attempt, which counts. Outline: a repeat, which does not.'),
      fresh.length ? [
        columns(`New questions correct, by week${lastWeeks(fresh)}`, weekBars(fresh)),
        h('p', { class: 'soft' }, 'New means: your first answer to a question. This is the honest score, because you cannot remember the answer.'),
        repeated.length > 0 && h('details', {}, h('summary', {}, 'Show repeated questions too'), columns(`Repeated questions correct, by week${lastWeeks(repeated)}`, weekBars(repeated))),
      ] : h('p', {}, 'Your weekly practice scores appear here after the first questions.')),
    ...(fresh.length ? [h('section', {},
      h('h2', {}, 'New questions by domain'),
      h('p', { class: 'soft' }, 'All your first answers, with the diagnostic and the mocks.'),
      domainScores(firstAnswersByDomain(progress.attempts), syllabus))] : []),
    ...[beforeSection(progress, syllabus)].filter(Boolean),
    domainTestSection(progress, syllabus),
    confidenceSection(progress, titles),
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
  // The plan links to this section. The router first goes to the top, so this runs after it.
  if (params[0] === 'official') {
    setTimeout(() => {
      const heading = root.isConnected && root.querySelector('#official-title');
      if (heading) { heading.scrollIntoView(); heading.focus({ preventScroll: true }); }
    });
  }
}
