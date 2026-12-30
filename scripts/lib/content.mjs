// Reads site/data and counts content. Shared by validate-content and status.

import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mainObjective } from '../../site/js/core/ids.js';

export const DATA_DIR = fileURLToPath(new URL('../../site/data/', import.meta.url));

/** Minimum amounts for each objective (docs/SPEC.md, "Minimum amounts"). */
export const MINIMUM = { lessons: 1, flashcards: 4, questions: 5 };
export const TASK_KINDS = ['lessons', 'flashcards', 'questions'];
export const MOCK_FILES = [1, 2, 3, 4, 5, 6].map((n) => `mocks/mock-${n}.json`);
/** The free pretests: the format and size of a mock, with their own IDs. */
export const FREE_TEST_FILES = [1, 2].map((n) => `pretests/pretest-${n}.json`);
export const DOMAIN_TEST_FILES = [1, 2, 3, 4, 5].map((n) => `domain-tests/domain-${n}.json`);
export const DOMAIN_TEST_QUESTIONS = 20;

/** @returns {{files: {[path]: any}, errors: string[]}} */
export async function readData(dir = DATA_DIR) {
  const files = {};
  const errors = [];
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const entry of entries.filter((e) => e.isFile()).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(entry.parentPath, entry.name);
    const path = relative(dir, full).split(sep).join('/');
    if (!path.endsWith('.json')) {
      errors.push(`${path}: only .json files belong in site/data`);
      continue;
    }
    try {
      files[path] = JSON.parse(await readFile(full, 'utf8'));
    } catch (error) {
      errors.push(`${path}: broken JSON. ${error.message}`);
    }
  }
  return { files, errors };
}

export const itemsOf = (file) => (Array.isArray(file?.items) ? file.items : []);
export const activeItems = (file) => itemsOf(file).filter((item) => item && !item.retired);

/** One row per task: { task, domain, objectives, lessons, flashcards, questions, needsReview, complete }. */
export function countTasks(files) {
  const domains = files['syllabus.json']?.domains ?? [];
  return domains.flatMap((domain) => domain.tasks.map((task) => {
    const row = { task: task.id, domain: domain.id, package: task.package, objectives: task.objectives.length, needsReview: 0, complete: true };
    for (const kind of TASK_KINDS) {
      const file = files[`${kind}/${task.id}.json`];
      const items = activeItems(file);
      row[kind] = items.length;
      row.needsReview += items.filter((item) => item.status === 'needs-review').length;
      row.complete &&= file?.complete === true;
    }
    return row;
  }));
}

/** Objectives of a task that are below the minimum, as readable text. */
export function shortfalls(files, task) {
  return task.objectives.flatMap(({ id }) => TASK_KINDS.flatMap((kind) => {
    const have = activeItems(files[`${kind}/${task.id}.json`])
      .filter((item) => Array.isArray(item.objectiveIds) && mainObjective(item) === id).length;
    return have < MINIMUM[kind] ? [`${id} has ${have} of ${MINIMUM[kind]} ${kind}`] : [];
  }));
}

/** Plain text table. The first row is the header. */
export function table(rows) {
  const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => String(row[i]).length)));
  const line = (row) => row.map((cell, i) =>
    (i === 0 ? String(cell).padEnd(widths[i]) : String(cell).padStart(widths[i]))).join('  ').trimEnd();
  return [line(rows[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...rows.slice(1).map(line)].join('\n');
}
