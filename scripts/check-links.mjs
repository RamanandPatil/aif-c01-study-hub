// npm run links. Opens every outside link of the site and lists the ones that do not work.
// On GitHub it also opens an issue for dead links. The workflow link-check.yml runs it monthly.

import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createGitHub } from '../monitor/lib/github.mjs';
import { checkLinks } from './lib/links.mjs';

const root = fileURLToPath(new URL('../site/', import.meta.url));
const texts = {}; // js/core has only examples and parts of links
for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(json|js|html)$/.test(entry.name)) continue;
  const path = join(entry.parentPath, entry.name);
  const name = relative(root, path).replaceAll('\\', '/');
  if (!name.startsWith('js/core/')) texts[name] = await readFile(path, 'utf8');
}
const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_STEP_SUMMARY: summary } = process.env;
const github = repo && token ? createGitHub({ fetch, repo, token, assignee: repo.split('/')[0] }) : null;
const { exitCode, report } = await checkLinks({ texts, fetch, sleep, github });
console.log(report);
if (summary) await appendFile(summary, `${report}\n`);
process.exitCode = exitCode;
