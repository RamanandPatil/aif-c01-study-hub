// One run of the exam monitor. The rules are in docs/SPEC.md, "EXAM UPDATE MONITOR".
// Network, clock and GitHub come in as arguments, so tests can replace them.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { comparePage, highest, idsOfTask, pairObjectives } from './compare.mjs';
import { checkPage, cleanPage, parseTasks, parseVersions } from './pages.mjs';
import { brokenBody, issueTitle, raisedTitle, runReport, updateBody } from './report.mjs';
import { mapGaps, siteDifferences, whatWasRead } from './site.mjs';

const USER_AGENT = 'Mozilla/5.0 (compatible; AIF-C01-Study-Hub-Monitor/1.0; checks for exam guide changes three times a week)';
const TIMEOUT = 30_000;
const RETRY_WAITS = [2_000, 5_000, 15_000];
const CONFIRM_WAIT = 20_000;
const BROKEN_AFTER = 3;

/** '2027-01-31' -> '2027-02-28' */
function monthLater(day) {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date, last))).toISOString().slice(0, 10);
}
const sentence = (text) => (/[.!?]$/.test(text) ? text : `${text}.`);

export async function runMonitor({ root, fetch, github, now, sleep, dryRun = false, log = () => {} }) {
  const time = now().toISOString();
  const today = time.slice(0, 10);
  const read = (path) => readFile(join(root, path), 'utf8');
  const optional = async (path) => { try { return await read(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
  const json = async (path) => JSON.parse(await read(path));

  const { sources } = await json('monitor/sources.json');
  const syllabus = await json('site/data/syllabus.json');
  const status = await json('site/data/monitor-status.json');
  const savedMap = JSON.parse(await optional('monitor/objective-map.json') ?? '{}');
  const snapshots = Object.fromEntries(await Promise.all(sources.map(async (source) => [source.id, await optional(`monitor/snapshots/${source.id}.txt`)])));

  // --- 1. Download. Only a page that passes the check counts. ---

  async function download(source) {
    let problem;
    for (const wait of [0, ...RETRY_WAITS]) {
      if (wait) await sleep(wait);
      try {
        const response = await fetch(source.url, { headers: { 'user-agent': USER_AGENT, 'accept-language': 'en' }, signal: AbortSignal.timeout(TIMEOUT) });
        const text = await response.text();
        const problems = checkPage(source, { status: response.status, text });
        if (!problems.length) return { clean: cleanPage(source, text) };
        problem = problems.join('; ');
      } catch (error) {
        problem = `download failed: ${error.cause?.code ?? error.message}`;
      }
    }
    return { problem };
  }
  // Snapshots end with a newline in the file, but not in memory. A Windows checkout can have CRLF.
  const saved = (source) => snapshots[source.id]?.replace(/\r\n/g, '\n').replace(/\n$/, '');
  const results = new Map(await Promise.all(sources.map(async (source) => [source.id, await download(source)])));

  // --- 2. Confirm: download every changed page once more after a short wait. ---

  const changedSources = sources.filter((source) => {
    const { clean } = results.get(source.id);
    return clean !== undefined && snapshots[source.id] !== null && clean !== saved(source);
  });
  if (changedSources.length) {
    await sleep(CONFIRM_WAIT);
    await Promise.all(changedSources.map(async (source) => {
      const again = await download(source);
      if (again.problem) results.set(source.id, again);
      else if (again.clean !== results.get(source.id).clean) results.set(source.id, { problem: 'two downloads gave different text, so the change is not confirmed' });
    }));
  }
  const good = (source) => results.get(source.id).clean !== undefined;

  // --- 3. Explain the changes. ---

  const objectiveTexts = {};
  for (const source of sources.filter((entry) => entry.type === 'domain')) {
    for (const task of parseTasks(saved(source) ?? results.get(source.id).clean ?? '')) {
      idsOfTask({ syllabus, objectiveMap: savedMap }, task.id, task.objectives.length).forEach((id, index) => { if (id) objectiveTexts[id] = task.objectives[index]; });
    }
  }
  const context = { syllabus, objectiveMap: savedMap, objectiveTexts };
  let updates = changedSources.filter(good).map((source) => ({ source, changes: comparePage(source, saved(source), results.get(source.id).clean, context) }))
    // A blog snapshot also changes when an old post leaves the feed. That is not news.
    .filter((update) => update.changes.length);
  const published = updates.flatMap((update) => update.changes).map((change) => change.published).filter(Boolean).at(-1);
  updates = updates.map((update) => {
    const level = highest(update.changes);
    return { ...update, level, effectiveDate: update.source.main && level !== 'low' ? monthLater(published ?? today) : null };
  });

  // --- 4. Tell the owner first. Nothing about a change is saved before that worked. ---

  const notes = [];
  let exitCode = 0;
  let issueUrl = null;
  const fingerprint = ({ source }) => `<!-- exam-monitor:${source.id}:${createHash('sha256').update(`${saved(source)}\n=>\n${results.get(source.id).clean}`).digest('hex').slice(0, 16)} -->`;

  async function report() {
    await github.ensureLabel('exam-update');
    const open = (await github.openIssues('exam-update')).filter((issue) => issue.texts[0].includes('<!-- exam-monitor:'));
    // An earlier run may have told the owner, and then failed to save its files.
    const told = (update) => open.find((issue) => issue.texts.some((text) => text.includes(fingerprint(update))));
    const news = updates.filter((update) => !told(update));
    if (!news.length) return told(updates[0]).url;
    const body = updateBody(news, news.map(fingerprint));
    if (!open.length) return (await github.createIssue({ title: issueTitle(news), body, label: 'exam-update' })).url;
    const [issue] = open;
    await github.comment(issue.number, body);
    const title = raisedTitle(issue.title, news);
    if (title) await github.retitle(issue.number, title);
    return issue.url;
  }
  let accepted = updates;
  if (updates.length && !dryRun) {
    try {
      issueUrl = await report();
      notes.push(`Issue: ${issueUrl}`);
    } catch (error) {
      exitCode = 1;
      accepted = [];
      notes.push(`**The issue could not be saved, so the change is not saved either.** The next run finds it again. ${error.message}`);
    }
  }
  const waiting = new Set(updates.filter((update) => !accepted.includes(update)).map((update) => update.source.id));

  // --- 5. Status of every page, and the alarm for a page that stays broken. ---

  const rows = sources.map((source) => {
    const old = status.sources.find((row) => row.id === source.id);
    const base = { id: source.id, title: source.title, url: source.url, page: source.page, main: source.main };
    if (good(source)) return { ...base, lastSuccess: time, failedRuns: 0 };
    return {
      ...base, lastSuccess: old?.lastSuccess ?? null, failedRuns: (old?.failedRuns ?? 0) + 1, lastError: results.get(source.id).problem,
      ...(old?.brokenIssueUrl && { brokenIssueUrl: old.brokenIssueUrl }),
    };
  });
  const broken = rows.filter((row) => row.main && row.failedRuns >= BROKEN_AFTER && !row.brokenIssueUrl);
  if (broken.length && !dryRun) {
    try {
      const marker = '<!-- exam-monitor-broken -->';
      const body = brokenBody(broken, marker);
      await github.ensureLabel('monitor-broken');
      let issue = (await github.openIssues('monitor-broken')).find((entry) => entry.texts[0].includes(marker));
      if (issue) await github.comment(issue.number, body);
      else issue = await github.createIssue({ title: 'The exam monitor cannot read an AWS page', body, label: 'monitor-broken' });
      for (const row of broken) row.brokenIssueUrl = issue.url;
      notes.push(`Broken pages reported: ${issue.url}`);
    } catch (error) {
      exitCode = 1;
      notes.push(`**The broken page could not be reported.** The next run tries again. ${error.message}`);
    }
  }

  // --- 6. Save. ---

  const writes = new Map();
  const put = (path, value) => writes.set(path, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`);
  const objectiveMap = { ...savedMap };
  for (const source of sources.filter((entry) => good(entry) && !waiting.has(entry.id))) {
    const { clean } = results.get(source.id);
    let text = clean;
    if (source.type === 'feed' && saved(source)) {
      // Remember posts that left the feed, so they are not news if they come back.
      const links = new Set(clean.split('\n').map((line) => line.split(' ')[0]));
      text = [clean, ...saved(source).split('\n').filter((line) => !links.has(line.split(' ')[0]))].filter(Boolean).slice(0, 200).join('\n');
    }
    if (snapshots[source.id] !== `${text}\n`) put(`monitor/snapshots/${source.id}.txt`, `${text}\n`);
    if (source.type !== 'domain') continue;
    const before = parseTasks(saved(source) ?? clean);
    for (const task of parseTasks(clean)) {
      const old = before.find((entry) => entry.id === task.id);
      if (old) {
        const ids = idsOfTask({ syllabus, objectiveMap: savedMap }, task.id, old.objectives.length);
        objectiveMap[task.id] = pairObjectives(old.objectives, task.objectives).map((index) => (index === -1 ? null : ids[index]));
      }
      objectiveMap[task.id] = idsOfTask({ syllabus, objectiveMap }, task.id, task.objectives.length);
    }
  }
  if (JSON.stringify(objectiveMap) !== JSON.stringify(savedMap)) put('monitor/objective-map.json', objectiveMap);

  if (accepted.length) {
    const changelog = await json('site/data/changelog.json');
    const flags = await json('site/data/review-flags.json');
    const numbers = changelog.entries.filter((entry) => entry.id.startsWith(`CHG-${today}-`)).map((entry) => Number(entry.id.slice(-2)));
    let number = Math.max(0, ...numbers);
    const known = new Set(syllabus.domains.flatMap((domain) => domain.tasks).flatMap((task) => task.objectives).map((objective) => objective.id));
    const entries = accepted.map(({ source, changes, level, effectiveDate }) => {
      number += 1;
      const id = `CHG-${today}-${String(number).padStart(2, '0')}`;
      const serious = changes.filter((change) => change.level !== 'low');
      for (const objectiveId of new Set(serious.flatMap((change) => change.objectiveIds).filter((entry) => known.has(entry)))) {
        const reason = serious.find((change) => change.objectiveIds.includes(objectiveId)).title;
        flags.flags.push({ objectiveId, reason, changeId: id, flaggedAt: today });
      }
      return {
        id, date: today, kind: 'exam', level,
        title: `${source.title}: ${changes[0].title}${changes.length > 1 ? ` (and ${changes.length - 1} more)` : ''}`,
        summary: changes.slice(0, 10).map((change) => sentence(change.title)).join(' ') + (changes.length > 10 ? ` And ${changes.length - 10} more. See the issue.` : ''),
        objectiveIds: [...new Set(changes.flatMap((change) => change.objectiveIds))].filter((entry) => known.has(entry)),
        sourceUrl: source.page, issueUrl, effectiveDate,
      };
    });
    const at = changelog.entries.findIndex((entry) => entry.date <= today);
    changelog.entries.splice(at === -1 ? changelog.entries.length : at, 0, ...entries.reverse());
    put('site/data/changelog.json', changelog);
    put('site/data/review-flags.json', flags);
  }

  const revisions = sources.find((source) => source.type === 'revisions');
  const newest = good(revisions) && !waiting.has(revisions.id) ? parseVersions(results.get(revisions.id).clean).at(-1) : null;
  const allMain = sources.every((source) => !source.main || (good(source) && !waiting.has(source.id)));
  put('site/data/monitor-status.json', {
    ...status,
    guideVersion: newest?.version ?? status.guideVersion,
    guidePublished: newest?.published ?? status.guidePublished,
    lastRun: time,
    lastSuccess: allMain ? time : status.lastSuccess,
    sources: rows,
  });
  if (newest && newest.version !== syllabus.guideVersion) notes.push(`**AWS is on guide version ${newest.version}. The site follows ${syllabus.guideVersion}.**`);

  const cleanOf = (id) => results.get(id)?.clean;
  const pages = { guide: cleanOf('guide'), domains: sources.filter((source) => source.type === 'domain').map((source) => cleanOf(source.id)), inScope: cleanOf('in-scope') };
  const differences = siteDifferences(pages, { syllabus, objectiveMap: savedMap });
  if (differences.length) notes.push(`**AWS is different from the site:** ${differences.join('; ')}.`);
  const gaps = mapGaps(objectiveMap);
  if (gaps.length) notes.push(`**\`monitor/objective-map.json\` has no objective for ${gaps.join('; ')}.** Fill it by hand when you update the site.`);

  if (!dryRun) {
    for (const [path, text] of writes) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), text);
    }
  }
  const baselines = sources.filter((source) => good(source) && snapshots[source.id] === null).map((source) => source.title);
  const text = runReport({ rows, updates, baselines, dryRun, read: whatWasRead(pages), notes });
  log(text);
  return { exitCode, report: text, failed: rows.filter((row) => row.failedRuns > 0) };
}
