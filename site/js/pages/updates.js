// Exam guide version, the last AWS check, detected changes and what to check again.
import { loadChangelog, loadMonitorStatus, loadReviewFlags, loadSyllabus } from '../core/data.js';
import { store } from '../core/store.js';
import { h, icon, notice, pageHeader, verifyBadge } from '../core/ui.js';
import { save } from './quiz.js';

const DAY = 86_400_000;
const STALE_DAYS = 7;
const SHOWN_AT_FIRST = 20;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** '2 days ago'. For timestamps in the past. */
export function ago(time, now = new Date()) {
  const passed = now - new Date(time);
  if (passed >= DAY) return `${plural(Math.floor(passed / DAY), 'day')} ago`;
  const hours = Math.floor(passed / 3_600_000);
  return hours < 1 ? 'less than an hour ago' : `${plural(hours, 'hour')} ago`;
}

/** What the learner must know about the check itself: [{ kind, text }], empty when all is well. */
export function monitorHealth(status, siteVersion, now = new Date()) {
  const messages = [];
  if (!status.lastSuccess) {
    messages.push({ kind: 'warning', text: status.lastRun
      ? 'The automatic check ran, but it could not read every AWS exam page yet. Look at the official exam guide yourself.'
      : 'The automatic check has not run yet, so changes at AWS are not noticed. Start it on GitHub: Actions, Exam monitor, Run workflow.' });
  } else if (now - new Date(status.lastSuccess) > STALE_DAYS * DAY) {
    messages.push({ kind: 'warning', text: `The last successful check was ${ago(status.lastSuccess, now)}, and it should run three times a week. After ${STALE_DAYS} days this site may miss a change. Open the Exam monitor on GitHub, under Actions.` });
  }
  if (status.guideVersion !== siteVersion) {
    messages.push({ kind: 'warning', text: `AWS published exam guide version ${status.guideVersion}. This site still follows version ${siteVersion}. Type check-updates in your Claude project.` });
  }
  return messages;
}

const showDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const showTime = (time) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const external = (href, text) => h('a', { href, rel: 'noopener' }, text);
const objectiveLink = (id) => h('a', { class: 'chip', href: `#/learn/${id}`, 'aria-label': `Open lesson ${id}` }, id);

/** Remembers that the learner read a change. The readiness gate asks for it. */
export const markRead = (id) => save((progress) => { if (!progress.readChanges.includes(id)) progress.readChanges.push(id); });

/** "I have read this", or the mark that it was read. */
function readState(entry) {
  const done = () => h('p', { class: 'change-read', tabindex: '-1' }, icon('check'), 'You have read this');
  if (store.get().readChanges.includes(entry.id)) return done();
  const button = h('button', {
    type: 'button', class: 'button button-quiet', 'aria-label': `I have read this: ${entry.title}`,
    onclick() {
      markRead(entry.id);
      const mark = done();
      button.replaceWith(mark);
      mark.focus();
    },
  }, 'I have read this');
  return button;
}

const LEVELS = {
  high: ['alert', 'High'],
  medium: ['info', 'Medium'],
  low: ['info', 'Low'],
};

function changeItem(entry) {
  const [symbol, label] = LEVELS[entry.level];
  return h('li', { class: 'change' },
    h('p', { class: 'change-meta' },
      entry.kind === 'exam'
        ? h('span', { class: `badge level-${entry.level}` }, icon(symbol), `${label} importance`)
        : h('span', { class: 'badge' }, 'Site content'),
      h('time', { datetime: entry.date }, showDay(entry.date))),
    h('h3', {}, entry.title),
    h('p', {}, entry.summary),
    entry.effectiveDate && h('p', {}, `Expected in the exam from about ${showDay(entry.effectiveDate)}. This is an estimate.`),
    entry.objectiveIds.length > 0 && h('div', { class: 'chips' }, h('span', {}, 'Affected objectives:'), entry.objectiveIds.map(objectiveLink)),
    h('p', { class: 'change-links' },
      external(entry.sourceUrl, 'AWS page'),
      entry.issueUrl && external(entry.issueUrl, 'GitHub issue')),
    entry.kind === 'exam' && readState(entry));
}

function changeList(entries) {
  if (!entries.length) return h('p', {}, 'No changes found so far.');
  const list = h('ul', { class: 'changes' }, entries.slice(0, SHOWN_AT_FIRST).map(changeItem));
  const rest = entries.slice(SHOWN_AT_FIRST);
  const more = rest.length > 0 && h('button', {
    class: 'button button-quiet', type: 'button',
    onclick: () => {
      const items = rest.map(changeItem);
      list.append(...items);
      more.remove();
      items[0].tabIndex = -1;
      items[0].focus();
    },
  }, `Show ${plural(rest.length, 'older change')}`);
  return [list, more];
}

function sourceItem(source) {
  const ok = source.failedRuns === 0;
  return h('li', { class: ok ? 'source-ok' : 'source-failed' },
    icon(ok ? 'check' : 'cross'),
    h('div', {},
      h('p', {}, external(source.page ?? source.url, source.title ?? source.id)),
      h('p', {}, ok ? 'Read in the last run'
        : `Could not be read in the last ${plural(source.failedRuns, 'run')}. ${source.lastSuccess ? `Last read ${showTime(source.lastSuccess)}.` : 'Never read so far.'}`)));
}

export async function render(root, { page }) {
  const [status, changelog, { flags }, syllabus] = await Promise.all([loadMonitorStatus(), loadChangelog(), loadReviewFlags(), loadSyllabus()]);
  const objectives = new Map(syllabus.domains.flatMap((d) => d.tasks).flatMap((t) => t.objectives).map((o) => [o.id, o]));
  const flagged = [...new Set(flags.map((flag) => flag.objectiveId))];
  const failed = status.sources.filter((source) => source.failedRuns > 0).length;
  const fact = (name, ...value) => h('div', {}, h('dt', {}, name), h('dd', {}, ...value));

  root.append(
    pageHeader(page.title, page.about),
    ...monitorHealth(status, syllabus.guideVersion).map(({ kind, text }) => notice(kind, text)),
    h('dl', { class: 'facts' },
      fact('This site follows', `Exam guide version ${syllabus.guideVersion}, published ${showDay(syllabus.guidePublished)}`),
      fact('Newest version seen at AWS', status.lastSuccess ? `Version ${status.guideVersion}, published ${showDay(status.guidePublished)}` : 'Not checked yet'),
      fact('Last successful check', status.lastSuccess ? h('time', { datetime: status.lastSuccess }, `${showTime(status.lastSuccess)} (${ago(status.lastSuccess)})`) : 'None yet'),
      status.lastRun && status.lastRun !== status.lastSuccess && fact('Last run', h('time', { datetime: status.lastRun }, `${showTime(status.lastRun)}, not successful`))),

    h('section', { 'aria-labelledby': 'updates-verify' },
      h('h2', { id: 'updates-verify' }, 'Objectives to check again'),
      flagged.length
        ? [h('p', {}, 'AWS changed something about these. Until the site is updated, compare the lesson with the exam guide.'),
          h('ul', { class: 'flags' }, flagged.map((id) => h('li', {},
            h('a', { href: `#/learn/${id}` }, `${id} ${objectives.get(id)?.title ?? ''}`),
            verifyBadge({ objectiveIds: [id] }, flags),
            flags.filter((flag) => flag.objectiveId === id).map((flag) => h('p', {}, `${showDay(flag.flaggedAt)}: ${flag.reason}`)))))]
        : h('p', {}, 'None. No open exam change touches an objective.')),

    h('section', { 'aria-labelledby': 'updates-changes' },
      h('h2', { id: 'updates-changes' }, 'Changes, newest first'),
      changeList(changelog.entries)),

    h('section', { 'aria-labelledby': 'updates-sources' },
      h('h2', { id: 'updates-sources' }, 'AWS pages that are checked'),
      status.sources.length
        ? h('details', { open: failed > 0 },
          h('summary', {}, failed ? `${failed} of ${plural(status.sources.length, 'page')} could not be read` : `All ${plural(status.sources.length, 'page')} were read in the last run`),
          h('ul', { class: 'sources' }, status.sources.map(sourceItem)))
        : h('p', {}, 'The list appears after the first check.')),
  );
}
