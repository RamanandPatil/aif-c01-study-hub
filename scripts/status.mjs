// npm run status. Shows how much content exists against the minimum amounts.

import { DOMAIN_TEST_FILES, DOMAIN_TEST_QUESTIONS, FREE_TEST_FILES, MINIMUM, MOCK_FILES, activeItems, countTasks, readData, table } from './lib/content.mjs';

const { files, errors } = await readData();
for (const text of errors) console.error(`ERROR    ${text}`);
const syllabus = files['syllabus.json'];
if (!syllabus) {
  console.error('syllabus.json is missing or broken, so there is nothing to count.');
  process.exit(1);
}

const rows = countTasks(files);
const of = (have, want) => `${have}/${want}`;
const line = (name, owner, list) => {
  const sum = (key) => list.reduce((total, row) => total + row[key], 0);
  const objectives = sum('objectives');
  return [name, owner, ...['lessons', 'flashcards', 'questions'].map((kind) => of(sum(kind), objectives * MINIMUM[kind])),
    sum('needsReview'), list.every((row) => row.complete) ? 'yes' : 'no'];
};
console.log('Content by task (have / minimum)\n');
console.log(table([
  ['Task', 'Package', 'Lessons', 'Cards', 'Questions', 'Needs review', 'Complete'],
  ...rows.map((row) => line(row.task, row.package, [row])),
  line('Total', '', rows),
]));

const mockSize = syllabus.domains.reduce((total, domain) => total + domain.mockQuestions, 0);
const diagnosticSize = syllabus.domains.reduce((total, domain) => total + domain.diagnosticQuestions, 0);
const others = [
  ...[...MOCK_FILES, ...FREE_TEST_FILES].map((path) => [path, mockSize]),
  ...DOMAIN_TEST_FILES.map((path) => [path, DOMAIN_TEST_QUESTIONS]),
  ['diagnostic.json', diagnosticSize],
  ['services.json', syllabus.inScopeServices.length],
  ['comparisons.json', syllabus.confusedSets.length],
  ['cheatsheets.json', syllabus.domains.length + 1],
  ['glossary.json', null], ['mnemonics.json', null], ['labs.json', null], ['beyond.json', null],
];
console.log('\nOther content (have / minimum)\n');
console.log(table([
  ['File', 'Items', 'Needs review', 'Complete'],
  ...others.map(([path, want]) => {
    const items = activeItems(files[path]);
    return [path, want === null ? items.length : of(items.length, want),
      items.filter((item) => item.status === 'needs-review').length, files[path]?.complete ? 'yes' : 'no'];
  }),
]));
const done = rows.filter((row) => row.complete).length;
console.log(`\n${done} of ${rows.length} tasks complete.`);
process.exitCode = errors.length ? 1 : 0;
