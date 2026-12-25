// Turns a downloaded page into clean text, checks that it is the real page, and
// reads its parts. Pure functions: no network and no files.

/** Text that makes a line on an extra page interesting. */
const ABOUT_EXAM = /\bAI Practitioner\b|\bAIF-?C\d\d\b/i;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
const decode = (text) => text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
  if (name) return NAMED[name.toLowerCase()] ?? all;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});
const squeeze = (line) => line.replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').trim();

function markdownLines(text) {
  const lines = [];
  let inTopics = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = squeeze(decode(raw
      .replace(/<a\b[^>]*>|<\/a>|<!--.*?-->/gi, '')
      .replace(/!?\[([^\]]*)\]\((?:[^()\s]|\([^)]*\))*\)/g, '$1')))
      .replace(/^[*+-] /, '- ')
      .replace(/\\([\\`*_{}[\]()#+.!&|-])/g, '$1');
    if (!line) continue;
    // The list of topics repeats the headings below it.
    if (/^\*\*Topics\*\*$/.test(line)) { inTopics = true; continue; }
    if (inTopics && line.startsWith('- ')) continue;
    inTopics = false;
    lines.push(line);
  }
  return lines;
}

function htmlLines(html) {
  return decode(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?(?:p|div|li|ul|ol|h\d|tr|td|th|table|section|article|header|footer|title|option|button|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ''))
    .split('\n').map(squeeze).filter(Boolean);
}

/** One line for each post about this exam: "<link> <title>: <sentences that mention it>". */
function feedLines(xml) {
  const part = (item, tag) => (item.match(new RegExp(`<${tag}(?: [^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'));
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const title = squeeze(decode(decode(part(item, 'title'))));
    const text = [title, ...['description', 'content:encoded'].flatMap((tag) => htmlLines(decode(part(item, tag))))];
    const about = [...new Set(text.flatMap((line) => line.split(/(?<=[.!?])\s+/)).filter((sentence) => ABOUT_EXAM.test(sentence)))];
    return about.length ? [`${squeeze(part(item, 'link'))} ${title}: ${about.join(' ')}`] : [];
  });
}

/** Downloaded text -> the clean text that is saved and compared. Extra pages keep only lines about this exam. */
export function cleanPage(source, text) {
  if (source.type === 'feed') return feedLines(text).join('\n');
  if (source.type === 'html') return [...new Set(htmlLines(text).filter((line) => ABOUT_EXAM.test(line)))].join('\n');
  return markdownLines(text).join('\n');
}

export const linesOf = (clean) => clean.split('\n').filter(Boolean);
export const isBullet = (line) => line.startsWith('- ');

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
function toDay(text) {
  const [, month, day, year] = text.match(/^([A-Za-z]+) (\d{1,2}), (\d{4})$/) ?? [];
  const index = MONTHS.indexOf(month?.toLowerCase());
  return index < 0 ? null : `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}
const byVersion = (a, b) => {
  const [x, y] = [a, b].map((row) => row.version.split('.').map(Number));
  return (x[0] - y[0]) || ((x[1] ?? 0) - (y[1] ?? 0)) || ((x[2] ?? 0) - (y[2] ?? 0));
};

/** Revisions page -> versions, oldest first: [{ version, date, published, line }]. */
export const parseVersions = (clean) => linesOf(clean).flatMap((line) => {
  const [, version, date] = line.match(/^\|\s*(\d+(?:\.\d+)+)\s*\|\s*([^|]+?)\s*\|/) ?? [];
  return version ? [{ version, date, published: toDay(date), line }] : [];
}).sort(byVersion);

/** Domain page -> [{ id: '1.1', line, objectives: [text] }]. */
export function parseTasks(clean) {
  const tasks = [];
  let task = null;
  for (const line of linesOf(clean)) {
    const [, id] = line.match(/^#+ Task Statement (\d+\.\d+)\b/) ?? [];
    if (id) tasks.push(task = { id, line, objectives: [] });
    else if (line.startsWith('#')) task = null;
    else if (task && isBullet(line)) task.objectives.push(line.slice(2));
  }
  return tasks;
}

/** Page with lists under headings -> [{ name, group, line }]. */
export function parseLists(clean) {
  let group = '';
  return linesOf(clean).flatMap((line) => {
    if (line.startsWith('#')) group = line.replace(/^#+ /, '');
    return isBullet(line) ? [{ name: line.slice(2), group, line }] : [];
  });
}

/** Exam facts on the main guide page -> Map(name -> { value, lines }). */
export function parseFacts(clean) {
  const facts = new Map();
  const lines = linesOf(clean);
  const add = (name, value, line) => { if (value && !facts.has(name)) facts.set(name, { value, lines: [line] }); };
  for (const line of lines) {
    if (line.startsWith('# ')) add('exam code', line.match(/\bAIF-C\d+\b/)?.[0], line);
    const domain = line.match(/Content Domain (\d+): (.+?) \((\d+)%/);
    if (domain) {
      add(`weighting of domain ${domain[1]}`, `${domain[3]}%`, line);
      add(`title of domain ${domain[1]}`, domain[2], line);
    }
    add('number of scored questions', line.match(/includes (\d+) (?:scored )?questions that affect/)?.[1], line);
    add('number of unscored questions', line.match(/includes (\d+) unscored/)?.[1], line);
    add('pass mark', line.match(/passing score is ([\d,]+)/)?.[1], line);
    add('score scale', line.match(/scaled score of ([\d,]+ ?[–-] ?[\d,]+)/)?.[1], line);
  }
  const format = parseLists(clean).filter((item) => /^(Response|Question) types$/i.test(item.group)).map((item) => item.line);
  if (format.length) facts.set('exam format', { value: format.join('\n'), lines: format });
  return facts;
}

const readable = {
  revisions: (clean) => parseVersions(clean).some((row) => row.published),
  guide: (clean) => [...parseFacts(clean).keys()].some((name) => name.startsWith('weighting')),
  domain: (clean) => { const tasks = parseTasks(clean); return tasks.length > 0 && tasks.every((task) => task.objectives.length > 0); },
  services: (clean) => parseLists(clean).length >= 4,
};

/**
 * Is this the real page? Returns the problems, empty when all is well. An error
 * page or an empty page must never look like a change, or like "no change".
 */
export function checkPage(source, { status, text }) {
  if (status !== 200) return [`status ${status} instead of 200`];
  if (!text.trim()) return ['the page is empty'];
  const problems = [];
  const isMarkdown = !['html', 'feed'].includes(source.type);
  if (isMarkdown && /^\s*<(?:!doctype|html|\?xml)/i.test(text)) problems.push('got an HTML page, probably an error page');
  if (text.length < source.minLength) problems.push(`too short: ${text.length} characters, expected at least ${source.minLength}`);
  const missing = source.expect.filter((words) => !text.includes(words));
  if (missing.length) problems.push(`expected words are missing: ${missing.join(', ')}`);
  if (!problems.length && isMarkdown && !readable[source.type](cleanPage(source, text))) problems.push('the main list could not be read, so the page layout may have changed');
  return problems;
}
