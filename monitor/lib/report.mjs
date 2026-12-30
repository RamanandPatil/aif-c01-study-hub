// The text of issues, comments and the run summary. Pure functions.

import { LEVELS, highest } from './compare.mjs';

const word = (level) => level[0].toUpperCase() + level.slice(1);
const MEANING = {
  high: 'It can change what you must study, or how the exam works.',
  medium: 'A service list changed. Check the lessons and service entries that name it.',
  low: 'Wording, or news about this exam. Probably nothing new to study.',
};
/** GitHub refuses an issue text over 65,536 characters. */
const MAX_BLOCK = 4_000;
const MAX_BODY = 60_000;

/** AWS text in a code block that the text itself cannot close. Mentions inside it do not notify anyone. */
export function fenced(text) {
  const cut = text.length > MAX_BLOCK ? `${text.slice(0, MAX_BLOCK)}\n[cut: open the source for the rest]` : text;
  const fence = '`'.repeat(Math.max(3, ...(cut.match(/`+/g) ?? []).map((run) => run.length + 1)));
  return `${fence}text\n${cut}\n${fence}`;
}

const HEAD = /^\[(High|Medium|Low)\]/;

/** updates: [{ source, changes, level, effectiveDate }] */
export function issueTitle(updates) {
  const changes = updates.flatMap((update) => update.changes);
  const level = highest(changes);
  const top = updates.flatMap((update) => update.changes.map((change) => ({ change, update }))).find((entry) => entry.change.level === level);
  const title = `[${word(level)}] ${top.update.source.title}: ${top.change.title}`;
  return `${title.slice(0, 180)}${changes.length > 1 ? ` (and ${changes.length - 1} more)` : ''}`;
}

/** The new title of an open issue when a more important change arrives, or null to keep the old one. */
export function raisedTitle(current, updates) {
  const old = current.match(HEAD)?.[1].toLowerCase();
  const level = highest(updates.flatMap((update) => update.changes));
  return LEVELS.indexOf(level) > LEVELS.indexOf(old) ? issueTitle(updates) : null;
}

export function updateBody(updates, markers) {
  const level = highest(updates.flatMap((update) => update.changes));
  const parts = [`**Level: ${word(level)}.** ${MEANING[level]}`];
  for (const { source, changes, effectiveDate } of updates) {
    const affected = [...new Set(changes.flatMap((change) => change.objectiveIds))];
    parts.push(`## ${source.title}`, [
      `- Source: ${source.page}`,
      `- Affected objectives: ${affected.length ? affected.join(', ') : 'none with an ID on the site'}`,
      `- Likely date in the exam: ${effectiveDate ? `about ${effectiveDate} (an estimate: AWS says guide changes reach the exam about one month after publication)` : 'not known'}`,
    ].join('\n'));
    for (const change of changes) {
      parts.push(`### ${word(change.level)}: ${change.title}`);
      if (change.before) parts.push('Before:', fenced(change.before));
      if (change.after) parts.push('After:', fenced(change.after));
    }
  }
  let body = parts.join('\n\n');
  if (body.length > MAX_BODY) {
    // Cut between parts, so a code block is never left open.
    body = '';
    for (const part of parts) {
      if (body.length + part.length > MAX_BODY) break;
      body += `${part}\n\n`;
    }
    body += 'This list is cut, because it is too long for one issue. Open the sources for the rest.';
  }
  return `${body}\n\n---\n**Next step:** type \`check-updates\` in the Claude project. Close this issue when the site is updated.\n\n${markers.join('\n')}`;
}

export const brokenBody = (rows, marker) => [
  'The exam monitor could not read these pages in 3 or more runs in a row. Until this is fixed, **a change on them will not be noticed**.',
  rows.map((row) => `- ${row.title}: ${row.url}\n  - Problem: ${row.lastError}\n  - Last successful check: ${row.lastSuccess ?? 'never'}`).join('\n'),
  'Open each link in a browser. If the page moved, change its address in `monitor/sources.json`. If it opens normally, look at the last run under **Actions > Exam monitor**.\n\nClose this issue when the checks work again.',
  marker,
].join('\n\n');

/** For the log and the summary page of the GitHub run. */
export function runReport({ rows, updates, baselines, dryRun, read, notes }) {
  const failed = rows.filter((row) => row.failedRuns > 0);
  const found = updates.length ? `${updates.length} changed.`
    : failed.length === rows.length ? 'Nothing could be compared.'
      : failed.length ? 'No changes on the pages that could be read.' : 'No changes found.';
  const lines = [
    `## Exam monitor${dryRun ? ' (dry run: nothing was saved)' : ''}`,
    `${rows.length - failed.length} of ${rows.length} pages checked. ${found}`,
    read,
  ];
  if (baselines.length) lines.push(`First snapshot of: ${baselines.join(', ')}. The next run compares with it.`);
  lines.push(...notes);
  lines.push(['| Page | Result |', '|---|---|', ...rows.map((row) => `| ${row.title} | ${row.failedRuns ? `FAILED (${row.failedRuns} in a row): ${row.lastError.replaceAll('|', '/')}` : 'OK'} |`)].join('\n'));
  if (updates.length) lines.push(updateBody(updates, []));
  return lines.join('\n\n');
}
