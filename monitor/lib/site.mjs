// Compares the AWS pages of a run with what the site teaches. The first snapshots
// open no issue, so without this a change before the first run would stay unseen.
// Pure functions: no network and no files.

import { parseFacts, parseLists, parseTasks } from './pages.mjs';

const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
const tasksOf = (texts) => texts.flatMap((text) => parseTasks(text ?? ''));
const weightings = (guide) => [...parseFacts(guide)].flatMap(([name, { value }]) => {
  const [, number] = name.match(/^weighting of domain (\d+)$/) ?? [];
  return number ? [[Number(number), Number.parseInt(value, 10)]] : [];
});

/** pages: { guide, domains: [text], inScope }. A page that was not read is undefined. */
export function whatWasRead({ guide, domains, inScope }) {
  const tasks = tasksOf(domains);
  const read = [
    guide !== undefined && count(weightings(guide).length, 'weighting'),
    tasks.length > 0 && `${count(tasks.length, 'task')} with ${count(tasks.flatMap((task) => task.objectives).length, 'point')}`,
    inScope !== undefined && `${count(parseLists(inScope).length, 'in-scope service')}`,
  ].filter(Boolean);
  const missing = [
    guide === undefined && 'weightings',
    ...domains.map((text, index) => text === undefined && `domain ${index + 1}`),
    inScope === undefined && 'in-scope services',
  ].filter(Boolean);
  return `Read: ${read.join(', ') || 'nothing'}.${missing.length ? ` Not read: ${missing.join(', ')}.` : ''}`;
}

/** Where AWS and the site do not say the same. Empty when all is well. */
export function siteDifferences({ guide, domains, inScope }, { syllabus, objectiveMap }) {
  const found = [];
  if (guide !== undefined) {
    for (const [number, percent] of weightings(guide)) {
      const weight = syllabus.domains[number - 1]?.weight;
      if (weight !== percent) found.push(`domain ${number} has ${percent}%, the site has ${weight === undefined ? 'no such domain' : `${weight}%`}`);
    }
  }
  for (const task of tasksOf(domains)) {
    const known = objectiveMap[task.id]?.length ?? 0;
    if (known !== task.objectives.length) found.push(`task ${task.id} has ${count(task.objectives.length, 'point')}, the map has ${known}`);
  }
  const onAws = new Set(tasksOf(domains).map((task) => task.id));
  domains.forEach((text, index) => {
    if (text !== undefined) found.push(...(syllabus.domains[index]?.tasks ?? []).filter((task) => !onAws.has(task.id)).map((task) => `task ${task.id} is gone`));
  });
  if (inScope !== undefined) {
    const [aws, site] = [parseLists(inScope).map((item) => item.name), syllabus.inScopeServices.map((service) => service.name)];
    // AWS writes "Amazon Elastic Kubernetes Service (Amazon EKS)", the site may use the short name.
    const short = (name) => name.match(/\(((?:Amazon|AWS) .+?)\)/)?.[1];
    found.push(...aws.filter((name) => !site.includes(name) && !site.includes(short(name))).map((name) => `${name} is new in the in-scope list`));
    found.push(...site.filter((name) => !aws.some((entry) => entry === name || short(entry) === name)).map((name) => `${name} is gone from the in-scope list`));
  }
  return found;
}

/** Points that still wait for an objective ID: ['task 1.4, point 9']. */
export const mapGaps = (objectiveMap) => Object.entries(objectiveMap)
  .flatMap(([task, ids]) => ids.flatMap((id, index) => (id === null ? [`task ${task}, point ${index + 1}`] : [])));
