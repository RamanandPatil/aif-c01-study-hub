import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkPage, cleanPage } from '../../monitor/lib/pages.mjs';
import { comparePage } from '../../monitor/lib/compare.mjs';
import { blogItem, errorPage, feed, samplePages, syllabus, url } from './pages.mjs';

const { sources } = JSON.parse(readFileSync(new URL('../../monitor/sources.json', import.meta.url), 'utf8'));
const pages = samplePages();
const source = (id) => sources.find((entry) => entry.id === id);

/** Compares a sample page with an edited copy of it. */
function edit(id, change, context = {}) {
  const from = source(id);
  const before = pages[from.url];
  const after = change(before);
  assert.notEqual(after, before, 'the test must really change the page');
  return comparePage(from, cleanPage(from, before), cleanPage(from, after), { syllabus, objectiveMap: {}, objectiveTexts: {}, ...context });
}
const levels = (changes) => changes.map((change) => change.level);
const objective = (id) => syllabus.domains.flatMap((d) => d.tasks).flatMap((t) => t.objectives).find((o) => o.id === id).title;

test('every sample page passes the page check', () => {
  assert.equal(sources.length, 12);
  for (const entry of sources) assert.deepEqual(checkPage(entry, { status: 200, text: pages[entry.url] }), [], entry.id);
});

test('an error page, an empty page and a page with lost content fail the check', () => {
  const domain = source('domain1');
  assert.match(checkPage(domain, { status: 404, text: errorPage })[0], /status 404/);
  assert.match(checkPage(domain, { status: 200, text: '' })[0], /empty/);
  assert.match(checkPage(domain, { status: 200, text: errorPage }).join(), /error page|HTML/);
  assert.match(checkPage(domain, { status: 200, text: pages[domain.url].slice(0, 700) }).join(), /too short/);
  assert.match(checkPage(source('coming-soon'), { status: 200, text: errorPage }).join(), /expected words|too short/);
  // The right words, but the list itself is gone.
  const noBullets = pages[domain.url].replace(/^\+ (?!\[).*$/gm, `${'word '.repeat(20)}`);
  assert.match(checkPage(domain, { status: 200, text: noBullets }).join(), /could not be read/);
});

test('spaces, anchors, link addresses and the topic list are noise', () => {
  const noisy = (text) => text
    .replace(/<a name="([^"]*)"><\/a>/g, '<a name="new-$1"></a>\n\n')
    .replace(/\]\(#/g, '](#changed-').replace(/^\+ /gm, '*   ').replace(/ \n/g, '\u00a0 \n').replaceAll('\n', '\r\n');
  for (const id of ['revisions', 'guide', 'domain3', 'in-scope']) assert.deepEqual(edit(id, noisy), [], id);
});

test('a new guide version is a high change', () => {
  const [change, ...rest] = edit('revisions', (text) => text.replace('| 1.2 | October 29, 2026 | ', '| 1.2 | October 29, 2026 | \n| 1.10 | January 31, 2027 | '));
  assert.equal(change.level, 'high');
  assert.match(change.title, /1\.10/);
  assert.equal(change.published, '2027-01-31');
  assert.deepEqual(rest, []);
});

test('a changed objective is high and names only that objective', () => {
  const changes = edit('domain1', (text) => text.replace(`+ ${objective('1.2.3')} (`, `+ ${objective('1.2.3')} and more (`));
  assert.deepEqual(levels(changes), ['high']);
  assert.deepEqual(changes[0].objectiveIds, ['1.2.3']);
  assert.match(changes[0].before, new RegExp(objective('1.2.3').slice(0, 20)));
  assert.match(changes[0].after, /and more/);
});

test('an objective added in the middle does not blame the ones after it', () => {
  const changes = edit('domain1', (text) => text.replace(`+ ${objective('1.1.2')}`, `+ Describe quantum teapots and their brewing limits.\n+ ${objective('1.1.2')}`));
  assert.deepEqual(levels(changes), ['high']);
  assert.match(changes[0].title, /added/);
  assert.deepEqual(changes[0].objectiveIds, []);
});

test('a removed objective keeps its own ID', () => {
  const changes = edit('domain1', (text) => text.replace(/^\+ Core AI terms.*\n/m, ''));
  assert.match(changes[0].title, /removed/);
  assert.deepEqual(changes[0].objectiveIds, ['1.1.1']);
  assert.equal(changes.length, 1);
});

test('IDs come from the saved map after AWS inserted an objective', () => {
  const objectiveMap = { 1.1: ['1.1.1', null, '1.1.2', '1.1.3', '1.1.4', '1.1.5'] };
  const from = source('domain1');
  const inserted = pages[from.url].replace(`+ ${objective('1.1.2')}`, `+ Describe quantum teapots.\n+ ${objective('1.1.2')}`);
  const later = inserted.replace(`+ ${objective('1.1.3')} (`, `+ ${objective('1.1.3')} in depth (`);
  const [change] = comparePage(from, cleanPage(from, inserted), cleanPage(from, later), { syllabus, objectiveMap, objectiveTexts: {} });
  assert.deepEqual(change.objectiveIds, ['1.1.3']);
});

test('only punctuation or capitals in an objective is a low change', () => {
  const changes = edit('domain1', (text) => text.replace('+ Core AI terms (', '+ Core AI Terms: ('));
  assert.deepEqual(levels(changes), ['low']);
});

test('changed order of objectives is a low change', () => {
  const changes = edit('domain1', (text) => {
    const lines = text.split('\n');
    const at = lines.findIndex((line) => line.startsWith(`+ ${objective('1.1.1')}`));
    [lines[at], lines[at + 1]] = [lines[at + 1], lines[at]];
    return lines.join('\n');
  });
  assert.deepEqual(levels(changes), ['low']);
});

test('a removed task lists all its objectives', () => {
  const changes = edit('domain3', (text) => text.slice(0, text.indexOf('## Task Statement 3.4')));
  assert.equal(changes[0].level, 'high');
  assert.deepEqual(changes[0].objectiveIds, ['3.4.1', '3.4.2', '3.4.3', '3.4.4', '3.4.5']);
});

test('weightings, pass mark, question counts and exam format are high', () => {
  const cases = [
    ['weighting', (text) => text.replace('(20% of', '(22% of')],
    ['pass mark', (text) => text.replace('score is 700', 'score is 720')],
    ['scored', (text) => text.replace('includes 50 questions', 'includes 60 questions')],
    ['unscored', (text) => text.replace('includes 15 unscored', 'includes 10 unscored')],
    ['format', (text) => text.replace('three incorrect', 'four incorrect')],
    ['exam code', (text) => text.replaceAll('AIF-C01', 'AIF-C02')],
    ['pass mark', (text) => text.replace('The minimum passing score is 700.', 'See the website for the passing score.')],
  ];
  for (const [word, change] of cases) {
    const changes = edit('guide', change);
    assert.equal(changes[0].level, 'high', word);
    assert.match(changes.map((c) => c.title).join(), new RegExp(word), word);
  }
});

test('a service added, removed or both is medium, with the objectives that name it', () => {
  const objectiveTexts = { '2.3.1': 'Identify services (for example, Amazon S3 Glacier, Amazon Bedrock)', '5.1.1': 'Use Amazon S3 Glacier.' };
  const added = edit('in-scope', (text) => text.replace('+ Amazon Comprehend', '+ Amazon Comprehend\n+ Amazon Teapot'));
  assert.deepEqual(levels(added), ['medium']);
  assert.match(added[0].title, /Amazon Teapot/);
  const removed = edit('in-scope', (text) => text.replace('+ Amazon S3 Glacier\n', ''), { objectiveTexts });
  assert.deepEqual(levels(removed), ['medium']);
  assert.deepEqual(removed[0].objectiveIds, ['2.3.1', '5.1.1']);
});

test('a service moved to another category is low', () => {
  const changes = edit('in-scope', (text) => text.replace('+ Amazon Comprehend\n', '').replace('+ Amazon S3\n', '+ Amazon S3\n+ Amazon Comprehend\n'));
  assert.deepEqual(levels(changes), ['low']);
});

test('other wording is low, but a retirement notice is high', () => {
  assert.deepEqual(levels(edit('guide', (text) => text.replace('A blank answer is wrong.', 'Blank answers are wrong.'))), ['low']);
  const changes = edit('guide', (text) => text.replace('## Exam content', 'This exam will be retired on March 1, 2027.\n\n## Exam content'));
  assert.equal(changes[0].level, 'high');
});

test('extra pages report only lines about this exam', () => {
  assert.deepEqual(edit('certification-page', (text) => text.replace('100 USD', '120 USD')), []);
  assert.deepEqual(edit('coming-soon', (text) => text.replace('CloudOps', 'DevOps')), []);
  const changes = edit('coming-soon', (text) => text.replace('<h1>News</h1>', '<h1>News</h1><div>AWS Certified AI Practitioner (<b>AIF-C02</b>) registration opens soon</div>'));
  assert.deepEqual(levels(changes), ['high']);
  assert.match(changes[0].after, /AIF-C02/);
  assert.deepEqual(levels(edit('certification-page', (text) => text.replace('<b>basic</b>', 'foundational'))), ['low']);
});

test('the blog reports new posts about this exam, and ignores posts that leave the feed', () => {
  const add = (body) => (text) => text.replace('</channel>', `${blogItem('Big news &amp; more', 'big-news', body)}</channel>`);
  assert.deepEqual(edit('blog', add('Kubernetes only')), []);
  const [low] = edit('blog', add('Try the AI Practitioner exam. The old lab will be retired.'));
  assert.equal(low.level, 'low');
  assert.match(low.after, /Big news & more.*big-news/s);
  assert.equal(edit('blog', add('&lt;p&gt;The AI&amp;nbsp;Practitioner exam will be retired in May.&lt;/p&gt;'))[0].level, 'high');
  assert.deepEqual(edit('blog', () => feed(blogItem('Other', 'other', 'x'))), []);
});
