import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { realFiles } from '../helpers.mjs';
import { emptyProgress, normalize } from '../../site/js/core/store.js';
import { setResult } from '../../site/js/pages/compare.js';
import { topTraps, weakestCardIds } from '../../site/js/pages/final48.js';
import { labState } from '../../site/js/pages/labs.js';
import { pickClues } from '../../site/js/pages/memory.js';
import { byLetter, find, lessonText, relevance, searchPatterns, serviceText } from '../../site/js/pages/search.js';
import { groupOf } from '../../site/js/pages/services.js';

const site = new URL('../../site/', import.meta.url);
const files = realFiles();
const lessons = Object.entries(files).filter(([path]) => path.startsWith('lessons/')).flatMap(([, file]) => file.items);
const services = files['services.json'].items;
const matches = (query, title, text) => relevance(searchPatterns(query), title, text) > 0;

test('search: every word must match, and short words are whole words', () => {
  assert.ok(matches('vector', 'pgvector'));
  assert.ok(matches('AI', 'What is AI?'));
  assert.ok(!matches('ai', 'How to train a model'));
  assert.ok(matches('guardrails', 'A guardrail'));
  assert.ok(matches('bedrock agents', 'Agent', 'It runs on **Amazon Bedrock**.'));
  assert.ok(!matches('bedrock pizza', 'Amazon Bedrock'));
  assert.ok(matches('top-p', 'Temperature and top-p'));
  for (const text of ['', '  ', '?', '**']) assert.equal(searchPatterns(text).length, 0, text);
  assert.doesNotThrow(() => searchPatterns('c++ (x [a'));
  for (const [query, text] of [['LLMs', 'An LLM writes text'], ['FMs', 'An FM is large'], ['APIs', 'One API'], ['bias', 'Biased or bias'], ['AWS', 'AWS'], ['LLM', 'Many LLMs']]) assert.ok(matches(query, text), query);
  assert.ok(!matches('ais', 'train'));
});

test('search: the best match comes first in the real content', () => {
  assert.equal(find(services, 'bedrock', serviceText)[0].id, 'S-bedrock');
  assert.equal(find(services, 'macie', serviceText)[0].id, 'S-macie');
  assert.match(find(files['glossary.json'].items, 'overfitting', (item) => ({ title: item.term, text: item.meaning }))[0].term, /overfitting/i);
  assert.ok(find(lessons, 'context engineering', lessonText)[0].objectiveIds.includes('2.1.5'));
});

test('services outside the exam guide are in their own group', () => {
  for (const service of services) assert.equal(groupOf(service) === 'Legacy or unlisted', service.listStatus !== 'in-scope', service.id);
});

test('compare: only the last answer counts, and a guess is not known', () => {
  const set = files['comparisons.json'].items[0];
  const progress = emptyProgress();
  assert.deepEqual(setResult(set, progress), { total: 3, answered: 0, known: 0 });
  const answer = (i, correct, confidence) => progress.attempts.push({ itemId: set.questions[i].id, correct, confidence });
  answer(0, false, 'sure'); answer(0, true, 'sure'); answer(1, true, 'guess');
  assert.deepEqual(setResult(set, progress), { total: 3, answered: 2, known: 1 });
});

test('memory: missed clues come first, without repeats', () => {
  const clues = files['mnemonics.json'].clueWords;
  const missed = [clues[50].id, clues[90].id];
  const round = pickClues(clues, missed).map((clue) => clue.id);
  assert.deepEqual(round.slice(0, 2).sort(), missed.sort());
  assert.equal(new Set(round).size, 10);
});

test('labs: a changed clean-up step has to be done again', () => {
  const lab = { id: 'LAB-01', cleanUp: ['Delete the bucket.', 'Delete the role.'] };
  const progress = emptyProgress();
  assert.equal(labState(lab, progress), 'none');
  progress.sessions.labs = { 'LAB-01': ['Delete the bucket.', 'An old step.'] };
  assert.equal(labState(lab, progress), 'open');
  progress.sessions.labs['LAB-01'] = [...lab.cleanUp];
  assert.equal(labState(lab, progress), 'clean');
});

test('what these pages save survives an export and an import', () => {
  const progress = emptyProgress();
  progress.sessions = { labs: { 'LAB-01': ['x'] }, memory: { missed: ['CW-x'] }, final48: { done: ['sleep'] } };
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(progress))).sessions, progress.sessions);
});

test('final 48 hours: 20 traps by exam weight, weak objectives first', () => {
  const quotas = { 1: 4, 2: 5, 3: 5, 4: 3, 5: 3 };
  const progress = emptyProgress();
  const objective = (entry) => entry.lesson.objectiveIds[0];
  assert.equal(topTraps(lessons, progress, quotas).length, 20);
  assert.equal(new Set(topTraps(lessons, progress, quotas).slice(0, 3).map((e) => objective(e).slice(0, 3))).size, 3, 'tasks take turns');
  progress.attempts.push({ itemId: 'x', objectiveId: '1.3.6', source: 'practice', correct: false, confidence: 'sure', at: '2027-01-01T00:00:00Z' });
  const traps = topTraps(lessons, progress, quotas);
  assert.equal(objective(traps[0]), '1.3.6');
  assert.equal(traps.filter((entry) => objective(entry).startsWith('3.')).length, 5);
});

test('final 48 hours: the weakest cards have the most lapses', () => {
  const record = (lapses, last = '2027-01-01') => ({ step: 0, due: last, last, lapses });
  assert.deepEqual(weakestCardIds({ 'F-1.1.1-01': record(1), 'F-1.1.1-02': record(3), 'F-1.1.1-03': record(0), 'Q-1.1.1-01': record(9) }), ['F-1.1.1-02', 'F-1.1.1-01']);
});

test('sw.js saves every file of the site, so all of it works offline', async () => {
  const code = await readFile(new URL('sw.js', site), 'utf8');
  const listed = [...code.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  const entries = await readdir(site, { recursive: true, withFileTypes: true });
  const root = new URL(site).pathname;
  const real = entries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => `${entry.parentPath}/${entry.name}`.replaceAll('//', '/').slice(root.length).replace(/^index\.html$/, './')).filter((path) => path !== 'sw.js');
  assert.deepEqual([...listed].sort(), real.sort(), 'update FILES in site/sw.js');
});

test('the manifest can be installed: PNG icons of 192 and 512 pixels, and a maskable one', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', site), 'utf8'));
  for (const { src, sizes, type } of manifest.icons.filter((icon) => icon.type === 'image/png')) {
    const png = await readFile(new URL(src, site));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, `${src} ${type}`);
  }
  assert.deepEqual(manifest.icons.filter((icon) => icon.type === 'image/png').map((icon) => icon.sizes), ['192x192', '512x512', '512x512']);
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
});

test('glossary: every term is under its letter, in order', () => {
  const groups = byLetter(files['glossary.json'].items);
  assert.equal([...groups.values()].flat().length, files['glossary.json'].items.length);
  for (const [letter, items] of groups) assert.ok(items.every((item) => letter === '0-9' || item.term.toUpperCase().startsWith(letter)), letter);
  assert.deepEqual([...byLetter([{ term: 'b' }, { term: '3D' }, { term: 'A' }]).keys()], ['0-9', 'A', 'B']);
});
