// The content rules, as pure functions over parsed files. The format is
// documented in docs/CONTENT_SCHEMA.md: change both together.

import { ID_PATTERNS, domainOf, mainObjective, taskOf } from '../../site/js/core/ids.js';
import { addDays, dayString, isDay } from '../../site/js/core/dates.js';
import { DOMAIN_TEST_FILES, DOMAIN_TEST_QUESTIONS, FREE_TEST_FILES, MOCK_FILES, TASK_KINDS, activeItems, itemsOf, shortfalls } from './content.mjs';

const LETTER = /\b(?:[Oo]ption|[Aa]nswer|[Cc]hoice)s?\s+\(?[A-F]\b(?!')/;
const NUMBER_WORDS = { 2: 'TWO', 3: 'THREE', 4: 'FOUR' };
const SIMILAR = 0.8;
const LONGEST_SHARE = 0.4;
const LONGEST_MIN_QUESTIONS = 10;

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const normal = (text) => words(text).join(' ');

/** Share of three-word groups that two texts have in common, 0 to 1. */
function shingles(text) {
  const list = words(text);
  return new Set(list.slice(0, -2).map((_, i) => list.slice(i, i + 3).join(' ')));
}
function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const part of a) if (b.has(part)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/**
 * @param files { 'syllabus.json': {...}, 'lessons/1.1.json': {...}, ... }
 * @returns {{errors: string[], warnings: string[]}}
 */
export function validateData(files, { today = dayString() } = {}) {
  const errors = [];
  const warnings = [];
  const error = (where, message) => errors.push(`${where}: ${message}`);
  const warn = (where, message) => warnings.push(`${where}: ${message}`);

  const syllabus = files['syllabus.json'];
  if (!syllabus) {
    // A broken file is already reported by the reader.
    return { errors: ['syllabus.json: missing or broken, so nothing else can be checked'], warnings };
  }
  checkSyllabus();
  if (errors.length) return { errors, warnings };

  const tasks = syllabus.domains.flatMap((domain) => domain.tasks);
  const objectiveIds = new Set(tasks.flatMap((task) => task.objectives.map((o) => o.id)));
  const seenIds = new Map();
  const questions = []; // { where, file, item, mock }, for duplicate and length checks

  // --- helpers ---------------------------------------------------------------

  function needText(where, object, ...keys) {
    for (const key of keys) if (!isText(object?.[key])) error(where, `"${key}" is missing or empty`);
  }
  function needTexts(where, object, key, { min = 1, max = Infinity } = {}) {
    const list = object?.[key];
    if (!Array.isArray(list) || !list.every(isText)) error(where, `"${key}" must be a list of texts`);
    else if (list.length < min || list.length > max) error(where, `"${key}" has ${list.length} entries, expected ${max === Infinity ? `${min} or more` : `${min} to ${max}`}`);
  }
  /** A list of objects, each with these text fields. */
  function needObjects(where, object, key, fields, { min = 1 } = {}) {
    const list = object?.[key];
    if (!Array.isArray(list) || !list.every(isObject)) return error(where, `"${key}" must be a list of objects`);
    if (list.length < min) error(where, `"${key}" needs ${min} or more entries`);
    list.forEach((entry, i) => needText(`${where} ${key}[${i}]`, entry, ...fields));
  }
  function oneOf(where, object, key, allowed) {
    if (!allowed.includes(object?.[key])) error(where, `"${key}" must be one of: ${allowed.join(', ')}`);
  }
  function uniqueId(where, id, pattern) {
    if (!isText(id) || !pattern.test(id)) return error(where, `ID "${id}" does not match the pattern ${pattern.source}`);
    if (seenIds.has(id)) error(where, `ID "${id}" is already used in ${seenIds.get(id)}`);
    else seenIds.set(id, where);
  }
  function checkObjectives(where, list, { min = 1 } = {}) {
    if (!Array.isArray(list) || list.length < min) return error(where, `"objectiveIds" needs ${min} or more entries`);
    for (const id of list) if (!objectiveIds.has(id)) error(where, `objective "${id}" does not exist in the syllabus`);
    if (new Set(list).size !== list.length) error(where, '"objectiveIds" has the same objective twice');
  }

  /** Fields that every content item has. */
  function checkCommon(where, item, { minObjectives = 1 } = {}) {
    checkObjectives(where, item.objectiveIds, { min: minObjectives });
    oneOf(where, item, 'status', ['verified', 'needs-review']);
    if (!Array.isArray(item.sourceUrls) || !item.sourceUrls.every((url) => typeof url === 'string' && URL.canParse(url) && url.startsWith('https://'))) {
      error(where, '"sourceUrls" must be a list of https links');
    } else if (item.status === 'verified' && item.sourceUrls.length === 0) {
      error(where, 'a verified item needs at least one source link');
    }
    if (!isDay(item.lastVerified)) error(where, '"lastVerified" must be a date like 2026-12-25');
    // One day of room: India is ahead of the UTC clock on GitHub.
    else if (item.lastVerified > addDays(today, 1)) error(where, `"lastVerified" is in the future (${item.lastVerified})`);
    needText(where, item, 'guideVersion');
    if (item.retired !== undefined && typeof item.retired !== 'boolean') error(where, '"retired" must be true or false');
  }

  /** The number inside an ID such as Q-1.1.1-01 must match the main objective. */
  function checkIdObjective(where, item, pattern) {
    const inId = item.id?.match?.(pattern)?.[1];
    if (inId && item.objectiveIds?.[0] !== inId) error(where, `the first objective must be ${inId}, as in the ID`);
  }

  function checkQuestion(where, item, file, { mock = false } = {}) {
    checkCommon(where, item);
    needText(where, item, 'stem', 'clue');
    oneOf(where, item, 'type', ['multiple-choice', 'multiple-response']);
    oneOf(where, item, 'style', ['recall', 'scenario', 'comparison']);
    oneOf(where, item, 'difficulty', ['easy', 'medium', 'hard']);
    if (!Array.isArray(item.options) || !item.options.every(isObject)) return error(where, '"options" must be a list of objects');
    if (!Array.isArray(item.correct)) return error(where, '"correct" must be a list of option IDs');

    const ids = item.options.map((option) => option.id);
    item.options.forEach((option, i) => {
      needText(`${where} options[${i}]`, option, 'id', 'text', 'explanation');
      if (isText(option.explanation) && LETTER.test(option.explanation)) {
        error(`${where} options[${i}]`, 'the explanation names an option by its letter, but options are shuffled on screen');
      }
    });
    if (isText(item.clue) && LETTER.test(item.clue)) error(where, 'the clue names an option by its letter');
    if (new Set(ids).size !== ids.length) error(where, 'two options have the same ID');
    const texts = item.options.map((option) => normal(String(option.text)));
    if (new Set(texts).size !== texts.length) error(where, 'two options have the same text');
    if (new Set(item.correct).size !== item.correct.length) error(where, '"correct" has the same option twice');
    for (const id of item.correct) if (!ids.includes(id)) error(where, `the correct option "${id}" does not exist`);

    if (item.type === 'multiple-choice') {
      if (item.options.length !== 4) error(where, `multiple choice needs 4 options, found ${item.options.length}`);
      if (item.correct.length !== 1) error(where, `multiple choice needs 1 correct option, found ${item.correct.length}`);
    } else if (item.type === 'multiple-response') {
      if (item.options.length < 5) error(where, `multiple response needs 5 or more options, found ${item.options.length}`);
      if (item.correct.length < 2) error(where, `multiple response needs 2 or more correct options, found ${item.correct.length}`);
      if (item.correct.length >= item.options.length) error(where, 'at least one option must be wrong');
      const word = NUMBER_WORDS[item.correct.length];
      if (word && isText(item.stem) && !item.stem.includes(`(Choose ${word}.)`)) error(where, `the stem must say "(Choose ${word}.)"`);
    }
    if (!item.retired && isText(item.stem)) questions.push({ where, file, item, mock });
  }

  /** The wrapper of each file. Returns its items. */
  function openFile(path, { list = 'items', hasComplete = true } = {}) {
    const file = files[path];
    if (file === undefined) { error(path, 'the file is missing'); return []; }
    if (file?.schemaVersion !== 1) error(path, '"schemaVersion" must be 1');
    if (hasComplete && typeof file?.complete !== 'boolean') error(path, '"complete" must be true or false');
    if (!Array.isArray(file?.[list]) || !file[list].every(isObject)) { error(path, `"${list}" must be a list of objects`); return []; }
    return file[list];
  }
  const at = (path, item, i) => `${path} ${isText(item.id) ? item.id : `[${i}]`}`;

  // --- syllabus --------------------------------------------------------------

  function checkSyllabus() {
    const where = 'syllabus.json';
    if (!Array.isArray(syllabus.domains) || !syllabus.domains.length) return error(where, '"domains" must be a list');
    for (const key of ['guideVersion', 'guidePublished', 'examCode']) if (!isText(syllabus[key])) error(where, `"${key}" is missing`);
    const ids = new Set();
    for (const [i, domain] of syllabus.domains.entries()) {
      if (domain.id !== `D${i + 1}`) error(where, `domain ${i + 1} must have the ID D${i + 1}`);
      for (const key of ['weight', 'mockQuestions', 'diagnosticQuestions']) if (!Number.isInteger(domain[key])) error(where, `${domain.id} needs a whole number in "${key}"`);
      if (!Array.isArray(domain.tasks)) { error(where, `${domain.id} has no "tasks" list`); continue; }
      for (const task of domain.tasks) {
        if (!Array.isArray(task.objectives) || !isText(task.title)) { error(where, `task ${task.id} needs a title and objectives`); continue; }
        if (Number(String(task.id).split('.')[0]) !== i + 1) error(where, `task ${task.id} is in the wrong domain`);
        for (const objective of task.objectives) {
          if (!ID_PATTERNS.objective.test(objective.id) || taskOf(objective.id) !== task.id) error(where, `objective "${objective.id}" does not fit task ${task.id}`);
          if (ids.has(objective.id)) error(where, `objective ${objective.id} appears twice`);
          ids.add(objective.id);
          if (!isText(objective.title) || !Array.isArray(objective.terms) || !objective.terms.length) error(where, `objective ${objective.id} needs a title and terms`);
        }
      }
    }
    const weight = syllabus.domains.reduce((sum, domain) => sum + domain.weight, 0);
    if (weight !== 100) error(where, `the domain weights add up to ${weight}, not 100`);
    for (const key of ['inScopeServices', 'confusedSets']) if (!Array.isArray(syllabus[key]) || !syllabus[key].length) error(where, `"${key}" must be a list`);
  }

  // --- lessons, flashcards, practice questions ---------------------------------

  function checkLesson(where, item, path) {
    uniqueId(where, item.id, ID_PATTERNS.lesson);
    checkCommon(where, item);
    checkIdObjective(where, item, ID_PATTERNS.lesson);
    needText(where, item, 'title', 'oneSentence', 'whyItMatters', 'memoryHook', 'altExplanation');
    if (!Number.isInteger(item.minutes) || item.minutes < 1) error(where, '"minutes" must be a whole number');
    if (item.analogy !== null && !isText(item.analogy)) error(where, '"analogy" must be a text, or null when none helps');
    needObjects(where, item.howItWorks, 'steps', ['title', 'text']);
    const diagram = item.howItWorks?.diagram;
    if (diagram !== undefined && diagram !== null) {
      needText(`${where} diagram`, diagram, 'alt');
      needTexts(`${where} diagram`, diagram, 'lines');
      for (const line of diagram.lines ?? []) if (line.length > 38) error(`${where} diagram`, `line is longer than 38 characters, so it does not fit on a phone: "${line}"`);
    }
    needObjects(where, item, 'terms', ['term', 'meaning'], { min: 0 });
    needObjects(where, item, 'onAws', ['service', 'what', 'chooseWhen'], { min: 0 });
    for (const [i, entry] of (item.onAws ?? []).entries()) oneOf(`${where} onAws[${i}]`, entry, 'listStatus', ['in-scope', 'legacy-or-unlisted']);
    needObjects(where, item, 'tradeoffs', ['text']);
    for (const [i, entry] of (item.tradeoffs ?? []).entries()) oneOf(`${where} tradeoffs[${i}]`, entry, 'aspect', ['cost', 'speed', 'accuracy', 'risk']);
    needObjects(where, item.examLens, 'clues', ['clue', 'pointsTo']);
    needObjects(where, item.examLens, 'traps', ['trap', 'truth']);
    needTexts(where, item, 'rememberThis', { min: 1, max: 5 });
    if (!Array.isArray(item.check) || item.check.length !== 3) return error(where, '"check" needs exactly 3 questions');
    item.check.forEach((question, i) => {
      const place = at(where, question, i);
      uniqueId(place, question.id, ID_PATTERNS.check);
      checkIdObjective(place, question, ID_PATTERNS.check);
      checkQuestion(place, question, path);
    });
  }

  const fronts = new Map();
  function checkCard(where, item) {
    uniqueId(where, item.id, ID_PATTERNS.flashcard);
    checkCommon(where, item);
    checkIdObjective(where, item, ID_PATTERNS.flashcard);
    needText(where, item, 'front', 'back');
    oneOf(where, item, 'kind', ['definition', 'which-service', 'difference', 'scenario']);
    const count = isText(item.back) ? item.back.trim().split(/\s+/).length : 0;
    if (count > 25) error(where, `the back has ${count} words, the limit is 25`);
    if (isText(item.front) && !item.retired) {
      const key = normal(item.front);
      if (fronts.has(key)) error(where, `the front is the same as ${fronts.get(key)}`);
      else fronts.set(key, where);
    }
  }

  const checkByKind = {
    lessons: checkLesson,
    flashcards: checkCard,
    questions(where, item, path) {
      uniqueId(where, item.id, ID_PATTERNS.question);
      checkIdObjective(where, item, ID_PATTERNS.question);
      checkQuestion(where, item, path);
    },
  };

  for (const task of tasks) {
    const paths = TASK_KINDS.map((kind) => `${kind}/${task.id}.json`);
    TASK_KINDS.forEach((kind, k) => {
      const path = paths[k];
      openFile(path).forEach((item, i) => {
        const where = at(path, item, i);
        checkByKind[kind](where, item, path);
        if (isText(item.objectiveIds?.[0]) && taskOf(item.objectiveIds[0]) !== task.id) error(where, `belongs in the file for task ${taskOf(item.objectiveIds[0])}`);
      });
      if (files[path] && files[path].taskId !== task.id) error(path, `"taskId" must be "${task.id}"`);
    });
    const complete = paths.map((path) => files[path]?.complete === true);
    if (complete[0]) {
      for (const text of shortfalls(files, task)) error(paths[0], `the task is marked complete, but ${text}`);
      if (!complete.every(Boolean)) error(paths[0], 'set "complete" to true in the flashcards and questions files too');
    } else if (complete.some(Boolean)) error(paths[0], '"complete" must have the same value in all three files of a task');
  }
  for (const path of Object.keys(files)) {
    const [folder, name] = path.split('/');
    if (TASK_KINDS.includes(folder) && !tasks.some((task) => `${task.id}.json` === name)) error(path, 'there is no such task in the syllabus');
    if (folder === 'mocks' && !MOCK_FILES.includes(path)) warn(path, 'the site only lists mocks 1 to 6. Add the number to MOCK_NUMBERS in data.js and MOCK_FILES in content.mjs');
  }

  // --- exams -------------------------------------------------------------------

  function checkSplit(path, key) {
    const file = files[path];
    if (!file) return;
    const items = activeItems(file).filter((item) => ID_PATTERNS.objective.test(item.objectiveIds?.[0]));
    const have = syllabus.domains.map((_, i) => items.filter((item) => domainOf(mainObjective(item)) === i + 1).length);
    const want = syllabus.domains.map((domain) => domain[key]);
    const wrong = file.complete ? have.some((n, i) => n !== want[i]) : have.some((n, i) => n > want[i]);
    if (wrong) error(path, `questions by domain are ${have.join(' / ')}, expected ${want.join(' / ')}`);
  }

  /** A mock (`mocks/mock-1.json`, M1-Q01) or a free pretest (`pretests/pretest-1.json`, P1-Q01). */
  function checkExams(kind, letter, pattern) {
    for (const path of Object.keys(files).filter((name) => name.startsWith(`${kind}s/`))) {
      const number = path.match(/-(\d+)\.json$/)?.[1];
      if (files[path]?.id !== `${kind}-${number}`) error(path, `"id" must be "${kind}-${number}"`);
      if (files[path]?.minutes !== 90) error(path, '"minutes" must be 90');
      openFile(path).forEach((item, i) => {
        const where = at(path, item, i);
        uniqueId(where, item.id, pattern);
        if (item.id?.match?.(pattern)?.[1] !== number) error(where, `the ID must start with ${letter}${number}-`);
        checkQuestion(where, item, path, { mock: true });
      });
      checkSplit(path, 'mockQuestions');
    }
  }
  checkExams('mock', 'M', ID_PATTERNS.mock);
  checkExams('pretest', 'P', ID_PATTERNS.freeTest);
  for (const path of [...MOCK_FILES, ...FREE_TEST_FILES]) if (!files[path]) error(path, 'the file is missing');

  for (const path of DOMAIN_TEST_FILES) {
    const number = path.match(/domain-(\d)\.json$/)[1];
    openFile(path).forEach((item, i) => {
      const where = at(path, item, i);
      uniqueId(where, item.id, ID_PATTERNS.domainTest);
      if (item.id?.match?.(ID_PATTERNS.domainTest)?.[1] !== number) error(where, `the ID must start with T${number}-`);
      if (ID_PATTERNS.objective.test(item.objectiveIds?.[0]) && domainOf(mainObjective(item)) !== Number(number)) error(where, `the main objective must belong to domain ${number}`);
      checkQuestion(where, item, path, { mock: true });
    });
    if (files[path] && files[path].id !== `domain-${number}`) error(path, `"id" must be "domain-${number}"`);
    const have = activeItems(files[path]).length;
    if (files[path]?.complete && have !== DOMAIN_TEST_QUESTIONS) error(path, `a complete domain test needs ${DOMAIN_TEST_QUESTIONS} questions, found ${have}`);
  }
  for (const path of Object.keys(files)) if (path.startsWith('domain-tests/') && !DOMAIN_TEST_FILES.includes(path)) error(path, 'there is no such domain in the syllabus');

  openFile('diagnostic.json').forEach((item, i) => {
    const where = at('diagnostic.json', item, i);
    uniqueId(where, item.id, ID_PATTERNS.diagnostic);
    checkQuestion(where, item, 'diagnostic.json', { mock: true });
  });
  checkSplit('diagnostic.json', 'diagnosticQuestions');

  // --- reference ---------------------------------------------------------------

  /** Every ID in `required` must exist once the file is complete. Before that it is a warning. */
  function checkCoverage(path, required, noun) {
    const have = new Set(activeItems(files[path]).map((item) => item.id));
    const missing = required.filter((entry) => !have.has(entry.id));
    if (!missing.length) return;
    if (files[path]?.complete) for (const entry of missing) error(path, `${noun} ${entry.id} (${entry.name ?? entry.title}) is missing`);
    else warn(path, `${missing.length} of ${required.length} ${noun} entries are still missing`);
  }

  function each(path, pattern, check, options) {
    openFile(path).forEach((item, i) => {
      const where = at(path, item, i);
      uniqueId(where, item.id, pattern);
      checkCommon(where, item, options);
      check(where, item);
    });
  }

  each('services.json', ID_PATTERNS.service, (where, item) => {
    needText(where, item, 'name', 'category', 'purpose');
    oneOf(where, item, 'listStatus', ['in-scope', 'legacy-or-unlisted']);
    needTexts(where, item, 'whenToUse');
    needTexts(where, item, 'whenNotToUse');
    needTexts(where, item, 'clues');
    needTexts(where, item, 'similar', { min: 0 });
    for (const id of Array.isArray(item.similar) ? item.similar : []) {
      if (id === item.id) error(where, `similar service "${id}" refers to itself`);
      else if (!activeItems(files['services.json']).some((s) => s.id === id) && !syllabus.inScopeServices.some((s) => s.id === id)) error(where, `similar service "${id}" does not exist`);
    }
    const official = syllabus.inScopeServices.some((service) => service.id === item.id);
    if (official !== (item.listStatus === 'in-scope')) error(where, `"listStatus" must be ${official ? 'in-scope' : 'legacy-or-unlisted'}, to match the syllabus`);
  });
  checkCoverage('services.json', syllabus.inScopeServices, 'service');

  each('comparisons.json', ID_PATTERNS.comparison, (where, item) => {
    needText(where, item, 'title', 'decidingClue');
    needTexts(where, item, 'columns', { min: 2 });
    if (!Array.isArray(item.rows) || !item.rows.length) error(where, '"rows" must be a list');
    else item.rows.forEach((row, i) => {
      needText(`${where} rows[${i}]`, row, 'aspect');
      needTexts(`${where} rows[${i}]`, row, 'values');
      if (row?.values?.length !== item.columns?.length) error(`${where} rows[${i}]`, 'needs one value for each column');
    });
    if (!Array.isArray(item.questions) || item.questions.length !== 3) return error(where, '"questions" needs exactly 3 questions');
    item.questions.forEach((question, i) => {
      const place = at(where, question, i);
      uniqueId(place, question.id, ID_PATTERNS.comparisonQuestion);
      if (`CMP-${question.id?.match?.(ID_PATTERNS.comparisonQuestion)?.[1]}` !== item.id) error(place, `the ID must start with CQ-${item.id?.slice?.(4)}-`);
      checkQuestion(place, question, 'comparisons.json');
    });
  });
  checkCoverage('comparisons.json', syllabus.confusedSets, 'comparison');

  each('glossary.json', ID_PATTERNS.glossary, (where, item) => needText(where, item, 'term', 'meaning'));

  each('cheatsheets.json', ID_PATTERNS.cheatsheet, (where, item) => {
    needText(where, item, 'title');
    if (!Array.isArray(item.sections) || !item.sections.length) return error(where, '"sections" must be a list');
    item.sections.forEach((section, i) => {
      needText(`${where} sections[${i}]`, section, 'heading');
      needTexts(`${where} sections[${i}]`, section, 'points');
    });
  });
  checkCoverage('cheatsheets.json', [...syllabus.domains.map((d) => ({ id: `CS-${d.id}`, title: d.title })), { id: 'CS-ALL', title: 'whole exam' }], 'cheat sheet');

  each('mnemonics.json', ID_PATTERNS.mnemonic, (where, item) => needText(where, item, 'title', 'hook', 'explains'));
  openFile('mnemonics.json', { list: 'clueWords' }).forEach((item, i) => {
    const where = at('mnemonics.json', item, i);
    uniqueId(where, item.id, ID_PATTERNS.clueWord);
    checkCommon(where, item);
    needText(where, item, 'clue', 'answer', 'why');
  });

  each('labs.json', ID_PATTERNS.lab, (where, item) => {
    needText(where, item, 'title', 'goal', 'costWarning');
    if (!Number.isInteger(item.minutes)) error(where, '"minutes" must be a whole number');
    needTexts(where, item, 'services');
    needTexts(where, item, 'steps');
    needTexts(where, item, 'cleanUp');
  });

  each('beyond.json', ID_PATTERNS.beyond, (where, item) => {
    needText(where, item, 'title', 'summary', 'body');
    if (item.label !== '[BEYOND EXAM]') error(where, '"label" must be "[BEYOND EXAM]"');
  }, { minObjectives: 0 });

  // --- monitor -------------------------------------------------------------------

  openFile('changelog.json', { list: 'entries', hasComplete: false }).forEach((entry, i, list) => {
    const where = at('changelog.json', entry, i);
    uniqueId(where, entry.id, ID_PATTERNS.change);
    needText(where, entry, 'title', 'summary');
    oneOf(where, entry, 'kind', ['exam', 'content']);
    oneOf(where, entry, 'level', ['high', 'medium', 'low']);
    if (!isDay(entry.date)) error(where, '"date" must be a date like 2026-12-25');
    if (entry.effectiveDate !== null && !isDay(entry.effectiveDate)) error(where, '"effectiveDate" must be a date, or null when unknown');
    checkObjectives(where, entry.objectiveIds, { min: 0 });
    if (i > 0 && list[i - 1].date < entry.date) error(where, 'entries must be newest first');
  });
  const changeIds = new Set((files['changelog.json']?.entries ?? []).map((entry) => entry?.id));
  openFile('review-flags.json', { list: 'flags', hasComplete: false }).forEach((flag, i) => {
    const where = `review-flags.json flags[${i}]`;
    checkObjectives(where, [flag.objectiveId]);
    needText(where, flag, 'reason');
    if (!changeIds.has(flag.changeId)) error(where, `change "${flag.changeId}" is not in changelog.json`);
    if (!isDay(flag.flaggedAt)) error(where, '"flaggedAt" must be a date like 2026-12-25');
  });
  openFile('monitor-status.json', { list: 'sources', hasComplete: false });
  needText('monitor-status.json', files['monitor-status.json'], 'guideVersion', 'guidePublished');
  for (const key of ['lastRun', 'lastSuccess']) {
    const value = files['monitor-status.json']?.[key];
    if (value !== null && (!isText(value) || Number.isNaN(Date.parse(value)))) error('monitor-status.json', `"${key}" must be a timestamp, or null before the first run`);
  }

  // --- across all questions --------------------------------------------------------

  const stems = questions.map((entry) => ({ ...entry, key: normal(entry.item.stem), parts: shingles(entry.item.stem) }));
  const byStem = new Map();
  for (const entry of stems) {
    if (byStem.has(entry.key)) error(entry.where, `the question text is the same as ${byStem.get(entry.key)}`);
    else byStem.set(entry.key, entry.where);
  }
  for (let i = 0; i < stems.length; i += 1) {
    for (let j = i + 1; j < stems.length; j += 1) {
      const [a, b] = [stems[i], stems[j]];
      if (a.key === b.key || similarity(a.parts, b.parts) < SIMILAR) continue;
      // Exam questions must be new. Elsewhere, a similar question is only a hint.
      if (a.mock || b.mock) error(b.where, `the question text is almost the same as ${a.where}`);
      else warn(b.where, `the question text is almost the same as ${a.where}`);
    }
  }

  const byFile = Map.groupBy(questions.filter(({ item }) => item.type === 'multiple-choice' && item.options.length === 4), (entry) => entry.file);
  for (const [path, list] of byFile) {
    if (list.length < LONGEST_MIN_QUESTIONS) continue;
    const longest = list.filter(({ item }) => {
      const right = item.options.find((option) => option.id === item.correct[0]);
      return right && item.options.every((option) => option === right || String(option.text).length < String(right.text).length);
    }).length;
    if (longest / list.length > LONGEST_SHARE) warn(path, `the correct option is the longest one in ${longest} of ${list.length} questions. Aim for about 1 in 4`);
  }

  // The CLF-C02 hub has the same code, so its content could be copied here by mistake.
  const OTHER_EXAM = /\b(?:CLF-?C02|Cloud Practitioner)\b/i;
  for (const [path, data] of Object.entries(files)) {
    if (OTHER_EXAM.test(JSON.stringify(data))) error(path, 'mentions CLF-C02 or Cloud Practitioner, which is another exam');
  }

  return { errors, warnings };
}
