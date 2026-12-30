import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readData } from '../../scripts/lib/content.mjs';
import { validateData } from '../../scripts/lib/validate.mjs';
import { question, realFiles, realReadErrors } from '../helpers.mjs';

const today = '2027-01-01';
const errorsOf = (files) => validateData(files, { today }).errors;

/** Changes the real files, then expects one error that matches. */
function breaks(name, change, pattern) {
  test(name, () => {
    const files = realFiles();
    change(files);
    const errors = errorsOf(files);
    assert.ok(errors.some((text) => pattern.test(text)), `expected ${pattern}, got:\n${errors.join('\n') || '(no errors)'}`);
  });
}
const lesson = (files) => files['lessons/1.1.json'].items[0];
const first = (files) => files['questions/1.1.json'].items[0];
const multi = (files) => files['questions/1.1.json'].items.find((item) => item.type === 'multiple-response');

test('the real content is valid', () => {
  assert.deepEqual(realReadErrors, []);
  assert.deepEqual(validateData(realFiles()).errors, []);
});

test('no test question has the words of another question in a different order', () => {
  const files = realFiles();
  const items = Object.entries(files).flatMap(([path, file]) => {
    if (path.startsWith('lessons/')) return file.items.flatMap((entry) => entry.check);
    if (path === 'comparisons.json') return file.items.flatMap((entry) => entry.questions);
    return /^(questions|mocks|pretests|domain-tests)\/|^diagnostic/.test(path) ? file.items : [];
  }).filter((item) => !item.retired);
  assert.ok(items.length > 1000);
  const words = (text) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g))].sort().join(' ');
  const seen = new Map();
  for (const { id, stem } of items) seen.set(words(stem), [...(seen.get(words(stem)) ?? []), id]);
  assert.deepEqual([...seen.values()].filter((ids) => ids.length > 1 && ids.some((id) => /^[MPT]\d/.test(id))), []);
});

test('the syllabus has 5 domains, 14 tasks and 69 objectives', () => {
  const { domains, inScopeServices, confusedSets } = realFiles()['syllabus.json'];
  assert.deepEqual(domains.map((d) => d.tasks.map((t) => t.objectives.length)), [[5, 6, 6], [6, 4, 4], [6, 5, 3, 5], [7, 4], [5, 3]]);
  assert.deepEqual(domains.map((d) => d.mockQuestions), [13, 16, 18, 9, 9]);
  assert.deepEqual(domains.map((d) => d.diagnosticQuestions), [4, 5, 5, 3, 3]);
  assert.deepEqual([inScopeServices.length, confusedSets.length], [51, 17]);
});

test('a broken JSON file is reported by name', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aif-'));
  await writeFile(join(dir, 'services.json'), '{ "items": [');
  const { errors } = await readData(dir);
  await rm(dir, { recursive: true });
  assert.match(errors[0], /^services\.json: broken JSON/);
});

breaks('missing syllabus', (f) => { delete f['syllabus.json']; }, /syllabus\.json: missing/);
breaks('missing content file', (f) => { delete f['flashcards/2.1.json']; }, /flashcards\/2\.1\.json: the file is missing/);
breaks('missing field', (f) => { delete lesson(f).memoryHook; }, /"memoryHook" is missing/);
breaks('missing lesson section', (f) => { delete lesson(f).examLens; }, /"clues" must be a list/);
breaks('no source on a verified item', (f) => { first(f).sourceUrls = []; }, /at least one source link/);
breaks('source link without https', (f) => { first(f).sourceUrls = ['http://a.com']; }, /https links/);
breaks('future date', (f) => { first(f).lastVerified = '2099-01-01'; }, /in the future/);
breaks('unknown status', (f) => { first(f).status = 'ok'; }, /"status" must be one of/);
breaks('duplicate ID', (f) => { f['questions/1.1.json'].items[1].id = 'Q-1.1.1-01'; }, /already used/);
breaks('wrong ID pattern', (f) => { first(f).id = 'Q1'; }, /does not match the pattern/);
breaks('ID for another objective', (f) => { first(f).objectiveIds = ['1.1.2']; }, /first objective must be 1\.1\.1/);
breaks('unknown objective', (f) => { first(f).objectiveIds.push('1.1.9'); }, /"1\.1\.9" does not exist/);
breaks('item in the wrong file', (f) => { f['questions/1.2.json'].items.push(question('Q-1.1.2-01', '1.1.2', 'A new text for this test?')); }, /belongs in the file for task 1\.1/);
breaks('two correct options in multiple choice', (f) => { first(f).correct = ['a', 'b']; }, /needs 1 correct option/);
breaks('three options in multiple choice', (f) => { first(f).options.pop(); }, /needs 4 options/);
breaks('correct option that does not exist', (f) => { first(f).correct = ['z']; }, /"z" does not exist/);
breaks('one correct option in multiple response', (f) => { multi(f).correct = ['a']; }, /2 or more correct/);
breaks('number to choose is not stated', (f) => { multi(f).stem = 'Which are part of training?'; }, /\(Choose TWO\.\)/);
breaks('missing explanation', (f) => { first(f).options[2].explanation = ' '; }, /options\[2\]: "explanation" is missing/);
breaks('explanation names a letter', (f) => { first(f).options[2].explanation = 'Option B is better.'; }, /by its letter/);
breaks('two equal options', (f) => { first(f).options[1].text = first(f).options[0].text.toUpperCase(); }, /same text/);
breaks('duplicate question text', (f) => { f['questions/1.1.json'].items[1].stem = first(f).stem; }, /question text is the same/);
breaks('duplicate card front', (f) => { const { items } = f['flashcards/1.1.json']; items[1].front = items[0].front; }, /the front is the same/);
breaks('card back over 25 words', (f) => { f['flashcards/1.1.json'].items[0].back = 'word '.repeat(26); }, /26 words/);
breaks('lesson check without 3 questions', (f) => { lesson(f).check.pop(); }, /exactly 3 questions/);
breaks('more than 5 bullets', (f) => { lesson(f).rememberThis = Array(6).fill('x'); }, /1 to 5/);
breaks('diagram too wide for a phone', (f) => { lesson(f).howItWorks.diagram.lines = ['x'.repeat(39)]; }, /38 characters/);
breaks('null in a list', (f) => { f['questions/1.1.json'].items.push(null); }, /list of objects/);
breaks('unknown flag target', (f) => { f['review-flags.json'].flags.push({ objectiveId: '1.1.1', reason: 'x', changeId: 'CHG-2027-01-01-01', flaggedAt: '2027-01-01' }); }, /not in changelog/);

const setComplete = (files, task) => { for (const kind of ['lessons', 'flashcards', 'questions']) files[`${kind}/${task}.json`].complete = true; };
breaks('complete task below the minimum', (f) => {
  f['lessons/1.1.json'].items = f['lessons/1.1.json'].items.filter((item) => item.id !== 'L-1.1.2');
  setComplete(f, '1.1');
}, /marked complete, but 1\.1\.2 has 0 of 1 lessons/);
breaks('complete set in one file only', (f) => { setComplete(f, '1.1'); f['questions/1.1.json'].complete = false; }, /set "complete" to true in the flashcards/);
test('retired items do not count towards the minimum', () => {
  const files = realFiles();
  setComplete(files, '1.1');
  // Retire all but 4 questions of 1.1.1, however many the content has now.
  const own = files['questions/1.1.json'].items.filter((item) => item.objectiveIds[0] === '1.1.1');
  own.slice(4).forEach((item) => { item.retired = true; });
  assert.ok(errorsOf(files).some((text) => text.includes('1.1.1 has 4 of 5 questions')));
});

const NAMES = ['bank', 'school', 'clinic', 'airline', 'farm'];
function fullMock(files) {
  const { domains } = files['syllabus.json'];
  let n = 0;
  files['mocks/mock-1.json'].items = domains.flatMap((domain) => Array.from({ length: domain.mockQuestions }, (_, i) => {
    n += 1;
    return question(`M1-Q${String(n).padStart(2, '0')}`, domain.tasks[0].objectives[0].id, `Mock ${NAMES[n % 5]} number ${n} asks about case ${n * 7} and ${i}?`);
  }));
  files['mocks/mock-1.json'].complete = true;
  return files['mocks/mock-1.json'];
}
test('a full mock with the right split is valid', () => {
  const files = realFiles();
  fullMock(files);
  assert.deepEqual(errorsOf(files), []);
});
breaks('mock with the wrong split', (f) => { fullMock(f).items[0].objectiveIds = ['2.1.1']; }, /12 \/ 17 \/ 18 \/ 9 \/ 9, expected 13 \/ 16 \/ 18 \/ 9 \/ 9/);
breaks('unfinished mock with too many in one domain', (f) => { const mock = fullMock(f); mock.complete = false; mock.items[64].objectiveIds = ['1.1.1']; }, /14 \/ 16/);
breaks('mock that reuses a practice question', (f) => { fullMock(f).items[0].stem = first(f).stem; }, /question text is the same/);
breaks('mock that changes one word of a practice question', (f) => {
  const source = f['questions/1.1.json'].items[3];
  fullMock(f).items[0].stem = source.stem.replace('software', 'retail');
}, /almost the same/);
breaks('mock question with the wrong mock number', (f) => { fullMock(f).items[0].id = 'M2-Q01'; }, /must start with M1-/);

breaks('domain test question with the ID of another domain', (f) => { f['domain-tests/domain-1.json'].items[0].id = 'T2-Q77'; }, /must start with T1-/);
breaks('domain test question about another domain', (f) => { f['domain-tests/domain-1.json'].items[0].objectiveIds = ['2.1.1']; }, /must belong to domain 1/);
breaks('complete domain test that is too short', (f) => { f['domain-tests/domain-1.json'].items.pop(); f['domain-tests/domain-1.json'].complete = true; }, /needs 20 questions, found/);
breaks('domain test that reuses a practice question', (f) => { f['domain-tests/domain-1.json'].items[0].stem = first(f).stem; }, /question text is the same/);
breaks('free test with the wrong split', (f) => { f['pretests/pretest-1.json'].items.pop(); }, /questions by domain are/);

breaks('in-scope service without an entry', (f) => { f['services.json'].items = f['services.json'].items.filter((item) => item.id !== 'S-bedrock'); }, /service S-bedrock \(Amazon Bedrock\) is missing/);
breaks('missing comparison', (f) => { f['comparisons.json'].items = f['comparisons.json'].items.filter((item) => item.id !== 'CMP-ai-services'); }, /CMP-ai-services .* is missing/);

test('warns when the correct option is too often the longest', () => {
  const files = realFiles();
  // Only this task's length check matters here, not its minimum.
  for (const kind of ['lessons', 'flashcards', 'questions']) files[`${kind}/1.2.json`].complete = false;
  files['questions/1.2.json'].items = Array.from({ length: 10 }, (_, i) => {
    const item = question(`Q-1.2.1-${String(i + 1).padStart(2, '0')}`, '1.2.1', `${NAMES[i % 5]} text ${i} for the ${i * 3} length check?`);
    item.options[0].text = 'This is clearly the longest option';
    return item;
  });
  const { errors, warnings } = validateData(files, { today });
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((text) => /longest one in 10 of 10/.test(text)));
});

test('every example in CONTENT_SCHEMA.md is valid', async () => {
  const text = await readFile(new URL('../../docs/CONTENT_SCHEMA.md', import.meta.url), 'utf8');
  const examples = [...text.matchAll(/<!-- example: (\S+) -->\s*```json\n([\s\S]*?)\n```/g)];
  const files = realFiles();
  for (const [, path, json] of examples) files[path] = JSON.parse(json);
  assert.deepEqual(errorsOf(files), []);
  const shown = new Set(examples.map(([, path]) => path));
  const kinds = Object.keys(realFiles()).filter((path) => !path.includes('/') && path !== 'syllabus.json');
  for (const path of [...kinds, 'lessons/1.1.json', 'flashcards/1.1.json', 'questions/1.1.json', 'mocks/mock-1.json', 'domain-tests/domain-1.json', 'pretests/pretest-1.json']) assert.ok(shown.has(path), `no example for ${path}`);
});

// Both hubs have the same code, so content could be copied from one to the other by mistake.
breaks('content of the CLF-C02 hub', (f) => { first(f).stem = 'What does the CLF-C02 exam test?'; }, /another exam/);
breaks('content that names the other exam', (f) => { lesson(f).memoryHook = 'Same as in the Cloud Practitioner exam.'; }, /another exam/);
