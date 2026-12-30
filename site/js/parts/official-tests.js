// The part "Official AWS tests" of the Progress page: links, the free test in place of each paid one,
// and a small form for the result. Only results are saved here, never a question of AWS.
import {
  OFFICIAL_TESTS, OFFICIAL_URL, onlyFree, pretestGap, pretestTitle, QUESTION_SET_SIZE, resultText, SCALED, setResult,
} from '../core/official.js';
import { store } from '../core/store.js';
import { clear, h, icon, notice } from '../core/ui.js';
import { updateTarget } from '../pages/plan.js';
import { choice, choices, save } from '../pages/quiz.js';

const PRICE_URL = 'https://aws.amazon.com/training/digital/';
const showDay = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const ABOUT = {
  questionSet: `${QUESTION_SET_SIZE} questions. Free, with a free AWS account for Skill Builder.`,
  pretest: 'A check before you study the last gaps. It needs a paid subscription.',
  practiceExam: 'Like the real exam, with a scaled score. It needs a paid subscription.',
};

/** The number fields of each form: [name, label, min, max, required]. */
const FIELDS = {
  questionSet: ['correct', `Correct answers, of ${QUESTION_SET_SIZE}`, 0, QUESTION_SET_SIZE, true],
  pretest: ['percent', 'Correct answers in percent', 0, 100, true],
  practiceExam: ['score', `Scaled score, ${SCALED.min} to ${SCALED.max.toLocaleString('en-GB')} (you can leave it empty)`, SCALED.min, SCALED.max, false],
};

/**
 * @param objectives of the syllabus, to calculate the target date again
 * @param onSaved    runs after every change
 */
export function officialSection({ objectives, onSaved }) {
  const section = h('section', { class: 'official', 'aria-labelledby': 'official-title' });
  let editing = null; // the test whose form is open

  function change(update, focus) {
    const saved = save((progress) => { update(progress); updateTarget(progress, objectives); });
    editing = null;
    redraw();
    if (focus) section.querySelector(focus)?.focus();
    onSaved();
    return saved;
  }

  function resultForm(test, old) {
    const [name, label, min, max, required] = FIELDS[test.id];
    const field = `${test.id}-${name}`;
    const input = h('input', { type: 'number', id: field, name, min, max, step: '1', inputmode: 'numeric', value: old?.[name] ?? '' });
    const problem = h('p', { class: 'form-problem', role: 'alert' });
    const refuse = (text, element) => { problem.textContent = text; element.focus(); };
    const outcome = test.id === 'practiceExam'
      && choices('Your result', 'practiceExam-passed', [['yes', 'Passed'], ['no', 'Not passed']], old ? (old.passed ? 'yes' : 'no') : null, 'choices-row');
    const form = h('form', {
      class: 'result-form', novalidate: true,
      onsubmit(event) {
        event.preventDefault();
        const passed = outcome && outcome.querySelector(':checked')?.value;
        if (outcome && !passed) { refuse('Choose Passed or Not passed.', outcome.querySelector('input')); return; }
        const empty = input.value === '' && !input.validity.badInput;
        const number = Number(input.value);
        if ((empty && required) || (!empty && (input.validity.badInput || !Number.isInteger(number) || number < min || number > max))) {
          refuse(`Enter a whole number from ${min} to ${max}.`, input);
          return;
        }
        const value = empty ? null : number;
        change((progress) => setResult(progress, test.id, outcome ? { passed: passed === 'yes', score: value } : { [name]: value }), `[data-test="${test.id}"] h3`);
      },
    },
    outcome,
    h('div', { class: 'field' }, h('label', { for: field }, label), input),
    problem,
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'button' }, 'Save result'),
      h('button', { type: 'button', class: 'button button-quiet', onclick() { editing = null; redraw(); section.querySelector(`[data-test="${test.id}"] button`)?.focus(); } }, 'Cancel'),
      old && h('button', { type: 'button', class: 'button button-quiet', onclick: () => change((progress) => setResult(progress, test.id, null), `[data-test="${test.id}"] h3`) }, 'Remove result')));
    return form;
  }

  function testRow(test, progress) {
    const result = progress.officialTests.results[test.id];
    const free = onlyFree(progress, test);
    const own = test.free && progress.mocks.filter((exam) => exam.mockId === test.free).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))[0];
    const open = () => { editing = test.id; redraw(); section.querySelector(`[data-test="${test.id}"] input`).focus(); };
    return h('li', { 'data-test': test.id },
      h('h3', { tabindex: '-1' }, test.title),
      !free && h('p', {}, ABOUT[test.id]),
      free && !result && h('p', {}, 'Not in your plan, because you have no subscription.'),
      result && h('p', { class: 'result' }, icon('check'), h('span', {}, h('strong', {}, resultText(test.id, result)), `, entered on ${showDay(result.at)}`)),
      test.free && h('p', {}, own ? `${pretestTitle(test.free)} of this site: ${own.percent}% at the first attempt. ` : `${free ? 'Instead' : 'Or, without paying'}: `,
        h('a', { class: 'link-inline', href: `#/mock/${test.free}` }, own ? 'Open it again' : `${pretestTitle(test.free)} of this site`)),
      editing === test.id ? resultForm(test, result) : (!free || result) && h('div', { class: 'row' },
        h('button', { type: 'button', class: 'button button-quiet', 'aria-label': `${result ? 'Change' : 'Enter'} the result of the ${test.title}`, onclick: open }, result ? 'Change' : 'Enter result')));
  }

  function redraw() {
    const progress = store.get();
    const gap = pretestGap(progress);
    clear(section).append(
      h('h2', { id: 'official-title' }, 'Official AWS tests'),
      h('p', {}, 'AWS has three practice tests for this exam. They show gaps that this site can miss. ', h('a', { class: 'link-inline', href: OFFICIAL_URL, rel: 'noopener' }, 'Open them on AWS Skill Builder')),
      choice({
        type: 'checkbox', name: 'no-subscription', value: 'yes', checked: Boolean(progress.officialTests.noSubscriptionAt),
        onchange(event) {
          const time = event.target.checked ? new Date().toISOString() : null;
          change((next) => { next.officialTests.noSubscriptionAt = time; }, 'input[name="no-subscription"]');
        },
      }, 'I do not want a paid subscription. Put the free pretests of this site in my plan instead.'),
      ...(gap ? [notice('warning', `Your official pretest (${gap.pretest}%) is much lower than your last mocks here (${gap.mocks}% on average). Trust the lower number: this site may have blind spots. Study what you missed there before you book.`)] : []),
      h('ul', { class: 'plain' }, OFFICIAL_TESTS.map((test) => testRow(test, progress))),
      h('p', { class: 'soft' }, 'Enter your first attempt, because a repeat has the same questions. A passed practice exam also ticks "Passed an outside practice exam". Our free pretests never do. AWS asked $29 a month for the subscription on 30 December 2026. ',
        h('a', { class: 'link-inline', href: PRICE_URL, rel: 'noopener' }, 'See the current price')));
  }
  redraw();
  section.redraw = redraw;
  return section;
}
