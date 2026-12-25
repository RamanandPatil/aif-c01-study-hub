// npm run monitor. Checks the official AWS exam pages for changes and tells the
// owner with a GitHub issue. See docs/SPEC.md, "EXAM UPDATE MONITOR".
//
//   npm run monitor -- --dry-run    show the results and change nothing
//
// The workflow exam-monitor.yml runs it three times a week and commits the result.

import { appendFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createGitHub } from '../monitor/lib/github.mjs';
import { runMonitor } from '../monitor/lib/run.mjs';

const unknown = process.argv.slice(2).filter((argument) => argument !== '--dry-run');
if (unknown.length) {
  console.error(`Unknown option: ${unknown.join(' ')}. The only option is --dry-run.`);
  process.exit(2);
}
const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_STEP_SUMMARY: summary, GITHUB_ACTIONS: onGitHub } = process.env;
const missing = async () => { throw new Error('GITHUB_REPOSITORY and GITHUB_TOKEN are not set. Use --dry-run on your own computer.'); };
const github = repo && token
  ? createGitHub({ fetch, repo, token, assignee: repo.split('/')[0] })
  : { ensureLabel: missing };

const { exitCode, report, failed } = await runMonitor({
  root: fileURLToPath(new URL('..', import.meta.url)),
  fetch, github, sleep, now: () => new Date(), dryRun: process.argv.includes('--dry-run'), log: console.log,
});
if (summary) await appendFile(summary, `${report}\n`);
if (onGitHub) for (const row of failed) console.log(`::warning title=Page not checked::${row.title}: ${row.lastError}`);
process.exitCode = exitCode;
