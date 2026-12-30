// Quiz page. It also exports the question player, which Learn, Diagnostic and Mistakes
// use, and small helpers for other pages. Styles: css/pages/quiz.css. Another page gets
// them with @import url("quiz.css"); as the first line of its own css file.

import {
  active, indexSyllabus, loadComparisons, loadDiagnostic, loadDomainTest, loadFreeTest, loadLessons, loadMock, loadQuestions, loadReviewFlags, loadSyllabus,
} from '../core/data.js';
import { dayString } from '../core/dates.js';
import { ID_PATTERNS, mainObjective, taskOf } from '../core/ids.js';
import { newQuestions } from '../core/insight.js';
import {
  dueItems, goalOf, interleave, mixingStarted, olderObjectives, pickQuestions, recordAnswer, weakObjectives,
} from '../core/review.js';
import { sourceList } from '../core/references.js';
import { isCorrect, percent, scoreQuestions, shuffle } from '../core/scoring.js';
import { store } from '../core/store.js';
import { clear, copyText, emptyState, h, icon, inline, notice, pageHeader, toast, verifyBadge } from '../core/ui.js';

// --- Helpers for every study page ---------------------------------------------------

/** store.update(), and a message when the change was not saved. */
export function save(change) {
  const saved = store.update(change);
  if (!saved) toast('Not saved. See Settings for the reason.');
  return saved;
}

/** Review flags only add badges, so a broken flags file must not stop studying. */
export async function reviewFlags() {
  try { return (await loadReviewFlags()).flags; } catch (error) { console.error(error); return []; }
}

/** A button that copies a prompt. When the browser blocks copying, the text appears below it. */
export function copyButton(label, getText) {
  const box = h('div', { class: 'copy' });
  const button = h('button', {
    type: 'button', class: 'button button-quiet',
    async onclick() {
      const text = getText();
      if (!text) return;
      const copied = await copyText(text);
      box.querySelector('textarea')?.remove();
      if (copied) return;
      const area = h('textarea', { rows: 6, readonly: true, 'aria-label': `${label}: text to copy` });
      area.value = text;
      box.append(area);
      area.focus();
      area.select();
    },
  }, label);
  box.append(button);
  return box;
}

/** One radio or checkbox row. The control looks like an answer bubble. */
export const choice = ({ type = 'radio', name, value, checked = false, onchange }, ...label) =>
  h('label', { class: 'choice' },
    h('input', { type, name, value, checked, onchange }), h('span', {}, ...label));

/** A group of radio choices. */
export const choices = (legend, name, options, current, className = '') =>
  h('fieldset', { class: `choices ${className}` }, h('legend', {}, legend),
    options.map(([value, label]) => choice({ name, value, checked: value === current }, label)));

/** <option> groups: whole exam, domains and tasks. `extra` goes first: [[value, label]]. */
export function scopeOptions(syllabus, extra, current) {
  const option = ([value, label]) => h('option', { value, selected: value === current }, label);
  const known = [...extra.map(([value]) => value), ...syllabus.domains.flatMap((d) => [d.id, ...d.tasks.map((t) => t.id)])];
  const objective = !known.includes(current) && indexSyllabus(syllabus).objective(current);
  return [
    objective && option([objective.id, `${objective.id} ${objective.title}`]),
    ...extra.map(option),
    ...syllabus.domains.map((domain) => h('optgroup', { label: `${domain.id} ${domain.title}` },
      option([domain.id, `All of ${domain.id}`]),
      domain.tasks.map((task) => option([task.id, `${task.id} ${task.title}`])))),
  ];
}

/**
 * The objective IDs of a scope: 'all', 'D1', '1.1', '1.1.1', 'weak' or 'lessons'
 * (lessons that are complete). null when the scope does not exist.
 */
export function objectivesIn(scope, objectives, progress) {
  const ids = objectives.map((objective) => objective.id);
  if (scope === 'all') return ids;
  if (scope === 'weak') return weakObjectives(progress, ids).map((entry) => entry.id);
  if (scope === 'lessons') return ids.filter((id) => progress.lessons[id]?.completedAt);
  const found = objectives.filter((o) => [o.id, o.taskId, o.domainId].includes(scope)).map((o) => o.id);
  return found.length ? found : null;
}

/** Active items for these objectives. `load` is loadQuestions or loadFlashcards. */
export async function loadForObjectives(load, objectiveIds) {
  const files = await Promise.all([...new Set(objectiveIds.map(taskOf))].map(load));
  const wanted = new Set(objectiveIds);
  return files.flatMap((file) => active(file.items)).filter((item) => wanted.has(mainObjective(item)));
}

const FILE_OF = [
  [ID_PATTERNS.question, (m) => `Q${taskOf(m[1])}`, (m) => loadQuestions(taskOf(m[1])).then((file) => file.items)],
  [ID_PATTERNS.check, (m) => `C${taskOf(m[1])}`, (m) => loadLessons(taskOf(m[1])).then((file) => file.items.flatMap((lesson) => lesson.check))],
  [ID_PATTERNS.diagnostic, () => 'DG', () => loadDiagnostic().then((file) => file.items)],
  [ID_PATTERNS.mock, (m) => `M${m[1]}`, (m) => loadMock(m[1]).then((file) => file.items)],
  [ID_PATTERNS.freeTest, (m) => `P${m[1]}`, (m) => loadFreeTest(m[1]).then((file) => file.items)],
  [ID_PATTERNS.domainTest, (m) => `T${m[1]}`, (m) => loadDomainTest(m[1]).then((file) => file.items)],
  [ID_PATTERNS.comparisonQuestion, () => 'CQ', () => loadComparisons().then((file) => file.items.flatMap((set) => set.questions))],
];

/**
 * Finds questions of any kind by ID, also retired ones.
 * @returns {Promise<{found: Map<string, object>, errors: Error[]}>} a file that fails goes into `errors`
 */
export async function findQuestions(ids) {
  const files = new Map();
  for (const id of ids) {
    for (const [pattern, key, load] of FILE_OF) {
      const match = id.match(pattern);
      if (match && !files.has(key(match))) files.set(key(match), load(match));
    }
  }
  const results = await Promise.allSettled(files.values());
  const wanted = new Set(ids);
  return {
    found: new Map(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((q) => wanted.has(q.id)).map((q) => [q.id, q])),
    errors: results.filter((r) => r.status === 'rejected').map((r) => r.reason),
  };
}

/** The choices for the number of questions. The plan links here with `count`, see quizLength() in plan.js. */
export const QUIZ_COUNTS = ['5', '10', '20', '30', '40'];

// --- Prompts --------------------------------------------------------------------------

const textOf = (question, ids) => question.options.filter((o) => ids.includes(o.id)).map((o) => `- ${o.text}`).join('\n') || '- (no answer)';

export function challengePrompt(question, selected) {
  return `Challenge this answer. I am studying for AWS AIF-C01 (exam guide ${question.guideVersion}).

Question ${question.id}, objective ${mainObjective(question)}:
${question.stem}

Options:
${question.options.map((option) => `- ${option.text}`).join('\n')}

My answer:
${textOf(question, selected)}

The site says the correct answer is:
${textOf(question, question.correct)}
Its reason: ${question.options.filter((o) => question.correct.includes(o.id)).map((o) => o.explanation).join(' ')}

Please solve the question yourself first. Then check the facts in current AWS documentation and tell me:
1. Is the site's answer right? Could another option also be defended?
2. If the site is wrong, what should change?
3. If the site is right, hold your position and explain why my doubt is wrong.`;
}

// --- Question player --------------------------------------------------------------------

/** A repeatable random generator, so options keep their order after a refresh. */
export function seededRandom(text) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.codePointAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The saved state of a question set. It holds IDs, never content. */
export const newSession = (questions, extra = {}) => ({
  ...extra, ids: questions.map((q) => q.id), seed: `${Date.now()}-${Math.random()}`, index: 0, answers: {}, checked: [],
});

const orderOf = (question, seed) => shuffle(question.options, seededRandom(`${seed}:${question.id}`));

const CONFIDENCE = [['sure', 'Sure'], ['unsure', 'Unsure'], ['guess', 'Guess']];

/** The marked question: every option with its reason, the clue and the links. `past`: no verdict line. */
export function questionReview(question, { selected, confidence = null, seed = '', flags = [], past = false }) {
  const right = isCorrect(question, selected);
  return h('div', { class: 'marked' },
    past ? null : right
      ? confidence === 'guess'
        ? notice('correct', 'You guessed, so this counts as weak. It goes to Mistakes for a retest.')
        : notice('correct', 'Read why, so you can say it in your own words.')
      : notice('wrong', selected.length ? 'It goes to Mistakes for a retest.' : 'You gave no answer. In the exam a blank is also wrong.'),
    h('ul', { class: 'marked-options' }, orderOf(question, seed).map((option) => {
      const correct = question.correct.includes(option.id);
      const chosen = selected.includes(option.id);
      return h('li', { class: correct ? 'is-correct' : chosen ? 'is-wrong' : '' },
        correct ? icon('check') : chosen ? icon('cross') : h('span', { class: 'icon' }),
        h('div', {},
          h('p', { class: 'marked-text' }, h('strong', {}, inline(option.text))),
          (correct || chosen) && h('p', { class: 'marked-tag' }, [correct && 'Correct answer', chosen && 'Your answer'].filter(Boolean).join('. ')),
          h('p', {}, inline(option.explanation))));
    })),
    h('p', {}, h('strong', {}, 'The clue: '), inline(question.clue)),
    h('div', { class: 'row' },
      verifyBadge(question, flags),
      location.hash !== `#/learn/${mainObjective(question)}` && h('a', { class: 'link-row', href: `#/learn/${mainObjective(question)}` }, `Open lesson ${mainObjective(question)}`),
      copyButton('Challenge this answer', () => challengePrompt(question, selected))),
    sourceList(question.sourceUrls));
}

/**
 * Runs a set of questions inside `host`.
 * @param {object}   options
 * @param {object[]} options.questions in the order of session.ids
 * @param {object}   options.session   from newSession(), or a saved one
 * @param {'practice'|'exam'} options.mode feedback after each question, or at the end
 * @param {string}   options.source    see `attempts` in store.js
 * @param {object}   [options.retests] { [questionId]: mistakeId }
 * @param {Function} [options.keep]     (progress, session) => void: save the session, so a refresh loses nothing
 * @param {Function} [options.complete] (progress, result) => void: runs in the same save as the last answer
 * @param {Function} options.onFinish   (result) => void: show the result
 *   result = { questions, session, answers: {[id]: {selected, confidence}}, score }
 */
export function playQuestions(host, { questions, session, mode, source, flags = [], retests = {}, keep = () => {}, complete = () => {}, onFinish }) {
  if (!questions.length) return;
  const answerOf = (question) => session.answers[question.id] ?? { selected: [], confidence: null };
  const result = () => {
    const selected = Object.fromEntries(questions.map((q) => [q.id, answerOf(q).selected]));
    return { questions, session, answers: Object.fromEntries(questions.map((q) => [q.id, answerOf(q)])), score: scoreQuestions(questions, selected) };
  };
  const record = (progress, question) => recordAnswer(progress,
    { question, ...answerOf(question), source, retestOf: retests[question.id] ?? null });
  const last = () => session.index === questions.length - 1;

  function finish() {
    const outcome = result();
    save((progress) => {
      if (mode === 'exam') for (const question of questions) record(progress, question);
      complete(progress, outcome);
    });
    onFinish(outcome);
  }

  function go(index, message = '') {
    session.index = index;
    save((progress) => keep(progress, session));
    draw(true, message);
  }

  function draw(moveFocus, message = '') {
    const question = questions[session.index];
    const answer = answerOf(question);
    const checked = session.checked.includes(question.id);
    const multiple = question.type === 'multiple-response';
    const heading = h('h2', { class: 'question-count', tabindex: '-1' }, `Question ${session.index + 1} of ${questions.length}`);
    const bar = h('div', { class: 'meter', 'aria-hidden': 'true' }, questions.map((q, i) =>
      h('span', { class: i < session.index || session.checked.includes(q.id) ? 'done' : i === session.index ? 'now' : '' })));
    const problem = h('p', { class: 'form-problem', role: 'alert' }, message);
    const nextButton = (label) => h('button', { type: 'submit', class: 'button' }, label);
    let form;

    if (checked) {
      form = h('form', { class: 'question', onsubmit(event) { event.preventDefault(); if (last()) finish(); else go(session.index + 1); } },
        h('p', { class: 'stem' }, inline(question.stem)),
        questionReview(question, { ...answer, seed: session.seed, flags }),
        h('div', { class: 'row' }, nextButton(last() ? 'See the result' : 'Next question')));
    } else {
      const read = () => {
        const data = new FormData(form);
        session.answers[question.id] = { selected: data.getAll('answer'), confidence: data.get('confidence') };
      };
      const changed = () => { problem.textContent = ''; read(); save((progress) => keep(progress, session)); };
      const missing = ({ selected, confidence }) => {
        if (mode === 'practice' && selected.length !== question.correct.length) return multiple ? `Choose ${question.correct.length} options.` : 'Choose an option.';
        return selected.length && !confidence ? 'Say how confident you are: Sure, Unsure or Guess.' : '';
      };
      form = h('form', {
        class: 'question',
        onchange: changed,
        onsubmit(event) {
          event.preventDefault();
          read();
          const text = missing(answerOf(question));
          problem.textContent = text;
          if (text) return;
          if (mode === 'practice') {
            session.checked.push(question.id);
            save((progress) => { record(progress, question); keep(progress, session); });
            draw(true);
            return;
          }
          if (!last()) { go(session.index + 1); return; }
          const blank = questions.filter((q) => !answerOf(q).selected.length);
          const wrongCount = questions.filter((q) => { const n = answerOf(q).selected.length; return n > 0 && n !== q.correct.length; });
          const unsaid = questions.findIndex((q) => answerOf(q).selected.length && !answerOf(q).confidence);
          if (unsaid !== -1) { go(unsaid, 'Say how confident you are: Sure, Unsure or Guess.'); return; }
          if ((blank.length || wrongCount.length) && !form.dataset.warned) {
            form.dataset.warned = 'yes';
            const parts = [];
            if (blank.length) parts.push(`${blank.length} ${blank.length === 1 ? 'question has' : 'questions have'} no answer (number ${blank.map((q) => questions.indexOf(q) + 1).join(', ')}). A blank counts as wrong.`);
            if (wrongCount.length) parts.push(`${wrongCount.length} ${wrongCount.length === 1 ? 'question has' : 'questions have'} the wrong number of options chosen (number ${wrongCount.map((q) => questions.indexOf(q) + 1).join(', ')}).`);
            problem.textContent = `${parts.join(' ')} Go back to fix, or press Finish again.`;
            return;
          }
          finish();
        },
      },
      h('fieldset', { class: 'options' },
        h('legend', { class: 'stem' }, inline(question.stem)),
        orderOf(question, session.seed).map((option) => choice({
          type: multiple ? 'checkbox' : 'radio', name: 'answer', value: option.id, checked: answer.selected.includes(option.id),
        }, inline(option.text)))),
      h('fieldset', { class: 'choices choices-row' }, h('legend', {}, 'How confident are you?'),
        CONFIDENCE.map(([value, label]) => choice({ name: 'confidence', value, checked: answer.confidence === value }, label))),
      problem,
      h('div', { class: 'row' },
        mode === 'exam' && session.index > 0 && h('button', {
          type: 'button', class: 'button button-quiet', onclick() { read(); go(session.index - 1); },
        }, 'Back'),
        nextButton(mode === 'practice' ? 'Check answer' : last() ? 'Finish' : 'Next question')));
    }
    clear(host).append(h('section', { class: 'player' }, bar, heading, form));
    if (moveFocus) {
      const target = checked ? host.querySelector('.marked') : heading;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      (checked ? target : host).scrollIntoView({ block: 'start' });
    }
  }
  draw(false);
}

/** The result of a question set: score, score by domain, and every question explained. */
export function resultView(result, { title = 'Result', syllabus, flags = [], actions = [], message = null }) {
  const { score, questions, answers, session } = result;
  const guesses = questions.filter((q) => score.results[q.id] && answers[q.id].confidence === 'guess').length;
  const fresh = newQuestions(store.get().attempts, questions.map((q) => q.id));
  const freshRight = fresh.filter((id) => score.results[id]).length;
  const heading = h('h2', { tabindex: '-1' }, title);
  const view = h('section', { class: 'result' }, heading,
    h('p', { class: 'score' }, h('strong', {}, `${score.correct} of ${score.total}`), ` correct (${score.percent}%)`),
    fresh.length > 0 && fresh.length < questions.length && h('p', {}, `New to you: ${freshRight} of ${fresh.length} correct (${percent(freshRight, fresh.length)}%). You had seen the others before.`),
    guesses > 0 && h('p', {}, `${guesses} of the correct answers ${guesses === 1 ? 'was a guess, so it counts' : 'were guesses, so they count'} as weak.`),
    message,
    Object.keys(score.byDomain).length > 1 && domainScores(score.byDomain, syllabus),
    h('div', { class: 'row' }, actions),
    h('h3', {}, 'Every question explained'),
    questions.map((question, i) => {
      const right = score.results[question.id];
      return h('details', { class: 'explained' },
        h('summary', {}, icon(right ? 'check' : 'cross'), h('span', {}, `${i + 1}. ${right ? 'Correct' : 'Wrong'}: `, inline(question.stem))),
        questionReview(question, { ...answers[question.id], seed: session.seed, flags }));
    }));
  queueMicrotask(() => { if (view.isConnected) { heading.focus({ preventScroll: true }); view.scrollIntoView({ block: 'start' }); } });
  return view;
}

/** One bar for each domain in `byDomain`. */
export const domainScores = (byDomain, syllabus) => h('ul', { class: 'domain-scores' },
  syllabus.domains.filter((domain) => byDomain[Number(domain.id.slice(1))]).map((domain) => {
    const score = byDomain[Number(domain.id.slice(1))];
    return h('li', {}, h('span', {}, `${domain.id} ${domain.title}`),
      h('span', { class: 'score-number' }, `${score.correct} of ${score.total} (${score.percent}%)`),
      h('span', { class: 'bar', 'aria-hidden': 'true' }, h('span', { style: `width:${score.percent}%` })));
  }));

// --- Quiz page ---------------------------------------------------------------------------

export const RECALL_COUNT = 5;
const DUE_LIMIT = 20;
const OLDER_SHARE = 0.3;

/** Questions for the recall step: only topics from an earlier day. */
export async function recallQuestions(progress, today = dayString()) {
  const pool = await loadForObjectives(loadQuestions, olderObjectives(progress, today));
  return pickQuestions(pool, RECALL_COUNT, { progress, today });
}

/** Practice questions that are due for review, oldest first. */
export async function dueQuestions(progress, today = dayString()) {
  const ids = dueItems(progress.reviews, today, goalOf(progress).examDate).filter((id) => ID_PATTERNS.question.test(id));
  const { found, errors } = await findQuestions(ids);
  if (errors.length) throw errors[0];
  return ids.map((id) => found.get(id)).filter((question) => question && !question.retired);
}

/**
 * Chooses the questions of a quiz. `older` are questions from other topics that the
 * learner studied before: they take 30% of the places, when there are enough.
 */
export function buildQuiz({ pool, older = [], count, difficulty = 'any', progress, today = dayString(), random = Math.random }) {
  const fits = (question) => difficulty === 'any' || question.difficulty === difficulty;
  const extra = pickQuestions(older.filter(fits), Math.round(count * OLDER_SHARE), { progress, today, random });
  const main = pickQuestions(pool.filter(fits), count - extra.length, { progress, today, random });
  return interleave(shuffle([...main, ...extra], random));
}

const keepQuiz = (progress, session) => { progress.sessions.quiz = session; };

export async function render(root, { page, params, query, navigate, isCurrent }) {
  const syllabus = await loadSyllabus();
  const { objectives } = indexSyllabus(syllabus);
  const flags = await reviewFlags();
  const host = h('div', {});
  const today = dayString();

  function play(questions, session) {
    const daily = ['recall', 'due'].includes(session.kind);
    playQuestions(host, {
      questions, session, flags, mode: session.mode, source: 'practice', keep: keepQuiz,
      complete(progress) {
        delete progress.sessions.quiz;
        if (session.kind === 'recall') {
          const day = dayString(); // the page can be open since yesterday
          if (progress.daily?.day !== day) progress.daily = { day, done: [] };
          progress.daily.done.push('recall');
        }
      },
      onFinish(result) {
        clear(host).append(resultView(result, {
          syllabus, flags,
          actions: [
            daily && h('a', { class: 'button', href: '#/today' }, 'Continue today\'s session'),
            !daily && h('button', { type: 'button', class: 'button', onclick: () => { setup(); window.scrollTo(0, 0); } }, 'New quiz'),
            h('a', { class: 'button button-quiet', href: '#/mistakes' }, 'Open Mistakes'),
          ],
        }));
      },
    });
  }
  function start(questions, extra) {
    const session = newSession(questions, extra);
    save((progress) => keepQuiz(progress, session));
    play(questions, session);
  }

  /** The unfinished quiz, or null when some of its questions are gone. */
  async function resume() {
    const session = structuredClone(store.get().sessions.quiz ?? null);
    if (!Array.isArray(session?.ids) || !session.ids.length) return null;
    const { found, errors } = await findQuestions(session.ids);
    if (errors.length) throw errors[0];
    return session.ids.every((id) => found.has(id)) ? { session, questions: session.ids.map((id) => found.get(id)) } : null;
  }

  function setup(open = null) {
    const progress = store.get();
    const mixing = mixingStarted(progress, today);
    const count = h('p', { role: 'status' });
    const scope = h('select', { name: 'scope', id: 'quiz-scope' }, scopeOptions(syllabus, [
      ['all', 'Whole exam'], ['lessons', 'Lessons I finished'], ['weak', 'My weak areas']],
    objectivesIn(params[0], objectives, progress) ? params[0] : 'all'));
    const form = h('form', {
      class: 'setup',
      async onsubmit(event) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        const button = form.querySelector('[type=submit]');
        button.disabled = true;
        count.textContent = 'Loading questions…';
        try {
          const ids = objectivesIn(data.scope, objectives, store.get());
          const pool = await loadForObjectives(loadQuestions, ids);
          const others = data.mix && data.scope !== 'all'
            ? await loadForObjectives(loadQuestions, olderObjectives(store.get(), today).filter((id) => !ids.includes(id))) : [];
          if (!isCurrent()) return;
          const questions = pool.length ? buildQuiz({ pool, older: others, count: Number(data.count), difficulty: data.difficulty, progress: store.get(), today }) : [];
          if (!questions.length) {
            count.textContent = data.scope === 'weak' && !ids.length ? 'You have no weak areas yet. Answer some questions first.'
              : data.scope === 'lessons' && !ids.length ? 'You have not finished a lesson yet.'
                : pool.length ? 'No question has this difficulty. Choose another one.' : 'There are no questions for this topic yet. Choose another one.';
            return;
          }
          if (questions.length < Number(data.count)) toast(`Only ${questions.length} ${questions.length === 1 ? 'question fits' : 'questions fit'}, so the quiz is shorter.`);
          start(questions, { kind: 'quiz', mode: data.mode });
        } catch (error) {
          console.error(error);
          count.textContent = error.userMessage ?? 'The quiz could not start. Try again.';
        } finally { button.disabled = false; }
      },
    },
    h('div', { class: 'field' }, h('label', { for: 'quiz-scope' }, 'Topic'), scope),
    choices('Number of questions', 'count', QUIZ_COUNTS.map((n) => [n, n]), QUIZ_COUNTS.includes(query.count) ? query.count : '10', 'choices-row'),
    h('div', { class: 'field' }, h('label', { for: 'quiz-difficulty' }, 'Difficulty'),
      h('select', { name: 'difficulty', id: 'quiz-difficulty' }, [['any', 'Any'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]
        .map(([value, label]) => h('option', { value }, label)))),
    choices('Feedback', 'mode', [['practice', 'Practice: after each question'], ['exam', 'Exam: at the end']], 'practice'),
    mixing && choice({ type: 'checkbox', name: 'mix', value: 'yes', checked: true }, 'Mix in older topics (about 3 in 10 questions)'),
    count,
    h('button', { type: 'submit', class: 'button' }, 'Start quiz'));

    const unfinished = open && h('div', { class: 'state unfinished' },
      h('h2', {}, 'You have an unfinished quiz'),
      h('p', {}, `You are at question ${open.session.index + 1} of ${open.session.ids.length}. A new quiz replaces it.`),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'button', onclick: () => play(open.questions, open.session) }, 'Continue the quiz'),
        h('button', {
          type: 'button', class: 'button button-quiet',
          onclick() { save((p) => { delete p.sessions.quiz; }); unfinished.remove(); form.querySelector('select').focus(); },
        }, 'Discard it')));
    clear(host).append(...[unfinished, form].filter(Boolean));
  }

  root.append(pageHeader(page.title, page.about), host);
  const open = await resume();
  if (['recall', 'due'].includes(query.session)) {
    if (open && open.session.kind === query.session) { play(open.questions, open.session); return; }
    const questions = query.session === 'recall' ? await recallQuestions(store.get(), today) : (await dueQuestions(store.get(), today)).slice(0, DUE_LIMIT);
    if (!isCurrent()) return;
    if (questions.length) start(questions, { kind: query.session, mode: 'practice' });
    else {
      host.append(emptyState({
        title: query.session === 'recall' ? 'No older topics yet' : 'No questions are due',
        message: query.session === 'recall' ? 'Recall starts the day after your first lesson.' : 'Come back when a review is due.',
        action: h('button', { type: 'button', class: 'button', onclick: () => navigate('today') }, 'Back to Today'),
      }));
    }
    return;
  }
  setup(open);
}
