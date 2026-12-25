# MONITOR: status

Last updated: 2026-12-25

## Done

- `scripts/check-exam-updates.mjs` and `monitor/lib/`: the checker, with `--dry-run`.
- `monitor/sources.json`: 9 main pages and 3 extra pages.
- `.github/workflows/exam-monitor.yml`: Monday, Wednesday, Friday at 09:13 India time, and by hand.
- Updates page: guide version, last check, warnings, objectives to check again, changes, pages checked.
- Tests in `tests/monitor/`, with sample pages that copy the structure of the AWS pages in our own words.

## Next

- After the merge: run the workflow once by hand (steps below). No snapshots exist before that.

## First run on GitHub

1. Open **Actions > Exam monitor > Run workflow**. Keep "Only show the results" off. Choose **Run workflow**.
2. The run turns green in about one minute. Its summary says "12 of 12 pages checked" and "First snapshot of: ...". No issue is opened.
3. A commit "Exam monitor: save the check of ..." appears on `main`, with 12 files in `monitor/snapshots/`.
4. A **Deploy** run starts by itself. When it is green, the Updates page shows the time of the check, and the warning is gone.
5. Run it a second time. The summary says "No changes found".

If a page shows FAILED, nothing breaks. The table says why.

## Decisions

| Decision | Reason |
|---|---|
| Objective IDs are saved in `monitor/objective-map.json` | AWS has no IDs, only an order. Without the map, one added objective would give every later objective the wrong ID |
| A new objective has `null` in that map until `syllabus.json` is updated | The site has no ID for it yet. The next run after the update fills it in |
| A change in capitals or punctuation only is Low | It changes nothing to study |
| Any new mention of this exam on "coming soon" is High | AWS announces new exam versions there |
| One open `exam-update` issue collects all changes. Later ones are comments | The spec asks for no duplicates. The title is raised when a more important change arrives |
| Low changes set no "Verify" badge | The badge would lose its meaning |
| If the issue cannot be saved, the run fails (red) and keeps the old snapshot | Nobody was told, so the next run must find it again |
| A failed page does not turn the run red | GitHub would send a mail for every short outage. After 3 runs a `monitor-broken` issue opens |
| Old posts stay in the blog snapshot, up to 200 | A post that comes back is not news |
| Fields added to `monitor-status.json` sources: `title`, `page`, `main`, `lastError`, `brokenIssueUrl` | The Updates page and the alarm need them. The schema allows it |

## For `check-updates` (Layer 2)

- Update `syllabus.json` in page order, then remove the entries from `review-flags.json`. The map repairs itself.
- Do not edit `monitor/snapshots/`.

## Requests

- `docs/CONTENT_SCHEMA.md`: list the added `monitor-status.json` fields. Not urgent.

## Facts not verified

- Not tested: the script itself against AWS, because this session blocks AWS for scripts. The first run on GitHub proves it.
- Not tested: whether AWS accepts requests from GitHub servers.
