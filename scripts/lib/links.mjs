// The link check: finds the outside links of the site, opens each one and tells the owner about
// dead ones. The network and GitHub come in as arguments, so tests can replace them.

const LABEL = 'dead-link';
const MARKER = '<!-- link-check -->';
const RETRY_WAITS = [0, 5_000, 20_000];
const AT_ONCE = 6;
/** When more links than this share cannot be opened, the check itself does not work. */
const TOO_MANY = 0.25;

/** @param texts { [file]: text } @returns Map(link -> [file]) */
export function findLinks(texts) {
  const found = new Map();
  for (const [file, text] of Object.entries(texts)) {
    for (const [match] of text.matchAll(/https:\/\/[^\s"'<>)`\]\\]+/g)) {
      const link = match.replace(/[.,;:*]+$/, '').split('#')[0];
      if (link.includes('${') || !URL.canParse(link)) continue; // built in the code
      found.set(link, new Set([...(found.get(link) ?? []), file]));
    }
  }
  return new Map([...found].sort(([a], [b]) => a.localeCompare(b)).map(([link, files]) => [link, [...files]]));
}

const place = (link) => { const { host, pathname } = new URL(link); return host.replace(/^www\./, '') + pathname.replace(/\/(index\.html)?$/, ''); };

/** @returns {{link, kind: 'dead'|'unopened'|'moved'|'ok', detail}}. Only 404 and 410, seen in every try, mean dead. */
export async function openLink(link, { fetch, sleep }) {
  let result;
  for (const wait of RETRY_WAITS) {
    if (wait) await sleep(wait);
    try {
      const response = await fetch(link, { headers: { 'user-agent': 'aif-c01-study-hub-link-check', 'accept-language': 'en' }, signal: AbortSignal.timeout(30_000) });
      await response.body?.cancel();
      if (response.ok) return place(response.url || link) === place(link) ? { link, kind: 'ok', detail: '' } : { link, kind: 'moved', detail: `now ${response.url}` };
      const gone = [404, 410].includes(response.status) && result?.kind !== 'unopened';
      result = { link, kind: gone ? 'dead' : 'unopened', detail: `status ${response.status}` };
    } catch (error) {
      result = { link, kind: 'unopened', detail: error.cause?.code ?? error.name };
    }
  }
  return result;
}

const NAMES = { dead: 'Dead: the page is gone', unopened: 'Not opened: perhaps the site refuses scripts', moved: 'Moved: the link still works, but leads to another address' };
const section = (kind, results, links) => {
  const list = results.filter((result) => result.kind === kind);
  return list.length ? `## ${NAMES[kind]} (${list.length})\n\n${list.map(({ link, detail }) => `- ${link} (${detail}): ${links.get(link).join(', ')}`).join('\n')}` : null;
};

/** @returns {{exitCode, report}} */
export async function checkLinks({ texts, fetch, sleep, github = null }) {
  const links = findLinks(texts);
  const queue = [...links.keys()];
  const results = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) results.push(await openLink(queue.shift(), { fetch, sleep })); }));
  results.sort((a, b) => a.link.localeCompare(b.link));
  const count = (kind) => results.filter((result) => result.kind === kind).length;
  const lines = [`# Link check\n\n${links.size} links: ${count('ok')} work, ${count('moved')} moved, ${count('dead')} dead, ${count('unopened')} not opened.`,
    ...['dead', 'unopened', 'moved'].map((kind) => section(kind, results, links))].filter(Boolean);
  if (!links.size || count('unopened') > links.size * TOO_MANY) {
    lines.push('**Too few links could be opened, so this check is not reliable.** Nothing was reported. Run it again.');
    return { exitCode: 1, report: lines.join('\n\n') };
  }
  if (count('dead') && github) {
    const body = [`These pages do not exist any more. Open each link in a browser, then replace it with the current official page.`, section('dead', results, links),
      '**Next step:** type `fix dead links` in the Claude project. Close this issue when the links are replaced.', MARKER].join('\n\n').slice(0, 60_000);
    await github.ensureLabel(LABEL);
    const [open] = (await github.openIssues(LABEL)).filter((issue) => issue.texts[0].includes(MARKER));
    if (open) await github.comment(open.number, body);
    const issue = open ?? await github.createIssue({ title: `${count('dead')} outside ${count('dead') === 1 ? 'link does' : 'links do'} not work any more`, body, label: LABEL });
    lines.push(`Issue: ${issue.url}`);
  }
  return { exitCode: 0, report: lines.join('\n\n') };
}
