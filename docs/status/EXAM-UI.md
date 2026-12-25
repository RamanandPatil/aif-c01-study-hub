# EXAM-UI: status

Last updated: 2026-12-26

## Done

- Mock exam page: list, start page, exam with a 90-minute clock, navigator, flags, submit check, report, and links to old reports.
- Progress page: readiness gate, mastery map with what each objective still needs, scores over time, mock history, streak, "Copy progress for Claude".
- `scoring.js`: clock, answer state, first guess at the reason for a mistake. `readiness.js`: every open point of each gate (`missing`).
- Tests: `tests/exam/exam.test.mjs` runs with `npm test`. `node tests/exam/browser.mjs [folder]` takes a full 65-question mock in a real browser (needs Playwright). Both use a test mock from `tests/exam/fixture.mjs`.

## Next

Nothing in this package. The real mocks come from MOCKS-A and MOCKS-B. A mock can start when its file has `"complete": true`.

## Decisions

| Decision | Reason |
|---|---|
| The clock runs from the saved start time, also while the page is closed | A counter stops when a phone locks. The real exam does not pause either |
| An exam that ran out while the page was closed ends at 90 minutes. It is marked when I next open Mock exam or Progress | A static site cannot run in the background |
| A running mock cannot be cancelled, only submitted | Otherwise I could see the questions and still get a "first" attempt |
| No domain, objective, "Verify" badge or confidence question during the exam | It must feel like the real exam. The report shows the badge |
| The site guesses the reason of each mistake, and I can correct it | Only I know if I misread a question. Too few or too many options: misread. Two service names, or a comparison question: confused. The rest: knowledge gap |
| Repeats are saved in the history and in Mistakes, but do not count for the mock gates | The spec counts first attempts only |
| "I have read this" for an exam change is on the Progress page | The gate needs it, and no other page had it |
| The gate uses the target date from `goalOf()` | The same date as the plan |

## Requests

1. ENGINE (Today): show a running mock with a link, because its clock keeps going. `runningAttempt(progress)` in `mock.js` finds it.
2. MONITOR (Updates): add the "I have read this" button there too. Save the change ID in `progress.readChanges`.

## Facts not verified

None. This package adds no AWS facts beyond those in the spec.
