// The three official AWS tests on AWS Skill Builder, and the free versions that this site has
// of the two paid ones. Pure functions. The results are typed in by the learner:
//   progress.officialTests = { questionSet?: { day, correct }, pretest?: { day, percent }, practiceExam?: { day, passed, score? } }
//   progress.noSubscription: true puts the free versions in the plan, and not the paid tests
import { firstAttempts } from './readiness.js';
import { percent } from './scoring.js';

export const QUESTION_SET_SIZE = 20;
/** AWS: 700 of 100 to 1,000 is a pass. */
export const PASS_SCORE = 700;
/** From this many points below the mocks, the AWS result is a warning. */
export const CLEAR_GAP = 10;

/** `free`: the mockId of our own version. `about` says when to take it. */
export const OFFICIAL_TESTS = [
  {
    id: 'questionSet', title: 'Practice question set', about: 'Free, with an AWS account. 20 questions. Take it after your last lesson.',
    url: 'https://skillbuilder.aws/learn/4URFGY63KV/official-practice-question-set-aws-certified-ai-practitioner--aifc01--english/FVG43Y1PAX',
  },
  {
    id: 'pretest', title: 'Pretest', about: 'Needs a paid AWS Skill Builder subscription. 65 questions in 90 minutes. Take it before your last mock.', free: 'pretest-1',
    url: 'https://skillbuilder.aws/learn/W84113F8EE/official-pretest-aws-certified-ai-practitioner--aifc01--english/XWVNE9Z36F',
  },
  {
    id: 'practiceExam', title: 'Practice exam', about: 'Needs the same subscription. 65 questions in 90 minutes. Take it after your last mock. A pass ticks the readiness check.', free: 'pretest-2',
    url: 'https://skillbuilder.aws/learn/PWGBM4E8ZM/official-practice-exam-aws-certified-ai-practitioner-aifc01--english/B1MF12M4GE',
  },
];

/** Shown wherever a free version is offered, taken or marked. The wording is agreed: do not shorten it. */
export const DISCLAIMER = 'This is not an official AWS test. It was built by the site owner with the help of AI, and it reflects our own opinion of what the exam covers. The real test can be different, and a good score here does not guarantee a pass.';

/** Saves a result, or removes it with null. Call inside store.update(). Only a passed practice exam moves the readiness check. */
export function setOfficialResult(progress, id, result) {
  const before = progress.officialTests[id];
  if (result) progress.officialTests[id] = result; else delete progress.officialTests[id];
  if (id !== 'practiceExam') return;
  if (result?.passed) progress.outsideExamPassedAt = new Date(`${result.day}T12:00:00`).toISOString();
  else if (before?.passed) progress.outsideExamPassedAt = null;
}

/** What the page and the text for Claude say about one result: { score, text }. */
export function officialResult(id, result) {
  if (id === 'questionSet') return { score: `${result.correct} of ${QUESTION_SET_SIZE}`, text: `${percent(result.correct, QUESTION_SET_SIZE)}%. 20 questions are a small sample, so read it as a hint.` };
  if (id === 'pretest') return { score: `${result.percent}%`, text: '' };
  return { score: result.passed ? 'Passed' : 'Not passed', text: result.score ? `Scaled score ${result.score} of 1,000.` : '' };
}

/**
 * The pretest next to the last mocks. Both are raw percentages, so they can be compared.
 * @returns {{mocks: number, average: number, gap: number, warning: boolean} | null} null without a pretest or a mock
 */
export function comparePretest(progress) {
  const own = firstAttempts(progress.mocks).slice(-3);
  const { pretest } = progress.officialTests;
  if (!pretest || !own.length) return null;
  const average = Math.round(own.reduce((sum, mock) => sum + mock.percent, 0) / own.length);
  const gap = Math.round(average - pretest.percent);
  return { mocks: own.length, average, gap, warning: gap >= CLEAR_GAP };
}
