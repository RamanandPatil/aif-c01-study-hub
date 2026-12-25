// npm run validate. Exit code 1 when a rule is broken, so nothing bad is published.
// Optional: node scripts/validate-content.mjs <data folder>

import { resolve } from 'node:path';
import { DATA_DIR, MOCK_FILES, activeItems, countTasks, readData, table } from './lib/content.mjs';
import { validateData } from './lib/validate.mjs';

const { files, errors: readErrors } = await readData(process.argv[2] ? resolve(process.argv[2]) : DATA_DIR);
const result = validateData(files);
const errors = [...readErrors, ...result.errors];

const rows = countTasks(files);
const sum = (list, key) => list.reduce((total, row) => total + row[key], 0);
const domains = [...new Set(rows.map((row) => row.domain))];
if (rows.length) {
  const mockCount = (domain) => MOCK_FILES.reduce((total, path) =>
    total + activeItems(files[path]).filter((item) => `D${item.objectiveIds?.[0]?.[0]}` === domain).length, 0);
  const line = (name, list, mocks) => [name, sum(list, 'objectives'), sum(list, 'lessons'), sum(list, 'flashcards'), sum(list, 'questions'), mocks, sum(list, 'needsReview')];
  console.log(table([
    ['Domain', 'Objectives', 'Lessons', 'Cards', 'Questions', 'Mock', 'Needs review'],
    ...domains.map((domain) => line(domain, rows.filter((row) => row.domain === domain), mockCount(domain))),
    line('Total', rows, domains.reduce((total, domain) => total + mockCount(domain), 0)),
  ]));
  console.log();
}
for (const text of result.warnings) console.log(`WARNING  ${text}`);
for (const text of errors) console.error(`ERROR    ${text}`);
console.log(`\nValidation ${errors.length ? 'FAILED' : 'passed'}: ${errors.length} errors, ${result.warnings.length} warnings, ${Object.keys(files).length} files.`);
process.exitCode = errors.length ? 1 : 0;
