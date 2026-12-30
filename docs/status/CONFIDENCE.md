# CONFIDENCE: status

Last updated: 2026-12-30

> Partly replaced on 2026-12-30 by [MATCH-CLF.md](MATCH-CLF.md): the code files named here have new names.

Four features that show the learner what to trust and what still needs work. Ramanand chose them on 2026-12-30.

## Done

| Feature | Where | Code |
|---|---|---|
| 1. "Sure, but wrong" report: how often "Sure" was right, with the topics where it was wrong first | Progress | `core/insights.js` |
| 2. Before and now: the diagnostic next to today's score, for each domain and in total | Progress | `core/insights.js` |
| 3. Mini-mock: 20 practice questions in 28 minutes, with a report and a history | Mock exam, `#/mock/mini` | `core/mini.js`, `pages/mock.js` |
| 4. Pace: which questions of a mock or mini-mock took too long | Report, with a "Slow" filter in full mocks | `core/pace.js`, `pages/mock.js` |

"Copy progress for Claude" also has the new numbers.

Tests: `tests/insights/*.test.mjs` run with `npm test`. `node tests/insights/browser.mjs [folder]` runs all four in a real browser (needs Playwright).

## Saved progress: version 6

- New: `minis`, `miniInProgress`, and `times` (milliseconds for each question) in new attempts.
- Version 5 progress and old backups upgrade without a loss. A mock that runs during the upgrade goes on.
- Old attempts have no times, so their report says that the pace was not measured.
- A backup made after this change does not open in an older copy of the site. That copy asks for a reload.

## Decisions

| Decision | Reason |
|---|---|
| The report uses the last 30 answers in each task | A gap that was closed must leave the list |
| Under 5 "Sure" answers there is no verdict. 90% right is "You can trust it", below 80% is "Too sure" | One mistake in two answers says nothing. 90% is also the mock target |
| "Now" uses the first answer to each question only, and leaves out the check inside a lesson | A repeat tests the memory of the question. The diagnostic was also new. The check comes right after reading |
| "Now" needs 10 answers in a domain. A change under 10 points is "About the same" | The diagnostic has 3 to 5 questions for each domain, so small differences are chance |
| The mini-mock takes new practice questions first, then the ones seen longest ago, and says how many were seen before | It must be close to an exam, and the set is limited |
| It never goes to `mocks`. Its answers count like practice answers for mistakes, reviews and mastery | Only full first attempts count towards readiness |
| Only one exam can run at a time | Two clocks at once make no sense |
| Slow is more than 1.5 times the share of one question: 2:05 in a full mock | A longer question is normal. Twice the share would hide too much |
| Time counts only while the question is on the screen | A locked phone is not slow thinking. The exam clock itself still never stops |

## Not verified

- A real phone, Safari and Firefox.

## Requests

None. `docs/SPEC.md` describes the features under "Confidence features" (approved by Ramanand on 2026-12-30).
