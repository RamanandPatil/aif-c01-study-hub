// The mock exam: choose one, take it against the clock, then review it.
//   #/mock             all mocks
//   #/mock/1           the start page, or the exam itself while it runs
//   #/mock/1/<time>    the report of one attempt. <time> is its start in milliseconds
//   #/mock/pretest-1   a free pretest, with the same three pages. It never counts towards readiness
//   #/mock/mini        the mini-mock, with the same three pages. Its rules are in core/mini.js
//
// The running exam lives in progress.mockInProgress:
//   { mockId, startedAt, minutes, ids, seed, index, answers: {[id]: [optionId]}, flagged: [id],
//     times: {[id]: milliseconds} }
// It is saved after every answer, so a refresh or a closed tab loses nothing. The clock
// keeps running while the page is closed, as in the real exam.
import { active, EXAM_IDS, indexSyllabus, loadExam, loadMock, loadPretest, loadQuestions, loadSyllabus, MOCK_NUMBERS, PRETEST_NUMBERS } from '../core/data.js';
import { mainObjective } from '../core/ids.js';
import { createStopwatch, paceReport, RUSHED_SECONDS, SLOW_FACTOR } from '../core/pace.js';
import { MINI_ID, MINI_MINUTES, MINI_QUESTIONS, newMini, pickMini, submitMini } from '../core/mini.js';
import { isPretest, OFFICIAL_URL, onlyFree, openTests, pretestTitle } from '../core/official.js';
import { DOMAIN_PASS, firstAttempts, MOCK_PASS, MOCK_QUESTIONS, mocksStillNeeded } from '../core/readiness.js';
import { recordAnswer } from '../core/review.js';
import {
  answerState, clockText, isCorrect, mockDeadline, scoreQuestions, secondsLeft, shuffle, suggestReason,
} from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, icon, inline, notice, pageHeader } from '../core/ui.js';
import { PLANNED_MOCKS } from './plan.js';
import {
  choice, choices, domainScores, findQuestions, loadForObjectives, questionReview, resultView, reviewFlags, save, seededRandom,
} from './quiz.js';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const showTime = (time) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const mockTitle = (mockId) => (mockId === MINI_ID ? 'Mini-mock' : pretestTitle(mockId.replace(/^mock-/, 'Mock exam ')));
/** 'mock-1' -> '1', 'pretest-1' -> 'pretest-1': the part of the address after #/mock/ */
export const examSlug = (mockId) => mockId.replace(/^mock-/, '');
/** The link to the report of a saved attempt. */
export const reportHash = (attempt) => `#/mock/${examSlug(attempt.mockId)}/${Date.parse(attempt.startedAt)}`;

// --- The attempt: no page code here -----------------------------------------------------

export function newAttempt(mock, now = new Date()) {
  return {
    mockId: mock.id, startedAt: now.toISOString(), minutes: mock.minutes, ids: active(mock.items).map((q) => q.id),
    seed: `${now.getTime()}-${Math.random()}`, index: 0, answers: {}, flagged: [], times: {},
  };
}

/** The running attempt, or null. A damaged one, for example from an edited backup, is null too. */
export function runningAttempt(progress) {
  const attempt = progress.mockInProgress;
  const usable = attempt && EXAM_IDS.includes(attempt.mockId) && !Number.isNaN(Date.parse(attempt.startedAt))
    && attempt.minutes > 0 && Array.isArray(attempt.ids) && Array.isArray(attempt.flagged)
    && attempt.answers && Object.values(attempt.answers).every(Array.isArray);
  return usable ? attempt : null;
}

/** The questions of an attempt in its own order, also ones that were retired since. */
export function questionsOf(attempt, items) {
  const byId = new Map(items.map((question) => [question.id, question]));
  return (attempt.ids ?? Object.keys(attempt.answers ?? {})).map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Marks the running attempt and saves it. Call inside store.update(). Does nothing when
 * that attempt is no longer running, so two open tabs cannot save it twice.
 * The attempt never ends later than its deadline, even when the learner comes back next day.
 */
export function submitAttempt(progress, startedAt, items, now = new Date()) {
  const attempt = runningAttempt(progress);
  if (attempt?.startedAt !== startedAt) return null;
  const questions = questionsOf(attempt, items);
  const deadline = mockDeadline(attempt);
  const end = new Date(Math.min(Math.max(now.getTime(), Date.parse(startedAt)), deadline));
  const { correct, total, percent, byDomain } = scoreQuestions(questions, attempt.answers);
  for (const question of questions) {
    recordAnswer(progress, { question, selected: attempt.answers[question.id] ?? [], confidence: null, source: 'mock' }, end);
  }
  const { index, ...kept } = attempt;
  const result = { ...kept, submittedAt: end.toISOString(), timedOut: now.getTime() >= deadline, correct, total, percent, byDomain, reasons: {} };
  progress.mocks.push(result);
  progress.mockInProgress = null;
  return result;
}

/** Submits an attempt whose time ran out while no exam page was open. Returns it, or null. */
export async function settleExpired() {
  const attempt = runningAttempt(store.get());
  if (!attempt || secondsLeft(attempt) > 0) return null;
  const { items } = await loadExam(attempt.mockId);
  let result = null;
  save((progress) => { result = submitAttempt(progress, attempt.startedAt, items); });
  return result;
}

/** Every question of a mini-mock. Without all of them it cannot be marked, so a file that fails is an error. */
async function miniQuestions(attempt) {
  const { found, errors } = await findQuestions(attempt.ids);
  if (errors.length) throw errors[0];
  return questionsOf(attempt, [...found.values()]);
}

/** Like settleExpired(), for the mini-mock. */
export async function settleMini() {
  const attempt = store.get().miniInProgress;
  if (!attempt || secondsLeft(attempt) > 0) return null;
  const items = await miniQuestions(attempt);
  let result = null;
  save((progress) => { result = submitMini(progress, attempt.startedAt, items); });
  return result;
}

// --- The report: no page code here --------------------------------------------------------

export const REASONS = [
  ['gap', 'I did not know it'], ['misread', 'I misread the question'], ['confused', 'I confused two services or terms'], ['blank', 'I gave no answer'],
];

/** 'Amazon Bedrock' -> 'Bedrock', so that it matches the short names used in options. */
export const shortNames = (syllabus) => syllabus.inScopeServices.map((service) => service.name.replace(/^(Amazon|AWS) /, '').replace(/ \(.*\)$/, ''));

/** Every wrong answer with its reason: what the learner chose, else the first guess of the site. */
export function wrongAnswers(attempt, questions, serviceNames = []) {
  return questions.filter((question) => !isCorrect(question, attempt.answers?.[question.id]))
    .map((question) => ({
      question, reason: attempt.reasons?.[question.id] ?? suggestReason(question, attempt.answers?.[question.id], serviceNames),
    }));
}

/** [['gap', 4], ['blank', 1]], most common first. */
export function mistakePattern(wrong) {
  return REASONS.map(([id]) => [id, wrong.filter((entry) => entry.reason === id).length])
    .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
}

/** The official AWS test that the plan has now: { test, onlyFree }, or null. `mocksTaken`: different mocks, not repeats. */
export function officialStep(progress, mocksTaken) {
  const test = openTests(progress).find(({ afterMocks }) => afterMocks > 0 && afterMocks <= mocksTaken);
  return test ? { test, onlyFree: onlyFree(progress, test) } : null;
}

function officialAction({ test, onlyFree: free }) {
  const own = pretestTitle(test.free);
  if (free) return { text: `Take ${own} before your next mock. It takes the place of the paid ${test.title} of AWS in your plan.`, href: `#/mock/${test.free}`, link: `Open ${own}` };
  return { text: `Take the ${test.title} on AWS Skill Builder before your next mock. It can show gaps that this site misses. It needs a paid subscription. ${own} of this site is the free way.`, href: OFFICIAL_URL, link: 'Open AWS Skill Builder' };
}

/** The three most useful next steps: [{ text, href, link }]. */
export function nextActions({ attempt, wrong, objectives, nextMock = null, officialNext = null }) {
  const actions = [];
  const missed = {};
  for (const { question } of wrong) missed[mainObjective(question)] = (missed[mainObjective(question)] ?? 0) + 1;
  const n = Object.fromEntries(mistakePattern(wrong));

  if (n.blank >= 3) {
    actions.push({ text: `${n.blank} questions had no answer. There is no penalty for a guess, so answer every question at first sight, flag the hard ones and come back.`, href: '#/quiz', link: 'Practise in exam mode' });
  }
  const domain = Object.entries(attempt.byDomain ?? {}).sort(([, a], [, b]) => a.percent - b.percent)[0];
  const worst = Object.entries(missed).sort((a, b) => b[1] - a[1]
    || (domain ? (b[0][0] === domain[0]) - (a[0][0] === domain[0]) : 0) || a[0].localeCompare(b[0]))[0];
  if (worst) {
    const title = objectives.find((objective) => objective.id === worst[0])?.title ?? '';
    actions.push({ text: `Study ${worst[0]} ${title} again. You missed ${count(worst[1], 'question')} on it.`, href: `#/learn/${worst[0]}`, link: `Open lesson ${worst[0]}` });
  }
  if (domain && domain[1].percent < DOMAIN_PASS) {
    actions.push({ text: `Practise D${domain[0]}, your lowest domain at ${domain[1].percent}%. You need ${DOMAIN_PASS}% over 3 mocks.`, href: `#/quiz/D${domain[0]}`, link: `Take a D${domain[0]} quiz` });
  }
  if (n.confused >= 2) actions.push({ text: `You confused similar services or terms ${n.confused} times. Read what separates them.`, href: '#/compare', link: 'Open Compare' });
  if (n.misread >= 2) actions.push({ text: `You misread ${n.misread} questions. Read the last sentence first, and look for words such as MOST, LEAST and NOT.`, href: '#/quiz', link: 'Practise slowly' });
  if (wrong.length) actions.push({ text: 'Retest your mistakes. Each needs one correct answer to a different question.', href: '#/mistakes', link: 'Open Mistakes' });
  const outside = officialNext && officialAction(officialNext);
  if (outside) actions.push(outside);
  if (nextMock) actions.push({ text: `Take ${mockTitle(`mock-${nextMock}`)} when your mistakes are fixed.`, href: `#/mock/${nextMock}`, link: `Open mock ${nextMock}` });
  actions.push(
    { text: 'See what is still missing before you book the exam.', href: '#/progress', link: 'Open Progress' },
    { text: 'Keep your memory fresh with the reviews that are due.', href: '#/today', link: 'Open Today' },
    { text: 'Take a mixed quiz, so that no topic fades.', href: '#/quiz', link: 'Open Quiz' },
  );
  const top = actions.slice(0, 3);
  if (outside && !top.includes(outside)) top[2] = outside; // it has a fixed place in the plan, so it always shows
  return top;
}

/** Which questions took too long. `heading`: 'h2' or 'h3'. */
function paceSection(pace, heading) {
  const title = h(heading, {}, 'Your pace');
  if (!pace) return [title, h('p', {}, 'The time for each question was not measured in this attempt. It is measured in every new one.')];
  const { target, limit, slow, slowSeconds, slowRight, rushed, unopened, secondsLeft: left } = pace;
  const top = slow.slice(0, SLOW_SHOWN);
  return [title,
    slow.length
      ? h('p', {}, `${count(slow.length, 'question')} took longer than ${clockText(limit)} minutes, ${SLOW_FACTOR} times your share of ${clockText(target)}.${slow.length > 1 ? ` Together: ${clockText(slowSeconds)} minutes, and ${slowRight} of ${slow.length} right.` : ''}`)
      : h('p', { class: 'target' }, icon('check'), h('span', {}, `No question took too long. The limit here is ${clockText(limit)} minutes, ${SLOW_FACTOR} times your share of ${clockText(target)}.`)),
    slow.length > 0 && h('ul', { class: 'pattern' }, top.map((row) => h('li', {},
      h('strong', {}, clockText(row.seconds)), ` question ${row.number}, ${row.right ? 'right' : 'wrong'}`))),
    slow.length > top.length && h('p', {}, `These are the ${top.length} longest.`),
    slow.length > 0 && h('p', {}, 'After 2 minutes choose your best answer, flag the question and go on. Come back when every question has an answer.'),
    unopened > 0 && h('p', {}, `You never opened ${count(unopened, 'question')}. Each one is a mark you could have guessed.`),
    rushed > 0 && h('p', {}, `${count(rushed, 'wrong answer')} took less than ${RUSHED_SECONDS} seconds. Read the last sentence of the question twice before you choose.`),
    left >= 60 && h('p', {}, `You had ${clockText(left)} minutes left at the end.${pace.rows.every((row) => row.right) ? '' : ' Use them for the questions that you flagged.'}`),
    h('p', { class: 'soft' }, 'This is the time that a question was on the screen, all visits together. It does not include the list of all questions, or a locked phone.'),
  ];
}

// --- Page ----------------------------------------------------------------------------------

const FLAG_PATH = 'M6 21V4M6 4.5h11l-2.5 4 2.5 4H6';
function flagIcon() {
  const svg = icon('check');
  svg.firstChild.setAttribute('d', FLAG_PATH);
  svg.classList.add('flag');
  return svg;
}

const SLOW_SHOWN = 5;
const ANNOUNCE = [30, 10, 5, 1]; // minutes left, for screen readers

/** What runExam() needs to know: where the running attempt is saved, and how it is marked. */
const FULL = { field: 'mockInProgress', submit: submitAttempt };
const MINI = { field: 'miniInProgress', submit: submitMini };

/** Runs the exam in `root`. Returns a function that stops the clock. */
function runExam(root, { items, onEnd, kind = FULL }) {
  const attempt = () => store.get()[kind.field];
  const { startedAt, ids, seed } = attempt();
  const questions = questionsOf({ ids }, items);
  const isMine = (progress) => progress[kind.field]?.startedAt === startedAt;
  let index = Math.min(Math.max(Math.trunc(attempt().index) || 0, 0), questions.length - 1);
  let ended = false;
  let announced = Infinity;
  const watch = createStopwatch();

  const time = h('span', { class: 'time', role: 'timer', 'aria-label': 'Time left' });
  const answered = h('span', { class: 'answered' });
  const live = h('p', { class: 'visually-hidden', role: 'status' });
  const overviewButton = h('button', { type: 'button', class: 'button button-quiet', onclick: () => overview() }, 'All questions');
  const host = h('div', {});
  clear(root).append(
    h('h1', { class: 'exam-title' }, mockTitle(attempt().mockId)),
    h('div', { class: 'exam-bar' }, h('p', {}, time, answered), overviewButton), live, host);

  function end() {
    if (ended) return;
    watch.tick(!document.hidden);
    ended = true;
    stop();
    save((progress) => { if (isMine(progress)) watch.saveTo(progress[kind.field]); kind.submit(progress, startedAt, items); });
    onEnd(startedAt);
  }

  /** Saves a change of the running attempt. After the deadline nothing can change. */
  function keep(change) {
    if (ended) return;
    if (secondsLeft(attempt()) === 0) { end(); return; }
    watch.tick(!document.hidden);
    save((progress) => { if (isMine(progress)) { watch.saveTo(progress[kind.field]); change(progress[kind.field]); } });
    if (!ended) showAnswered();
  }

  /** Saves the time of the question on the screen, before the page can close. */
  function keepTime() {
    watch.tick(!document.hidden);
    if (!ended && watch.spent > 0 && secondsLeft(attempt()) > 0) keep(() => {});
  }

  function showAnswered() {
    const { answers } = attempt();
    answered.textContent = `${questions.filter((q) => answerState(q, answers[q.id]) === 'full').length} of ${questions.length} answered`;
  }

  function tick() {
    if (ended) return;
    watch.tick(!document.hidden);
    const left = secondsLeft(attempt());
    time.textContent = clockText(left);
    time.classList.toggle('low', left <= 300);
    if (left === 0) { end(); return; }
    const mark = ANNOUNCE.filter((minutes) => left <= minutes * 60).at(-1) ?? Infinity;
    if (mark < announced) {
      if (announced !== Infinity || left > mark * 60 - 5) live.textContent = `${count(mark, 'minute')} left`;
      announced = mark;
    }
  }

  function show(view, focus, moveFocus) {
    clear(host).append(view);
    if (!moveFocus) return;
    focus.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function go(next) {
    index = next;
    keep((current) => { current.index = next; });
    if (!ended) draw(true);
  }

  function draw(moveFocus) {
    const question = questions[index];
    const { answers, flagged } = attempt();
    watch.show(question.id);
    const selected = answers[question.id] ?? [];
    const multiple = question.type === 'multiple-response';
    const last = index === questions.length - 1;
    overviewButton.hidden = false;

    const heading = h('h2', { class: 'question-count', tabindex: '-1' }, `Question ${index + 1} of ${questions.length}`);
    const chosen = h('p', { class: 'chosen', role: 'status' });
    const showChosen = (ids_) => { if (multiple) chosen.textContent = `${ids_.length} of ${question.correct.length} chosen${ids_.length > question.correct.length ? '. Too many: remove one.' : ''}`; };
    showChosen(selected);
    const flag = h('button', {
      type: 'button', class: 'button button-quiet flag-button', 'aria-pressed': String(flagged.includes(question.id)),
      onclick() {
        keep((current) => {
          current.flagged = current.flagged.includes(question.id) ? current.flagged.filter((id) => id !== question.id) : [...current.flagged, question.id];
        });
        if (!ended) flag.setAttribute('aria-pressed', String(attempt().flagged.includes(question.id)));
      },
    }, flagIcon(), 'Flag for review');
    const form = h('form', {
      class: 'question',
      onsubmit(event) { event.preventDefault(); if (last) overview(); else go(index + 1); },
    },
    h('fieldset', {
      class: 'options',
      onchange() {
        const now = new FormData(form).getAll('answer');
        keep((current) => { current.answers[question.id] = now; });
        showChosen(now);
      },
    },
    h('legend', { class: 'stem' }, inline(question.stem)),
    shuffle(question.options, seededRandom(`${seed}:${question.id}`)).map((option) => choice({
      type: multiple ? 'checkbox' : 'radio', name: 'answer', value: option.id, checked: selected.includes(option.id),
    }, inline(option.text)))),
    multiple && chosen,
    h('div', { class: 'row exam-moves' },
      h('button', { type: 'button', class: 'button button-quiet', disabled: index === 0, onclick: () => go(index - 1) }, 'Back'),
      h('button', { type: 'submit', class: 'button' }, last ? 'Review and submit' : 'Next')),
    h('div', { class: 'row' }, flag));
    show(h('section', { class: 'player' }, heading, form), heading, moveFocus);
  }

  /** The navigator: every question with its state, and the only place to submit. */
  function overview() {
    if (secondsLeft(attempt()) === 0) { end(); return; }
    keepTime();
    watch.show(null);
    const { answers, flagged } = attempt();
    overviewButton.hidden = true;
    const words = { empty: 'no answer', part: 'not finished', full: 'answered' };
    const states = questions.map((question) => answerState(question, answers[question.id]));
    const total = (state) => states.filter((entry) => entry === state).length;
    const flags = questions.filter((question) => flagged.includes(question.id)).length;
    const heading = h('h2', { tabindex: '-1' }, 'All questions');
    const facts = [
      total('empty') > 0 && `${count(total('empty'), 'question has', 'questions have')} no answer.`,
      total('part') > 0 && `${count(total('part'), 'question has', 'questions have')} the wrong number of options chosen.`,
      flags > 0 && `${count(flags, 'question is', 'questions are')} flagged.`,
    ].filter(Boolean);
    const box = h('div', { class: 'submit-box' });
    const ask = () => {
      const sure = h('h3', { tabindex: '-1' }, 'Submit the exam?');
      clear(box).append(sure,
        h('p', {}, [...facts, 'You cannot change your answers after this.'].join(' ')),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'button', onclick: end }, 'Submit now'),
          h('button', { type: 'button', class: 'button button-quiet', onclick() { closed(); box.querySelector('button').focus(); } }, 'Keep working')));
      sure.focus();
    };
    const closed = () => clear(box).append(h('button', { type: 'button', class: 'button', onclick: ask }, 'Submit exam'));
    closed();
    show(h('section', { class: 'overview' }, heading,
      h('p', {}, facts.length ? `${facts.join(' ')} A blank counts as wrong, so guess before you submit.` : 'Every question has an answer.'),
      h('ul', { class: 'legend' }, Object.entries(words).map(([state, text]) =>
        h('li', { class: `bubble-${state}` }, h('span', { 'aria-hidden': 'true' }), text)), h('li', {}, flagIcon(), 'flagged')),
      h('ol', { class: 'navigator' }, questions.map((question, i) => h('li', {}, h('button', {
        type: 'button', class: `bubble bubble-${states[i]}`, 'aria-current': i === index ? 'true' : null,
        'aria-label': `Question ${i + 1}, ${words[states[i]]}${flagged.includes(question.id) ? ', flagged' : ''}`,
        onclick: () => go(i),
      }, h('span', {}, String(i + 1)), flagged.includes(question.id) && flagIcon())))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'button button-quiet', onclick: () => draw(true) }, `Back to question ${index + 1}`)),
      box), heading, true);
  }

  // A sleeping tab runs no timers, so look at the clock again the moment it wakes up.
  const timer = setInterval(tick, 500);
  const wake = () => { if (document.hidden) keepTime(); else tick(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('pagehide', keepTime);
  window.addEventListener('focus', wake);
  const unsubscribe = store.subscribe((progress) => {
    if (!ended && !isMine(progress)) { ended = true; stop(); onEnd(startedAt); } // submitted or reset in another tab
  });
  function stop() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('pageshow', wake);
    window.removeEventListener('pagehide', keepTime);
    window.removeEventListener('focus', wake);
    unsubscribe();
  }
  showAnswered();
  draw(false);
  tick();
  return () => { keepTime(); stop(); };
}

function runningNotice(running) {
  return notice('info', h('span', {}, `${mockTitle(running.mockId)} is running, with ${clockText(secondsLeft(running))} left. `,
    h('a', { href: `#/mock/${examSlug(running.mockId)}` }, 'Go back to it'), '.'));
}

/** The one exam whose clock runs now, or null. Only one can run at a time. */
const anyRunning = (progress) => runningAttempt(progress) ?? progress.miniInProgress;

const attemptsOf = (progress, mockId) => progress.mocks.filter((mock) => mock.mockId === mockId)
  .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

/** The site owner chose this wording (30 December 2026). Do not change it without their yes. */
export const PRETEST_NOTICE = 'This is not an official AWS test. It was built by the site owner with the help of AI, and it reflects our own opinion of what the exam covers. The real test can be different, and a good score here does not guarantee a pass.';

async function listPage(root, page) {
  const [files, pretests] = await Promise.all([Promise.allSettled(MOCK_NUMBERS.map(loadMock)), Promise.allSettled(PRETEST_NUMBERS.map(loadPretest))]);
  const progress = store.get();
  const running = anyRunning(progress);
  const mini = progress.minis.at(-1);
  root.append(pageHeader(page.title, page.about), ...(running ? [runningNotice(running)] : []),
    h('ul', { class: 'mocks' }, h('li', {}, h('h2', {}, 'Mini-mock'),
      h('p', {}, `${MINI_QUESTIONS} practice questions in ${MINI_MINUTES} minutes. It uses no question of a full mock. ${mini ? `Last score: ${mini.percent}% on ${showTime(mini.submittedAt)}.` : 'Not taken yet.'}`),
      h('div', { class: 'row' },
        h('a', { class: 'button', href: `#/mock/${MINI_ID}`, 'aria-label': 'Open the mini-mock' }, 'Open'),
        mini && h('a', { class: 'button button-quiet', href: reportHash(mini), 'aria-label': 'Last report of the mini-mock' }, 'Last report'))),
    MOCK_NUMBERS.map((number, i) => examRow(`mock-${number}`, files[i], progress))),
    h('section', { 'aria-labelledby': 'pretests-title' },
      h('h2', { id: 'pretests-title' }, 'Free pretests'),
      h('p', {}, 'Two more full tests, for learners who do not want to pay for the official AWS pretest and the official AWS practice exam. All questions are new.'),
      notice('info', PRETEST_NOTICE),
      h('ul', { class: 'mocks' }, PRETEST_NUMBERS.map((number, i) => examRow(`pretest-${number}`, pretests[i], progress))),
      h('p', {}, h('a', { class: 'link-row', href: '#/progress/official' }, 'See the official AWS tests, and enter your results'))),
    h('p', {}, h('a', { class: 'link-row', href: '#/progress' }, 'See your mock history and what is missing before you book')));
}

/** One exam in the list: a mock or a free pretest. */
function examRow(id, { status, value: file, reason }, progress) {
  const past = attemptsOf(progress, id);
  const name = mockTitle(id);
  const spoken = isPretest(id) ? name.toLowerCase() : name.replace('Mock', 'mock');
  const title = h(isPretest(id) ? 'h3' : 'h2', {}, name);
  if (status === 'rejected') return h('li', {}, title, notice('warning', reason.userMessage ?? 'This mock could not load.'));
  return h('li', {}, title,
    h('p', {}, past.length ? `First attempt: ${past[0].percent}% on ${showTime(past[0].submittedAt)}.${past.length > 1 ? ` ${count(past.length - 1, 'repeat')}.` : ''}`
      : file.complete ? 'Not taken yet.' : `Not ready yet: ${active(file.items).length} of ${MOCK_QUESTIONS} questions are written.`),
    h('div', { class: 'row' },
      file.complete && h('a', { class: `button${past.length ? ' button-quiet' : ''}`, href: `#/mock/${examSlug(id)}`, 'aria-label': `${past.length ? 'Repeat' : 'Open'} ${spoken}` }, past.length ? 'Repeat' : 'Open'),
      past.length > 0 && past[0].startedAt && h('a', { class: 'button button-quiet', href: reportHash(past.at(-1)), 'aria-label': `Last report of ${spoken}` }, 'Last report')));
}

function startPage(root, { file, onStart }) {
  const free = isPretest(file.id);
  const past = attemptsOf(store.get(), file.id);
  const running = anyRunning(store.get());
  root.append(pageHeader(file.title),
    ...(running ? [runningNotice(running)] : []),
    ...(past.length ? [notice('info', h('span', {}, `You took this ${free ? 'pretest' : 'mock'} ${count(past.length, 'time')}. ${free ? 'A repeat says little, because you remember the questions.' : 'A repeat does not count towards readiness, because you remember the questions.'} `,
      past.at(-1).startedAt && h('a', { href: reportHash(past.at(-1)) }, 'See the last report')))] : []));
  if (!file.complete || !active(file.items).length) {
    root.append(emptyState({
      title: 'This mock is not ready yet', message: `${active(file.items).length} of ${MOCK_QUESTIONS} questions are written.`,
      action: h('a', { class: 'button', href: '#/quiz' }, 'Take a quiz'),
    }));
    return;
  }
  root.append(
    ...(free ? [notice('warning', PRETEST_NOTICE)] : []),
    h('ul', {},
      h('li', {}, `${count(active(file.items).length, 'question')} in ${file.minutes} minutes. You see no feedback until the end.`),
      h('li', {}, h('strong', {}, 'The clock never stops'), ', also when you lock the phone or close the page. At the end your answers are submitted for you.'),
      h('li', {}, 'You can move freely, change answers and flag questions. Everything is saved after each tap.'),
      h('li', {}, 'A blank counts as wrong. There is no penalty for a guess.'),
      free && h('li', {}, 'It does not count towards "Ready to book". It is a check with new questions, in place of a paid AWS test.'),
      !free && !past.length && h('li', {}, `Only this first attempt counts towards readiness. The target is ${MOCK_PASS}%, and ${DOMAIN_PASS}% in each domain over your last 3 mocks.`)),
    ...(running ? [] : [h('button', { type: 'button', class: 'button', onclick: onStart }, past.length ? `Repeat ${free ? 'the pretest' : mockTitle(file.id).replace('Mock', 'mock')}` : free ? 'Start the pretest' : 'Start the exam')]));
}

async function reportPage(root, { file, time, syllabus }) {
  const flags = await reviewFlags();
  const find = (progress) => progress.mocks.find((mock) => mock.mockId === file.id && Date.parse(mock.startedAt) === time);
  const attempt = find(store.get());
  if (!attempt) {
    root.append(pageHeader(file.title), emptyState({
      title: 'This report is not on this device', message: 'Reports stay in the browser where you took the exam, unless you import a backup.',
      action: h('a', { class: 'button', href: '#/mock' }, 'See all mocks'),
    }));
    return;
  }
  const questions = questionsOf(attempt, file.items);
  const { objectives } = indexSyllabus(syllabus);
  const names = shortNames(syllabus);
  const counts = firstAttempts(store.get().mocks).includes(attempt);
  const taken = new Set(store.get().mocks.map((mock) => mock.mockId).filter((id) => !isPretest(id)));
  // Mocks after the planned ones are a reserve: suggest one only when it is needed.
  const reserveNeeded = mocksStillNeeded(store.get().mocks) > 0;
  const nextMock = MOCK_NUMBERS.find((n) => !taken.has(`mock-${n}`) && (n <= PLANNED_MOCKS || reserveNeeded)) ?? null;
  const officialNext = officialStep(store.get(), taken.size);
  const seconds = attempt.startedAt
    ? Math.max(0, Math.round((Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) / 1000))
    : null;
  const missing = (attempt.total ?? questions.length) - questions.length;
  const summary = h('div', {});

  function drawSummary() {
    const now = find(store.get()) ?? attempt;
    const wrong = wrongAnswers(now, questions, names);
    const pattern = mistakePattern(wrong);
    clear(summary).append(
      ...(pattern.length ? [
        h('h2', {}, 'Your mistake pattern'),
        h('ul', { class: 'pattern' }, pattern.map(([id, n]) => h('li', {}, h('strong', {}, String(n)), ` ${REASONS.find(([key]) => key === id)[1]}`))),
        h('p', { class: 'soft' }, 'The site makes a first guess. Correct it below each wrong answer, because only you know the reason.'),
      ] : []),
      h('h2', {}, 'Your next three actions'),
      h('ol', { class: 'actions' }, nextActions({ attempt: now, wrong, objectives, nextMock, officialNext }).map(({ text, href, link }) =>
        h('li', {}, h('p', {}, text), h('a', { class: 'link-row', href, rel: 'noopener' }, link)))));
  }
  drawSummary();

  const list = h('div', {});
  const right = (question) => isCorrect(question, attempt.answers?.[question.id]);
  const isFlagged = (question) => attempt.flagged?.includes(question.id) ?? false;
  const pace = paceReport(attempt, questions);
  const slowIds = new Set(pace?.slow.map((row) => row.id));
  const filters = { wrong: (q) => !right(q), flagged: isFlagged, slow: (q) => slowIds.has(q.id), all: () => true };
  const size = (filter) => questions.filter(filters[filter]).length;
  function reviewOf(question) {
    const selected = attempt.answers?.[question.id] ?? [];
    const body = h('div', {}, questionReview(question, { selected, seed: attempt.seed ?? '', flags, past: true }));
    if (!right(question) && selected.length) {
      const current = wrongAnswers(find(store.get()) ?? attempt, [question], names)[0].reason;
      const why = choices('Why did you miss it?', `reason-${question.id}`, REASONS.filter(([id]) => id !== 'blank'), current);
      why.addEventListener('change', (event) => {
        save((progress) => { const mock = find(progress); if (mock) (mock.reasons ??= {})[question.id] = event.target.value; });
        drawSummary();
      });
      body.append(why);
    }
    return body;
  }
  function drawList(filter) {
    clear(list).append(...questions.map((question, i) => [question, i]).filter(([question]) => filters[filter](question)).map(([question, i]) => {
      const blank = !(attempt.answers?.[question.id] ?? []).length;
      const label = right(question) ? 'Correct' : blank ? 'No answer' : 'Wrong';
      return h('details', {
        class: 'explained',
        // 65 full explanations at once are slow on a phone, so each is built when it opens.
        ontoggle(event) { if (event.target === event.currentTarget && event.target.open && event.target.children.length === 1) event.target.append(reviewOf(question)); },
      }, h('summary', {}, icon(right(question) ? 'check' : 'cross'),
        h('span', {}, `${i + 1}. ${label}${isFlagged(question) ? ', flagged' : ''}${pace?.rows[i].seconds ? `, ${clockText(pace.rows[i].seconds)}` : ''}: `, inline(question.stem))));
    }));
    if (!list.children.length) list.append(h('p', {}, 'None.'));
  }
  const start = size('wrong') ? 'wrong' : 'all';
  const filter = choices('Show', 'filter', [['wrong', `Wrong (${size('wrong')})`], ['flagged', `Flagged (${size('flagged')})`], ...(slowIds.size ? [['slow', `Slow (${slowIds.size})`]] : []), ['all', `All (${size('all')})`]], start, 'choices-row');
  filter.addEventListener('change', (event) => drawList(event.target.value));
  drawList(start);

  root.append(pageHeader(`${file.title}: report`, `Taken on ${showTime(attempt.startedAt)}.`),
    ...(attempt.timedOut ? [notice('info', 'The time ran out, so your answers were submitted for you.')] : []),
    ...(isPretest(file.id) ? [notice('info', PRETEST_NOTICE)] : []),
    h('p', { class: 'score' }, h('strong', {}, `${attempt.correct} of ${attempt.total}`), ` correct (${attempt.percent}%)`),
    h('p', { class: 'target' }, icon(attempt.percent >= MOCK_PASS ? 'check' : 'info'),
      h('span', {}, attempt.percent >= MOCK_PASS ? `You reached the ${MOCK_PASS}% target of this site.` : `The target of this site is ${MOCK_PASS}%.`,
        counts ? '' : isPretest(file.id) ? ' A free pretest never counts towards readiness.' : ' This attempt does not count towards readiness, because only a full first attempt does.')),
    ...(seconds !== null ? [h('p', {}, `Time used: ${clockText(seconds)} of ${clockText((attempt.minutes ?? file.minutes) * 60)} minutes${questions.length ? `, about ${Math.round(seconds / questions.length)} seconds for each question` : ''}.`)] : []),
    h('p', { class: 'soft' }, 'This is a raw percentage. AWS does not publish how marks become the scaled score of 100 to 1,000, so it is not converted.'),
    h('h2', {}, 'Score by domain'), domainScores(attempt.byDomain ?? {}, syllabus),
    h('section', {}, paceSection(pace, 'h2')),
    summary,
    h('h2', { class: 'explained-title' }, 'Every question explained'),
    ...(missing > 0 ? [notice('warning', `${count(missing, 'question')} of this attempt ${missing === 1 ? 'is' : 'are'} no longer on the site.`)] : []),
    filter, list,
    h('p', {}, h('a', { class: 'link-row', href: '#/mock' }, 'Back to all mocks')));
}

// --- Mini-mock --------------------------------------------------------------------------------

function miniStartPage(root, { syllabus, isCurrent, onStart }) {
  const running = anyRunning(store.get());
  const problem = h('p', { class: 'form-problem', role: 'alert' });
  const start = h('button', {
    type: 'button', class: 'button',
    async onclick() {
      start.disabled = true;
      problem.textContent = '';
      try {
        const pool = await loadForObjectives(loadQuestions, indexSyllabus(syllabus).objectives.map(({ id }) => id));
        if (!isCurrent()) return;
        const questions = pickMini(pool, syllabus.domains, store.get().attempts);
        save((progress) => { if (!anyRunning(progress)) progress.miniInProgress = newMini(questions, progress.attempts); });
        await onStart();
      } catch (error) {
        console.error(error);
        problem.textContent = error.userMessage ?? 'The mini-mock could not start. Try again.';
      }
      start.disabled = false;
    },
  }, 'Start the mini-mock');
  root.append(pageHeader('Mini-mock', 'Practise the speed of the exam without using up a full mock.'),
    ...(running ? [runningNotice(running)] : []),
    h('ul', {},
      h('li', {}, `${MINI_QUESTIONS} questions in ${MINI_MINUTES} minutes, split over the 5 domains like the exam. You see no feedback until the end.`),
      h('li', {}, h('strong', {}, 'The clock never stops'), ', also when you lock the phone or close the page. At the end your answers are submitted for you.'),
      h('li', {}, 'The questions come from the practice set. New ones come first, then the ones you saw longest ago.'),
      h('li', {}, 'It does not count as a mock for readiness. Wrong answers go to Mistakes, as in a quiz.'),
      h('li', {}, 'Topics that you did not study yet are in it too, so it helps most when you have finished most lessons.')),
    ...(running ? [] : [start, problem]));
}

/** One paragraph for each fact about the time and the questions of a mini-mock. */
function miniFacts(attempt, minis) {
  const seconds = Math.max(0, Math.round((Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) / 1000));
  const target = Math.round((attempt.minutes * 60) / attempt.total);
  const scores = minis.filter((mini) => mini.submittedAt <= attempt.submittedAt).slice(-5).map((mini) => `${mini.percent}%`);
  return [
    h('p', {}, `Time used: ${clockText(seconds)} of ${clockText(attempt.minutes * 60)} minutes, about ${Math.round(seconds / attempt.total)} seconds for each question. The exam gives you about ${target}.`),
    attempt.seenBefore > 0 && h('p', {}, `You saw ${attempt.seenBefore} of the ${attempt.total} questions before, so the score can be a little too high.`),
    scores.length > 1 && h('p', {}, `Your last mini-mocks, oldest first: ${scores.join(', ')}.`),
    h('p', { class: 'soft' }, `Aim for ${MOCK_PASS}%, as in a full mock. With ${attempt.total} questions one answer changes the score by ${Math.round(100 / attempt.total)} points, so look at several results. This score does not count towards readiness.`),
  ];
}

async function miniReportPage(root, { time, syllabus }) {
  const { minis } = store.get();
  const attempt = minis.find((mini) => Date.parse(mini.startedAt) === time);
  if (!attempt) {
    root.append(pageHeader('Mini-mock'), emptyState({
      title: 'This report is not on this device', message: 'Reports stay in the browser where you took the exam, unless you import a backup.',
      action: h('a', { class: 'button', href: '#/mock' }, 'See all mocks'),
    }));
    return;
  }
  const [questions, flags] = await Promise.all([miniQuestions(attempt), reviewFlags()]);
  const { correct, total, percent, byDomain, answers, seed } = attempt;
  root.append(pageHeader('Mini-mock: report', `Taken on ${showTime(attempt.startedAt)}.`),
    ...(attempt.timedOut ? [notice('info', 'The time ran out, so your answers were submitted for you.')] : []),
    resultView({
      questions, session: { seed }, answers: Object.fromEntries(questions.map(({ id }) => [id, { selected: answers[id] ?? [], confidence: null }])),
      score: { correct, total, percent, byDomain, results: scoreQuestions(questions, answers).results },
    }, {
      title: 'Your result', syllabus, flags, message: [...miniFacts(attempt, minis), paceSection(paceReport(attempt, questions), 'h3')],
      actions: [
        h('a', { class: 'button', href: '#/mistakes' }, 'Open Mistakes'),
        h('a', { class: 'button button-quiet', href: `#/mock/${MINI_ID}` }, 'Take another mini-mock'),
        h('a', { class: 'button button-quiet', href: '#/mock' }, 'Back to all mocks'),
      ],
    }));
}

export async function render(root, { page, params, isCurrent }) {
  const open = (startedAt, mockId) => location.replace(reportHash({ mockId, startedAt })); // replace: Back must not reopen the exam
  const settled = await settleExpired();
  if (!isCurrent()) return undefined;
  if (settled && location.hash !== reportHash(settled)) { open(settled.startedAt, settled.mockId); return undefined; }

  if (params[0] === MINI_ID) {
    const [settledMini, syllabus] = await Promise.all([settleMini(), loadSyllabus()]);
    if (!isCurrent()) return undefined;
    if (settledMini && location.hash !== reportHash(settledMini)) { open(settledMini.startedAt, MINI_ID); return undefined; }
    if (params[1]) { await miniReportPage(root, { time: Number(params[1]), syllabus }); return undefined; }
    let stopMini = () => {};
    const run = async () => {
      const running = store.get().miniInProgress;
      if (!running) { location.replace('#/mock'); return; } // another exam was started in another tab
      const items = await miniQuestions(running);
      if (!isCurrent()) return;
      stopMini = runExam(root, {
        items, kind: MINI,
        onEnd(startedAt) {
          if (store.get().minis.some((mini) => mini.startedAt === startedAt)) open(startedAt, MINI_ID); else location.replace('#/mock');
        },
      });
    };
    if (store.get().miniInProgress) await run();
    else {
      miniStartPage(root, {
        syllabus, isCurrent,
        async onStart() { await run(); window.scrollTo(0, 0); root.querySelector('.player h2')?.focus({ preventScroll: true }); },
      });
    }
    return () => stopMini();
  }

  if (!params.length) { await listPage(root, page); return undefined; }
  const examId = EXAM_IDS.find((id) => examSlug(id) === params[0]);
  if (!examId) {
    root.append(emptyState({ title: 'There is no such mock', action: h('a', { class: 'button', href: '#/mock' }, 'See all mocks') }));
    root.prepend(h('h1', {}, page.title));
    return undefined;
  }
  const [file, syllabus] = await Promise.all([loadExam(examId), loadSyllabus()]);
  if (!isCurrent()) return undefined;
  if (params[1]) { await reportPage(root, { file, time: Number(params[1]), syllabus }); return undefined; }

  let stop = () => {};
  const exam = () => {
    stop = runExam(root, {
      items: file.items,
      onEnd(startedAt) {
        const saved = store.get().mocks.some((mock) => mock.startedAt === startedAt);
        if (saved) open(startedAt, file.id); else location.replace('#/mock');
      },
    });
  };
  const running = runningAttempt(store.get());
  if (running?.mockId === file.id && questionsOf(running, file.items).length) exam();
  else {
    startPage(root, {
      file,
      onStart() {
        save((progress) => { if (!anyRunning(progress)) progress.mockInProgress = newAttempt(file); });
        const mine = runningAttempt(store.get());
        if (mine?.mockId !== file.id) { location.replace('#/mock'); return; } // another mock was started in another tab
        exam();
        window.scrollTo(0, 0);
        root.querySelector('h2')?.focus({ preventScroll: true });
      },
    });
  }
  return () => stop();
}
