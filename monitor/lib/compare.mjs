// Compares two clean versions of a page and explains the difference.
// Pure functions: no network and no files.

import { linesOf, parseFacts, parseLists, parseTasks, parseVersions } from './pages.mjs';

export const LEVELS = ['low', 'medium', 'high'];
export const highest = (changes) => LEVELS[Math.max(0, ...changes.map((change) => LEVELS.indexOf(change.level)))];

/** A new exam code, or a retirement. */
const ALARM = /\bAIF-?C0[2-9]\b|\bretir(?:e|es|ed|ing|ement)\b/i;

const words = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
const plain = (text) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
function similarity(a, b) {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((word) => y.has(word)).length;
  return shared / (x.size + y.size - shared || 1);
}

/** Lines that are only in the first list. A line that appears twice counts twice. */
function onlyIn(a, b) {
  const left = new Map();
  for (const line of b) left.set(line, (left.get(line) ?? 0) + 1);
  return a.filter((line) => {
    const count = left.get(line) ?? 0;
    if (count) left.set(line, count - 1);
    return !count;
  });
}

/** `lines` are the page lines this change explains. Every other changed line becomes "wording". */
const make = (level, title, before, after, lines, extra = {}) => ({ level, title, before, after, lines, objectiveIds: [], ...extra });

/**
 * Pairs the objectives of a task before and after a change.
 * Returns for every new position the old position it came from, or -1 when it is new.
 */
export function pairObjectives(before, after) {
  const from = after.map(() => -1);
  const free = new Set(before.keys());
  const take = (to, index) => { from[to] = index; free.delete(index); };
  after.forEach((text, to) => {
    const same = [...free].find((index) => before[index] === text);
    if (same !== undefined) take(to, same);
  });
  const pairs = after.flatMap((text, to) => (from[to] === -1 ? [...free].map((index) => ({ to, index, score: similarity(before[index], text) })) : []))
    .filter((pair) => pair.score >= 0.4).sort((a, b) => b.score - a.score);
  for (const { to, index } of pairs) if (from[to] === -1 && free.has(index)) take(to, index);
  return from;
}

const syllabusTask = (syllabus, id) => syllabus.domains.flatMap((domain) => domain.tasks).find((task) => task.id === id);

/** Site IDs of a task in page order. null marks an objective that the site does not have yet. */
export function idsOfTask({ syllabus, objectiveMap }, taskId, count) {
  const official = syllabusTask(syllabus, taskId)?.objectives.map((objective) => objective.id) ?? [];
  const saved = objectiveMap[taskId] ?? official;
  // After the syllabus is updated, it fits the page again and fills the gaps.
  const fits = official.length === count && saved.every((id, index) => id === null || id === official[index]);
  return fits ? official : Array.from({ length: count }, (_, index) => saved[index] ?? null);
}

function compareVersions(before, after) {
  const [old, now] = [parseVersions(before), parseVersions(after)];
  const known = new Set(old.map((row) => row.version));
  const changes = now.filter((row) => !known.has(row.version)).map((row) =>
    make('high', `New exam guide version ${row.version}, published ${row.date}`, old.at(-1)?.line ?? '', row.line, [row.line], { published: row.published }));
  if (!changes.length && old.at(-1)?.line !== now.at(-1).line) {
    changes.push(make('high', `The entry of the newest guide version changed to ${now.at(-1).version}, ${now.at(-1).date}`, old.at(-1)?.line ?? '', now.at(-1).line, [old.at(-1)?.line, now.at(-1).line], { published: now.at(-1).published }));
  }
  const [was, is] = [before, after].map((clean) => parseLists(clean).filter((item) => /service/i.test(item.group)));
  const key = (item) => `${item.group}\n${item.name}`;
  const [gone, added] = [onlyIn(was.map(key), is.map(key)), onlyIn(is.map(key), was.map(key))];
  for (const [list, verb] of [[added, 'now lists'], [gone, 'no longer lists']]) {
    for (const group of new Set(list.map((entry) => entry.split('\n')[0]))) {
      const names = list.filter((entry) => entry.startsWith(`${group}\n`)).map((entry) => entry.split('\n')[1]);
      const text = names.join('\n');
      changes.push(make('medium', `"${group}" ${verb}: ${names.join(', ')}`, verb === 'now lists' ? '' : text, verb === 'now lists' ? text : '', [`## ${group}`, `### ${group}`, ...names.map((name) => `- ${name}`)]));
    }
  }
  return changes;
}

function compareFacts(before, after) {
  const [old, now] = [parseFacts(before), parseFacts(after)];
  return [...new Set([...old.keys(), ...now.keys()])].flatMap((name) => {
    const [was, is] = [old.get(name), now.get(name)];
    if (was?.value === is?.value) return [];
    const short = (fact) => (name === 'exam format' ? '' : fact?.value);
    const title = !is ? `The ${name} was not found on the page any more. Check it by hand`
      : !was ? `New on the page: ${name}${short(is) ? ` ${short(is)}` : ''}`
        : `The ${name} changed${short(was) ? ` from ${short(was)} to ${short(is)}` : ''}`;
    return [make('high', title, was?.lines.join('\n') ?? '', is?.lines.join('\n') ?? '', [...(was?.lines ?? []), ...(is?.lines ?? [])])];
  });
}

function compareTasks(before, after, context) {
  const [old, now] = [parseTasks(before), parseTasks(after)];
  const changes = [];
  const weight = (clean) => linesOf(clean).find((line) => /represents \d+%/.test(line));
  const percent = (line) => line?.match(/represents (\d+%)/)[1];
  const [oldWeight, newWeight] = [weight(before), weight(after)];
  if (percent(oldWeight) !== percent(newWeight)) {
    changes.push(make('high', `The weighting of this domain changed from ${percent(oldWeight) ?? 'unknown'} to ${percent(newWeight) ?? 'unknown'}`, oldWeight ?? '', newWeight ?? '', [oldWeight, newWeight]));
  }
  const bullets = (task) => task.objectives.map((text) => `- ${text}`);
  for (const task of old.filter((entry) => !now.some((other) => other.id === entry.id))) {
    changes.push(make('high', `Task ${task.id} was removed, with ${task.objectives.length} objectives`, [task.line, ...bullets(task)].join('\n'), '', [task.line, ...bullets(task)],
      { objectiveIds: idsOfTask(context, task.id, task.objectives.length).filter(Boolean) }));
  }
  for (const task of now) {
    const previous = old.find((entry) => entry.id === task.id);
    if (!previous) {
      changes.push(make('high', `Task ${task.id} was added, with ${task.objectives.length} objectives`, '', [task.line, ...bullets(task)].join('\n'), [task.line, ...bullets(task)]));
      continue;
    }
    const ids = idsOfTask(context, task.id, previous.objectives.length);
    if (plain(previous.line) !== plain(task.line)) {
      changes.push(make('high', `The title of task ${task.id} changed`, previous.line, task.line, [previous.line, task.line], { objectiveIds: ids.filter(Boolean) }));
    }
    const from = pairObjectives(previous.objectives, task.objectives);
    const lines = (...texts) => texts.map((text) => `- ${text}`);
    from.forEach((index, to) => {
      const text = task.objectives[to];
      const was = previous.objectives[index];
      if (index === -1) changes.push(make('high', `Task ${task.id}: an objective was added at position ${to + 1}. The site has no ID for it yet`, '', text, lines(text)));
      else if (plain(was) !== plain(text)) changes.push(make('high', `Objective ${ids[index] ?? `at position ${to + 1} of task ${task.id}`} changed`, was, text, lines(was, text), { objectiveIds: ids[index] ? [ids[index]] : [] }));
    });
    previous.objectives.forEach((text, index) => {
      if (!from.includes(index)) changes.push(make('high', `Objective ${ids[index] ?? `in task ${task.id}`} was removed`, text, '', lines(text), { objectiveIds: ids[index] ? [ids[index]] : [] }));
    });
  }
  return changes;
}

/** Objectives that name a service, in the AWS text or in the site syllabus. */
function objectivesNaming(service, { syllabus, objectiveTexts }) {
  const base = service.replace(/\s*\(.*?\)/g, '');
  const short = base.replace(/^(?:Amazon|AWS)\s+/i, '');
  const names = [base, ...[...service.matchAll(/\(((?:Amazon|AWS) .+?)\)/g)].map((match) => match[1])];
  const find = (list, flags, before = '') => new RegExp(`(?<![\\w-])${before}(?:${list.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/s$/i, 's?')).join('|')})(?![\\w-])`, flags);
  // A short name can be a normal word, such as "support", or a part of another service, such as "Direct Connect".
  const patterns = [find(names, 'i'), ...(short !== base && short.length >= 4 ? [find([short], '', '(?<!Direct )')] : [])];
  return syllabus.domains.flatMap((domain) => domain.tasks).flatMap((task) => task.objectives)
    .filter((objective) => patterns.some((pattern) => pattern.test([objectiveTexts[objective.id] ?? '', objective.title, ...objective.terms].join('\n'))))
    .map((objective) => objective.id);
}

function compareServices(before, after, context) {
  const names = (clean) => parseLists(clean).map((item) => item.name);
  const [old, now] = [names(before), names(after)];
  const list = linesOf(after)[0].replace(/^#+ /, '');
  const change = (name, verb, was, is) => make('medium', `${name} was ${verb} the list "${list}"`, was, is, [`- ${name}`], { objectiveIds: objectivesNaming(name, context) });
  return [
    ...now.filter((name) => !old.includes(name)).map((name) => change(name, 'added to', '', name)),
    ...old.filter((name) => !now.includes(name)).map((name) => change(name, 'removed from', name, '')),
  ];
}

function compareExtra(source, before, after) {
  // A post is known by its link: posts leave the feed when they get old, and titles get small edits.
  const key = (line) => (source.type === 'feed' ? line.split(' ')[0] : line);
  const missing = (a, b) => { const keys = new Set(b.map(key)); return a.filter((line) => !keys.has(key(line))); };
  const [old, now] = [linesOf(before), linesOf(after)];
  const added = missing(now, old);
  if (source.type === 'feed') {
    return added.map((line) => {
      const [link, ...rest] = line.split(' ');
      return make(ALARM.test(line) ? 'high' : 'low', 'A new blog post mentions this exam', '', `${rest.join(' ')}\n${link}`, []);
    });
  }
  const removed = missing(old, now);
  if (!added.length && !removed.length) return [];
  // AWS announces new exam versions on the "coming soon" page, so any news there matters.
  const isHigh = added.length > 0 && (source.id === 'coming-soon' || ALARM.test(added.join('\n')));
  return [make(isHigh ? 'high' : 'low', 'The text about this exam changed', removed.join('\n'), added.join('\n'), [])];
}

const COMPARE = { revisions: compareVersions, guide: compareFacts, domain: compareTasks, services: compareServices };

/**
 * @param context { syllabus, objectiveMap, objectiveTexts: { '1.1.1': AWS text } }
 * @returns [{ level, title, before, after, objectiveIds, published? }], most important first
 */
export function comparePage(source, before, after, context) {
  if (before === after) return [];
  if (!COMPARE[source.type]) return compareExtra(source, before, after);
  const changes = COMPARE[source.type](before, after, context);
  const explained = new Set(changes.flatMap((change) => change.lines));
  const rest = (a, b) => onlyIn(linesOf(a), linesOf(b)).filter((line) => !explained.has(line));
  const [removed, added] = [rest(before, after), rest(after, before)];
  if (removed.length || added.length) {
    const alarm = ALARM.test(added.join('\n'));
    changes.push(make(alarm ? 'high' : 'low', alarm ? 'New text about a retirement or a new exam code' : 'Only the wording changed', removed.join('\n'), added.join('\n'), []));
  } else if (!changes.length) {
    changes.push(make('low', 'Only the order changed', '', '', []));
  }
  return changes.map(({ lines, ...change }) => change).sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level));
}
