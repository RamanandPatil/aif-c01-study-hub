# FINAL-PASS: issues found in the CLF-C02 hub, checked and fixed here

Last updated: 2026-12-31

The CLF-C02 hub fixed six problems in its PR 38, 39 and 40. Both hubs share their code, so each one was checked here first. The new tests failed before the fixes and pass after them.

| # | Problem | Here? | Fix |
|---|---|---|---|
| 1 | The plan asks for a 30-question quiz, and the Quiz page opened with 10 | Already fixed in PR 45 | None needed. Same behavior in both hubs |
| 2 | The limit of 20 new flashcards a day started again with each session | Yes: three sessions in one day gave 20 new cards each | The new cards of the day are saved in `newCards`, so all sessions of a day count together. Approved by the site owner on 2026-12-31 |
| 3 | "I passed one" on Progress did not move a calculated exam date | Yes | The tick, and removing it, calculates the date again |
| 4 | The menu link of the open page did nothing | Yes | It starts the page again. A quiz, diagnostic, domain test or mock keeps its answers |
| 5 | Text of 150% to 200% did not fit on a phone | Yes: Today, Learn, Progress, Compare, Final 48 hours, flashcard grades, the mock bar and report | Same styles as the CLF-C02 hub. The browser tests check every stop at 320 and 380 pixels with 150%, 175% and 200% text (`tests/large-text.mjs`) |
| 6 | Today said "See what is missing" when all checks had passed | Yes | It says "See the checks" |

## Saved progress: version 9

- New: `newCards`, `{ day, ids }`. It starts empty.
- Version 8 progress and older backups are upgraded when they are read. Nothing else in them changes.
- A backup made after this change does not open in an older copy of the site. That copy asks for a reload.
- Two devices: new cards of the same day are added together when a backup is combined.

## Requests

None.

## Not verified

- A real phone. Safari and Firefox run on GitHub, on each pull request.
