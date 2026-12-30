// The mock exam: choose one, take it against the clock, then review it.
//   #/mock             all mocks
//   #/mock/1           the start page, or the exam itself while it runs
//   #/mock/mini        a mini-mock: 20 practice questions in 28 minutes, new ones first
//   #/mock/pretest-1   our free version of the AWS pretest. pretest-2: of the AWS practice exam
//   #/mock/1/<time>    the report of one attempt. <time> is its start in milliseconds
//
// The running exam lives in progress.mockInProgress:
//   { mockId, startedAt, minutes, ids, seed, index, answers: {[id]: [optionId]}, flagged: [id],
//     seconds: {[id]: time on screen} }
// It is saved after every answer, so a refresh or a closed tab loses nothing. The clock
// keeps running while the page is closed, as in the real exam.
import { active, FREE_TEST_NUMBERS, indexSyllabus, loadFreeTest, loadMock, loadQuestions, loadSyllabus, MOCK_NUMBERS } from '../core/data.js';
import { domainOf, mainObjective } from '../core/ids.js';
import { DISCLAIMER, OFFICIAL_TESTS } from '../core/official.js';
import { DOMAIN_PASS, firstAttempts, MOCK_PASS, MOCK_QUESTIONS, mocksNeeded, mockTitle } from '../core/readiness.js';
import { interleave, recordAnswer } from '../core/review.js';
import {
  answerState, clockText, isCorrect, mockDeadline, paceOfAttempt, scoreQuestions, secondsLeft, shuffle, SLOW_SECONDS, suggestReason,
} from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, emptyState, external, h, icon, inline, notice, pageHeader } from '../core/ui.js';
import { MAIN_MOCKS } from './plan.js';
import { choice, choices, domainScores, findQuestions, loadForObjectives, questionReview, reviewFlags, save, seededRandom } from './quiz.js';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const showTime = (time) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export { mockTitle };
/** The link to the report of a saved attempt. */
export const reportHash = (attempt) => `#/mock/${attempt.mockId.replace(/^mock-/, '')}/${Date.parse(attempt.startedAt)}`;

/** The page of a mock: '1', 'mini' or 'pretest-1'. */
export const mockHash = (mockId) => `#/mock/${mockId.replace(/^mock-/, '')}`;

// --- The attempt: no page code here -----------------------------------------------------

/** A mini-mock has the pace of the exam: 90 minutes for 65 questions are 28 minutes for 20. */
export const MINI = { id: 'mini', title: 'Mini-mock', minutes: 28 };

/**
 * The questions of a mini-mock: practice questions, never seen ones first, then the ones seen
 * longest ago. It never takes a question of a full mock, so no first attempt is used up.
 * @param quotas { [domain number]: how many }
 */
export function pickMini(pool, quotas, progress, random = Math.random) {
  const last = {};
  for (const { itemId, at } of progress.attempts) if (!(last[itemId] > at)) last[itemId] = at;
  const picked = Object.entries(quotas).flatMap(([domain, count]) =>
    shuffle(pool.filter((question) => domainOf(mainObjective(question)) === Number(domain)), random)
      .sort((a, b) => (last[a.id] ?? '').localeCompare(last[b.id] ?? '')).slice(0, count));
  return interleave(shuffle(picked, random));
}

/** Our own free version of an AWS test. It never counts towards readiness. */
const isFree = (mockId) => FREE_TEST_NUMBERS.some((n) => mockId === `pretest-${n}`);

/** The file of a mock. A mini-mock has no file: its questions are in the attempt. */
async function fileOf({ mockId, ids }) {
  if (isFree(mockId)) return loadFreeTest(mockId.replace('pretest-', ''));
  if (mockId !== MINI.id) return loadMock(mockId.replace('mock-', ''));
  const { found, errors } = await findQuestions(ids ?? []);
  if (errors.length) throw errors[0];
  return { ...MINI, complete: true, items: [...found.values()] };
}

export function newAttempt(mock, now = new Date()) {
  return {
    mockId: mock.id, startedAt: now.toISOString(), minutes: mock.minutes, ids: active(mock.items).map((q) => q.id),
    seed: `${now.getTime()}-${Math.random()}`, index: 0, answers: {}, flagged: [], seconds: {},
  };
}

/** The running attempt, or null. A damaged one, for example from an edited backup, is null too. */
export function runningAttempt(progress) {
  const attempt = progress.mockInProgress;
  const usable = attempt && (attempt.mockId === MINI.id || isFree(attempt.mockId) || MOCK_NUMBERS.some((n) => attempt.mockId === `mock-${n}`)) && !Number.isNaN(Date.parse(attempt.startedAt))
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
    recordAnswer(progress, { question, selected: attempt.answers[question.id] ?? [], confidence: null, source: attempt.mockId === MINI.id ? 'practice' : 'mock' }, end);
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
  const { items } = await fileOf(attempt);
  let result = null;
  save((progress) => { result = submitAttempt(progress, attempt.startedAt, items); });
  return result;
}

// --- The report: no page code here --------------------------------------------------------

export const REASONS = [
  ['gap', 'I did not know it'], ['misread', 'I misread the question'], ['confused', 'I confused two services or terms'], ['blank', 'I gave no answer'],
];

/**
 * The names that options use: 'Amazon Athena' -> 'Athena', and
 * 'Amazon Simple Queue Service (Amazon SQS)' -> 'Simple Queue Service' and 'SQS'.
 */
export const shortNames = (syllabus) => syllabus.inScopeServices.flatMap(({ name }) =>
  name.replace(/\)$/, '').split(' (').map((part) => part.replace(/^(Amazon|AWS) /, '')));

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

/** The three most useful next steps: [{ text, href, link }]. */
export function nextActions({ attempt, wrong, objectives, nextMock = null }) {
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
  if (nextMock) actions.push({ text: `Take ${mockTitle(`mock-${nextMock}`)} when your mistakes are fixed.`, href: `#/mock/${nextMock}`, link: `Open mock ${nextMock}` });
  actions.push(
    { text: 'See what is still missing before you book the exam.', href: '#/progress', link: 'Open Progress' },
    { text: 'Keep your memory fresh with the reviews that are due.', href: '#/today', link: 'Open Today' },
    { text: 'Take a mixed quiz, so that no topic fades.', href: '#/quiz', link: 'Open Quiz' },
  );
  return actions.slice(0, 3);
}

// --- Page ----------------------------------------------------------------------------------

const FLAG_PATH = 'M6 21V4M6 4.5h11l-2.5 4 2.5 4H6';
function flagIcon() {
  const svg = icon('check');
  svg.firstChild.setAttribute('d', FLAG_PATH);
  svg.classList.add('flag');
  return svg;
}

const ANNOUNCE = [30, 10, 5, 1]; // minutes left, for screen readers

/** Runs the exam in `root`. Returns a function that stops the clock. */
function runExam(root, { items, onEnd }) {
  const { startedAt, ids, seed } = runningAttempt(store.get());
  const questions = questionsOf({ ids }, items);
  const attempt = () => runningAttempt(store.get());
  const isMine = (progress) => runningAttempt(progress)?.startedAt === startedAt;
  let index = Math.min(Math.max(Math.trunc(Number(attempt().index)) || 0, 0), questions.length - 1); // a damaged place never stops the exam
  let ended = false;
  let announced = Infinity;

  // Time on screen for each question. It is kept here, and saved together with the next change.
  let since = null; // when the question on screen appeared, or came back
  const spent = {};
  function measure(goesOn) {
    if (since !== null) spent[questions[index].id] = (spent[questions[index].id] ?? 0) + (Date.now() - since) / 1000;
    since = goesOn && !document.hidden ? Date.now() : null;
  }
  /** Adds the measured time to the attempt. Call it inside a save. */
  function addTimes(current) {
    current.seconds ??= {};
    for (const [id, seconds] of Object.entries(spent)) {
      current.seconds[id] = Math.round(((current.seconds[id] ?? 0) + seconds) * 10) / 10;
      delete spent[id];
    }
  }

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
    ended = true;
    measure(false);
    stop();
    save((progress) => {
      if (isMine(progress)) addTimes(progress.mockInProgress);
      submitAttempt(progress, startedAt, items);
    });
    onEnd(startedAt);
  }

  /** Saves a change of the running attempt. After the deadline nothing can change. */
  function keep(change) {
    if (ended) return;
    const current = attempt();
    if (!current) { ended = true; stop(); onEnd(startedAt); return; }
    if (secondsLeft(current) === 0) { end(); return; }
    measure(since !== null);
    save((progress) => {
      if (!isMine(progress)) return;
      addTimes(progress.mockInProgress);
      change(progress.mockInProgress);
    });
    if (!ended) showAnswered();
  }

  function showAnswered() {
    const current = attempt();
    if (!current) return;
    const { answers } = current;
    answered.textContent = `${questions.filter((q) => answerState(q, answers[q.id]) === 'full').length} of ${questions.length} answered`;
  }

  function tick() {
    if (ended) return;
    const current = attempt();
    if (!current) { ended = true; stop(); onEnd(startedAt); return; }
    const left = secondsLeft(current);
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
    measure(false);
    index = next;
    keep((current) => { current.index = next; });
    if (!ended) draw(true);
  }

  function draw(moveFocus) {
    const question = questions[index];
    const { answers, flagged } = attempt();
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
    measure(true);
  }

  /** The navigator: every question with its state, and the only place to submit. */
  function overview() {
    tick(); // ends the exam when the time is over or the attempt is gone
    if (ended) return;
    keep(() => {}); // saves the time on the question
    if (ended) return;
    since = null;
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
  const wake = () => { if (!document.hidden) tick(); };
  const seen = () => { // a question is not on screen while the page is hidden
    if (ended || !host.querySelector('.question')) return;
    if (document.hidden) keep(() => {}); else measure(true);
  };
  document.addEventListener('visibilitychange', seen);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('focus', wake);
  const unsubscribe = store.subscribe((progress) => {
    if (!ended && !isMine(progress)) { ended = true; stop(); onEnd(startedAt); } // submitted or reset in another tab
  });
  function stop() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', wake);
    document.removeEventListener('visibilitychange', seen);
    window.removeEventListener('pageshow', wake);
    window.removeEventListener('focus', wake);
    unsubscribe();
  }
  showAnswered();
  draw(false);
  tick();
  return stop;
}

function runningNotice(running) {
  return notice('info', h('span', {}, `${mockTitle(running.mockId)} is running, with ${clockText(secondsLeft(running))} left. `,
    h('a', { href: mockHash(running.mockId) }, 'Go back to it'), '.'));
}

/** Where the time went, or a line that says it was not measured. */
function paceSection(attempt, questions) {
  const pace = paceOfAttempt(attempt, Object.fromEntries(questions.map((question) => [question.id, isCorrect(question, attempt.answers?.[question.id])])));
  const heading = h('h2', {}, 'Your pace');
  if (!pace) return [heading, h('p', {}, 'Not measured in this attempt.')];
  const { median, slow, slowRight } = pace;
  const byId = new Map(questions.map((question, i) => [question.id, { question, number: i + 1 }]));
  return [heading,
    h('p', {}, `Half of the questions took you ${clockText(median)} or less. The exam gives about 1:23 for each one.`),
    slow.length ? h('p', {}, `${count(slow.length, 'question')} took longer than ${SLOW_SECONDS / 60} minutes, and you got ${slowRight} of them right. In the exam, choose your best answer after about 2 minutes, flag it and go on.`)
      : h('p', {}, `No question took longer than ${SLOW_SECONDS / 60} minutes. Your pace fits the exam.`),
    slow.length > 0 && h('ol', { class: 'slow' }, slow.slice(0, SHOWN_SLOW).map(({ id, seconds, right }) => h('li', {},
      icon(right ? 'check' : 'cross'),
      h('span', {}, h('strong', {}, clockText(seconds)), ` ${right ? 'Correct' : 'Wrong'}, question ${byId.get(id).number}: `, inline(byId.get(id).question.stem))))),
    slow.length > SHOWN_SLOW && h('p', { class: 'soft' }, `And ${slow.length - SHOWN_SLOW} more. Every question below shows its time.`),
  ].filter(Boolean);
}
const SHOWN_SLOW = 5;

const attemptsOf = (progress, mockId) => progress.mocks.filter((mock) => mock.mockId === mockId)
  .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));

async function listPage(root, page) {
  const files = await Promise.allSettled(MOCK_NUMBERS.map(loadMock));
  const progress = store.get();
  const running = runningAttempt(progress);
  root.append(pageHeader(page.title, page.about), ...(running ? [runningNotice(running)] : []),
    h('ul', { class: 'mocks' }, MOCK_NUMBERS.map((number, i) => {
      const { status, value: file, reason } = files[i];
      const past = attemptsOf(progress, `mock-${number}`);
      const title = h('h2', {}, `Mock exam ${number}`);
      if (status === 'rejected') return h('li', {}, title, notice('warning', reason.userMessage ?? 'This mock could not load.'));
      return h('li', {}, title,
        h('p', {}, past.length ? `First attempt: ${past[0].percent}% on ${showTime(past[0].submittedAt)}.${past.length > 1 ? ` ${count(past.length - 1, 'repeat')}.` : ''}`
          : file.complete ? 'Not taken yet.' : `Not ready yet: ${active(file.items).length} of ${MOCK_QUESTIONS} questions are written.`),
        h('div', { class: 'row' },
          file.complete && h('a', { class: `button${past.length ? ' button-quiet' : ''}`, href: `#/mock/${number}`, 'aria-label': `${past.length ? 'Repeat' : 'Open'} mock exam ${number}` }, past.length ? 'Repeat' : 'Open'),
          past.length > 0 && past[0].startedAt && h('a', { class: 'button button-quiet', href: reportHash(past.at(-1)), 'aria-label': `Last report of mock exam ${number}` }, 'Last report')));
    })),
    h('p', {}, 'Mock exams 5 and 6 are a reserve. You need them only when the first four do not give you three good results in a row.'),
    freeSection(progress),
    h('section', { class: 'mini' }, h('h2', {}, MINI.title),
      h('p', {}, '20 practice questions in 28 minutes, at exam speed. Take it as often as you like: it never uses questions of a full mock, and it does not count towards readiness.'),
      h('div', { class: 'row' }, h('a', { class: 'button button-quiet', href: mockHash(MINI.id) }, 'Open the mini-mock'))),
    h('p', {}, h('a', { class: 'link-row', href: '#/progress' }, 'See your mock history and what is missing before you book')));
}

/** Each paid AWS test next to our free version, so that the learner can choose. */
function freeSection(progress) {
  return h('section', { class: 'free-tests' }, h('h2', {}, 'AWS pretest and practice exam, or our free versions'),
    h('p', {}, 'AWS has two full tests for this exam. They need a paid AWS Skill Builder subscription. Without it, take the free versions that we built. You can also take both.'),
    notice('warning', DISCLAIMER),
    h('ul', { class: 'mocks' }, OFFICIAL_TESTS.filter(({ free }) => free).map(({ title, url, free }) => {
      const past = attemptsOf(progress, free);
      return h('li', {}, h('h3', {}, title),
        h('p', {}, past.length ? `Free version, first attempt: ${past[0].percent}% on ${showTime(past[0].submittedAt)}.` : `${MOCK_QUESTIONS} questions in 90 minutes, in both versions.`),
        h('div', { class: 'row' },
          h('a', { class: `button${past.length ? ' button-quiet' : ''}`, href: mockHash(free) }, `${past.length ? 'Repeat' : 'Open'} the ${mockTitle(free).toLowerCase()}`),
          past.length > 0 && h('a', { class: 'button button-quiet', href: reportHash(past.at(-1)), 'aria-label': `Last report of the ${mockTitle(free).toLowerCase()}` }, 'Last report'),
          external(url, `Official ${title.toLowerCase()} on AWS (paid)`)));
    })),
    h('p', {}, h('a', { class: 'link-row', href: '#/progress/official' }, 'Enter an official result, or choose the free versions for your plan')));
}

function startPage(root, { file, onStart }) {
  const free = isFree(file.id);
  const past = attemptsOf(store.get(), file.id);
  const running = runningAttempt(store.get());
  root.append(pageHeader(file.title),
    ...(running ? [runningNotice(running)] : []),
    ...(past.length ? [notice('info', h('span', {}, `You took this ${free ? 'test' : 'mock'} ${count(past.length, 'time')}. ${free ? 'The first score is the honest one' : 'A repeat does not count towards readiness'}, because you remember the questions. `,
      past.at(-1).startedAt && h('a', { href: reportHash(past.at(-1)) }, 'See the last report')))] : []));
  if (!file.complete || !active(file.items).length) {
    root.append(emptyState({
      title: 'This mock is not ready yet', message: `${active(file.items).length} of ${MOCK_QUESTIONS} questions are written.`,
      action: h('a', { class: 'button', href: '#/quiz' }, 'Take a quiz'),
    }));
    return;
  }
  if (free) root.append(notice('warning', DISCLAIMER));
  root.append(
    h('ul', {},
      h('li', {}, `${count(active(file.items).length, 'question')} in ${file.minutes} minutes. You see no feedback until the end.`),
      h('li', {}, h('strong', {}, 'The clock never stops'), ', also when you lock the phone or close the page. At the end your answers are submitted for you.'),
      h('li', {}, 'You can move freely, change answers and flag questions. Everything is saved after each tap.'),
      h('li', {}, 'A blank counts as wrong. There is no penalty for a guess.'),
      free ? h('li', {}, 'The questions are used nowhere else on this site. The score does not count towards readiness.')
        : !past.length && h('li', {}, `Only this first attempt counts towards readiness. The target is ${MOCK_PASS}%, and ${DOMAIN_PASS}% in each domain over your last 3 mocks.`)),
    ...(running ? [] : [h('button', { type: 'button', class: 'button', onclick: onStart }, past.length ? `Repeat ${free ? 'the ' : ''}${mockTitle(file.id).toLowerCase()}` : 'Start the exam')]));
}

/** The start page of a mini-mock. The questions are chosen when it starts. */
function miniPage(root, syllabus, onStart) {
  const running = runningAttempt(store.get());
  const past = attemptsOf(store.get(), MINI.id);
  const status = h('p', { role: 'status' });
  const quotas = Object.fromEntries(syllabus.domains.map((domain) => [domain.id.slice(1), domain.diagnosticQuestions]));
  const total = Object.values(quotas).reduce((sum, n) => sum + n, 0);
  const button = h('button', {
    type: 'button', class: 'button',
    async onclick() {
      button.disabled = true;
      status.textContent = 'Loading questions…';
      try {
        const pool = await loadForObjectives(loadQuestions, indexSyllabus(syllabus).objectives.map(({ id }) => id));
        if (status.isConnected) onStart(pickMini(pool, quotas, store.get()));
      } catch (error) {
        console.error(error);
        status.textContent = error.userMessage ?? 'The mini-mock could not start. Try again.';
        button.disabled = false;
      }
    },
  }, 'Start the mini-mock');
  root.append(...[pageHeader(MINI.title),
    running && runningNotice(running),
    h('ul', {},
      h('li', {}, `${total} questions in ${MINI.minutes} minutes: the speed of the real exam, and the same share of each domain.`),
      h('li', {}, 'They are practice questions from the whole exam, also from lessons you have not done. New ones come first.'),
      h('li', {}, h('strong', {}, 'The clock never stops'), ', and you see no feedback until the end.'),
      h('li', {}, 'It is training for speed. It does not count towards readiness, and no full mock is used up.')),
    past.length > 0 && h('p', {}, `You took ${count(past.length, 'mini-mock')}. The last score: ${past.at(-1).percent}%. `, h('a', { href: reportHash(past.at(-1)) }, 'See the last report'), '.'),
    !running && button, status].filter(Boolean));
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
  const taken = new Set(store.get().mocks.map((mock) => mock.mockId));
  // Mocks after the main ones are a reserve: suggest one only when it is needed.
  const reserveNeeded = mocksNeeded(firstAttempts(store.get().mocks), syllabus.domains.map((domain) => Number(domain.id.slice(1)))) > 0;
  const nextMock = MOCK_NUMBERS.find((n) => !taken.has(`mock-${n}`) && (n <= MAIN_MOCKS || reserveNeeded)) ?? null;
  const seconds = Math.round((Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) / 1000);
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
      h('ol', { class: 'actions' }, nextActions({ attempt: now, wrong, objectives, nextMock }).map(({ text, href, link }) =>
        h('li', {}, h('p', {}, text), h('a', { class: 'link-row', href }, link)))));
  }
  drawSummary();

  const list = h('div', {});
  const right = (question) => isCorrect(question, attempt.answers?.[question.id]);
  const isFlagged = (question) => attempt.flagged?.includes(question.id) ?? false;
  const filters = { wrong: (q) => !right(q), flagged: isFlagged, all: () => true };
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
        h('span', {}, `${i + 1}. ${label}${attempt.seconds?.[question.id] ? `, ${clockText(Math.round(attempt.seconds[question.id]))}` : ''}${isFlagged(question) ? ', flagged' : ''}: `, inline(question.stem))));
    }));
    if (!list.children.length) list.append(h('p', {}, 'None.'));
  }
  const start = size('wrong') ? 'wrong' : 'all';
  const filter = choices('Show', 'filter', [['wrong', `Wrong (${size('wrong')})`], ['flagged', `Flagged (${size('flagged')})`], ['all', `All (${size('all')})`]], start, 'choices-row');
  filter.addEventListener('change', (event) => drawList(event.target.value));
  drawList(start);

  root.append(pageHeader(`${file.title}: report`, `Taken on ${showTime(attempt.startedAt)}.`),
    ...(attempt.timedOut ? [notice('info', 'The time ran out, so your answers were submitted for you.')] : []),
    h('p', { class: 'score' }, h('strong', {}, `${attempt.correct} of ${attempt.total}`), ` correct (${attempt.percent}%)`),
    h('p', { class: 'target' }, icon(attempt.percent >= MOCK_PASS ? 'check' : 'info'),
      h('span', {}, attempt.percent >= MOCK_PASS ? `You reached the ${MOCK_PASS}% target of this site.` : `The target of this site is ${MOCK_PASS}%.`,
        counts ? '' : isFree(file.id) ? ' The free tests do not count towards readiness.' : ' This attempt does not count towards readiness, because only a full first attempt does.')),
    ...(isFree(file.id) ? [notice('warning', DISCLAIMER)] : []),
    h('p', {}, `Time used: ${clockText(seconds)} of ${clockText((attempt.minutes ?? file.minutes) * 60)} minutes${questions.length ? `, about ${Math.round(seconds / questions.length)} seconds for each question` : ''}.`),
    h('p', { class: 'soft' }, 'This is a raw percentage. AWS does not publish how marks become the scaled score of 100 to 1,000, so it is not converted.'),
    h('h2', {}, 'Score by domain'), domainScores(attempt.byDomain ?? {}, syllabus),
    ...paceSection(attempt, questions),
    summary,
    h('h2', { class: 'explained-title' }, 'Every question explained'),
    ...(missing > 0 ? [notice('warning', `${count(missing, 'question')} of this attempt ${missing === 1 ? 'is' : 'are'} no longer on the site.`)] : []),
    filter, list,
    h('p', {}, h('a', { class: 'link-row', href: '#/mock' }, 'Back to all mocks')));
}

export async function render(root, { page, params, isCurrent }) {
  const open = (startedAt, mockId) => location.replace(reportHash({ mockId, startedAt })); // replace: Back must not reopen the exam
  const settled = await settleExpired();
  if (!isCurrent()) return undefined;
  if (settled && location.hash !== reportHash(settled)) { open(settled.startedAt, settled.mockId); return undefined; }

  if (!params.length) { await listPage(root, page); return undefined; }
  const mini = params[0] === MINI.id;
  const number = MOCK_NUMBERS.find((n) => String(n) === params[0]);
  const free = isFree(params[0]);
  if (!number && !mini && !free) {
    root.append(emptyState({ title: 'There is no such mock', action: h('a', { class: 'button', href: '#/mock' }, 'See all mocks') }));
    root.prepend(h('h1', {}, page.title));
    return undefined;
  }
  const time = params[1] ? Number(params[1]) : null;
  const wanted = time === null ? runningAttempt(store.get()) : store.get().mocks.find((mock) => mock.mockId === MINI.id && Date.parse(mock.startedAt) === time);
  const [file, syllabus] = await Promise.all([
    mini ? fileOf({ mockId: MINI.id, ids: wanted?.mockId === MINI.id ? wanted.ids : [] }) : free ? fileOf({ mockId: params[0] }) : loadMock(number), loadSyllabus()]);
  if (!isCurrent()) return undefined;
  if (time !== null) { await reportPage(root, { file, time, syllabus }); return undefined; }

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
  const begin = () => {
    save((progress) => { if (!runningAttempt(progress)) progress.mockInProgress = newAttempt(file); });
    const mine = runningAttempt(store.get());
    if (mine?.mockId !== file.id) { location.replace('#/mock'); return; } // another mock was started in another tab
    exam();
    window.scrollTo(0, 0);
    root.querySelector('h2')?.focus({ preventScroll: true });
  };
  if (running?.mockId === file.id && questionsOf(running, file.items).length) exam();
  else if (mini) miniPage(root, syllabus, (questions) => { file.items = questions; begin(); });
  else {
    startPage(root, {
      file, onStart: begin,
    });
  }
  return () => stop();
}
