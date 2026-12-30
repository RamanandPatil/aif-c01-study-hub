# MATCH-CLF: same features as the CLF-C02 Study Hub

Last updated: 2026-12-30

The site owner wants both study hubs to be identical in features, behavior and look. Only the content differs. This package compared the two repos file by file and closed the differences on this side. Nothing was changed in the CLF-C02 repo.

## Done

| Part | Result |
|---|---|
| Shared code | Pages, styles and helpers follow the CLF-C02 version, adapted to 5 domains and 69 objectives |
| First-time score | Quiz results and Progress keep first answers and repeats apart |
| "On track" | Progress shows three levels: Learning, On track, Ready to book |
| Plan | Comparisons, a weekly mixed quiz, a domain test after each domain. Mocks 5 and 6 are a reserve |
| Domain tests | Page `#/domain-tests` and 5 files with 20 new questions each |
| Official AWS tests | Question set after the last lesson, pretest before the last mock, practice exam after it |
| Saved progress | Version 8. Older progress and backups are upgraded |
| Tests | Same browser tests as the CLF-C02 hub, and a workflow that opens the site in Safari and Firefox on each pull request |

## Decisions: what stays different, and why

| This hub | CLF-C02 hub | Reason |
|---|---|---|
| Domain rule for "Ready to book": 85% over the last 3 mocks together | 85% in each of the 3 mocks | Chosen by the site owner. Domains 4 and 5 have only 9 questions in a mock |
| Review time in the plan: 30% daily and 10% mixed quiz | 20% and 10% | Chosen by the site owner: 40% |
| Storage names start with `aifc01` | `clfc02` | Both sites share one browser storage |
| Import can combine two devices | Replace only | Dropping it would lose data |
| Damaged progress is locked and repaired, stricter checks of backups | Simpler | Data safety |
| A damaged place in a running mock is repaired | The page crashes | Bug fix |
| Names of the mock buttons match the visible text | They do not | Voice control |

## Changed to match: the owner should confirm

The official AWS practice exam is now after the last mock, as in the CLF-C02 hub. Before, the owner had chosen after mock 2.

## Removed to match

The "Slow" filter in mock reports, "rushed" and "never opened" counts, the chart and trend of mini-mocks, the report by task with trust levels, and the total of "Before and now". No saved answer is lost.

These parts of `CONFIDENCE.md` and `PRETESTS.md` are replaced by this file.

## Checks

- All 100 domain-test questions were solved again with the answers hidden: 100 of 100 matched. The same author wrote and solved them, so a second reader can still find a weak option.
- New facts were checked on AWS pages on 30 December 2026.
- About 1 in 3 correct options is the longest one. The aim is about 1 in 4.

## Not verified

- A real phone. Safari and Firefox run on GitHub, on each pull request.

## Requests

Rules, decided by the site owner on 2026-12-30 for both hubs: 85% in each domain over the last 3 mocks together, and 40% review time in the plan (30% daily, 10% mixed quiz). This hub already has them. The CLF-C02 hub must change its two rules.

For the CLF-C02 hub, to make it match: combine two devices on import, the lock and repair of damaged progress, stricter backup checks, the repair of a damaged place in a running mock, a limit of 5 years for plan dates (a year such as 9999 can freeze its page), matching button names, steps of Today that survive midnight, the stricter content security policy, the notice when the browser cannot save, the monthly link check, the browser tests in the Validate workflow.
