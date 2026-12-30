import assert from 'node:assert/strict';
import test from 'node:test';
import { comparePage } from '../../monitor/lib/compare.mjs';
import { mapGaps, siteDifferences, whatWasRead } from '../../monitor/lib/site.mjs';

const objective = (id) => ({ id, title: '', terms: [] });
const syllabus = {
  domains: [{ weight: 20, tasks: [{ id: '1.1', objectives: [objective('1.1.1'), objective('1.1.2')] }] }],
  inScopeServices: [{ name: 'Amazon Bedrock' }, { name: 'Amazon ECS' }],
};
const site = { syllabus, objectiveMap: { 1.1: ['1.1.1', '1.1.2'] } };
const guide = (percent) => `# Guide\n- Content Domain 1: Basics (${percent}% of scored content)`;
const domain = (...points) => `# Domain 1\n## Task Statement 1.1: Explain basics\nObjectives:\n${points.map((text) => `- ${text}`).join('\n')}`;
const inScope = (...names) => `# In scope\n## AI\n${names.map((name) => `- ${name}`).join('\n')}`;
const pages = { guide: guide(20), domains: [domain('One', 'Two')], inScope: inScope('Amazon Bedrock', 'Amazon Elastic Container Service (Amazon ECS)') };

test('no difference: a service may have its short name on the site', () => {
  assert.deepEqual(siteDifferences(pages, site), []);
  assert.equal(whatWasRead(pages), 'Read: 1 weighting, 1 task with 2 points, 2 in-scope services.');
});

test('a weighting, a point and a service that differ from the site are reported', () => {
  assert.deepEqual(siteDifferences({ guide: guide(22), domains: [domain('One', 'Two', 'Three')], inScope: inScope('Amazon Bedrock', 'Amazon Teapot') }, site), [
    'domain 1 has 22%, the site has 20%', 'task 1.1 has 3 points, the map has 2',
    'Amazon Teapot is new in the in-scope list', 'Amazon ECS is gone from the in-scope list',
  ]);
});

test('a page that was not read is named, and gives no difference', () => {
  const nothing = { guide: undefined, domains: [undefined], inScope: undefined };
  assert.deepEqual(siteDifferences(nothing, site), []);
  assert.equal(whatWasRead(nothing), 'Read: nothing. Not read: weightings, domain 1, in-scope services.');
});

test('a point without an objective is named', () => {
  assert.deepEqual(mapGaps({ 1.1: ['1.1.1', null] }), ['task 1.1, point 2']);
});

test('a short service name counts only as a name, not as a normal word or a part of another name', () => {
  const objectiveTexts = { '1.1.1': 'Models that comprehend text', '1.1.2': 'Use Comprehend', '1.1.3': 'Options (for example, AWS Direct Connect)', '1.1.4': 'Connect for contact centers' };
  const context = { syllabus: { domains: [{ tasks: [{ objectives: Object.keys(objectiveTexts).map(objective) }] }] }, objectiveMap: {}, objectiveTexts };
  const named = (service) => comparePage({ type: 'services' }, '# In scope\n- Amazon EC2', `# In scope\n- Amazon EC2\n- ${service}`, context)
    .find((change) => change.title.startsWith(service)).objectiveIds;
  assert.deepEqual(named('Amazon Comprehend'), ['1.1.2']);
  assert.deepEqual(named('Amazon Connect'), ['1.1.4']);
});
