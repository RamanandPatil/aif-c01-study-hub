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
| Storage names start with `aifc01` | `clfc02` | Both sites share one browser storage |
| Saved progress is version 8 | Version 7 | Each site had its own steps. Both save the same things |
| AWS pages behind a glossary entry: all pages of the entry | Only the page of the service or about the term | Each rule fits the glossary of its site. The learner sees the same section |
| The monitor saves on `main` | On the branch `monitor-results` | Not visible for the learner |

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
- The two paid AWS tests were not taken. Their public pages were read on 30 December 2026: 65 questions in 90 minutes each.

## Final comparison, 2026-12-30

The CLF-C02 hub made its changes in its PR 32, so both rules (85% over the last 3 mocks together, 40% review time) are now the same. This check compared both hubs as they were on `main` and live.

| Check | Result |
|---|---|
| Code, file by file | Only content, exam names, counts and the points in the table above differ |
| Text of every page in both sites, new learner, phone light and desktop dark | Same menus, headings, labels, buttons and messages |
| Same again with a learner in the middle of the plan, phone | Same |
| Browser tests of both hubs: engine, exam, extras, flows, shell | Same checks, all passed in both |

Fixed here after the comparison:

- Each official AWS test links to its own page on AWS Skill Builder. Before, all three opened one category page.
- The monitor names every place where AWS and the site differ, and what it read.
- The monitor finds short service names, such as "Comprehend", when it looks for lessons to check.
- `npm run validate` refuses content that names the CLF-C02 exam.
- The Deploy and Validate workflows no longer keep the GitHub token after the checkout.

## Requests

For the CLF-C02 hub. None of them changes what a learner sees.

- `README.md`: the steps for a learner miss the calculated target date and the domain tests, and the counts are old.
- `CLAUDE.md`: the ID examples miss `T1-Q01`.
- `monitor/lib/github.mjs`: trust only issues and comments of the owner and of the monitor, as here. Today a comment of any collaborator or bot counts.
- `monitor/lib/site.mjs`: accept a short name for a service, such as "Amazon ECS", as here.
