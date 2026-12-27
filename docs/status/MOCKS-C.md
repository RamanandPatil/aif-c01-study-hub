# MOCKS-C: status

Last updated: 2026-12-27

Mock exams 5 and 6. Reason: the readiness check looks at the last 3 first attempts, and with 4 mocks one weak result could block "Ready to book".

## Done

`mock-5.json` and `mock-6.json` are `"complete": true`, and the site lists them.

| | Mock 5 | Mock 6 | Minimum |
|---|---|---|---|
| Questions | 65 | 65 | 65 each |
| Domains 1 to 5 | 13, 16, 18, 9, 9 | 13, 16, 18, 9, 9 | 13, 16, 18, 9, 9 |
| Multiple choice, multiple response | 52, 13 | 52, 13 | |
| Easy, medium, hard | 16, 43, 6 | 16, 41, 8 | Close to mock 3, not to the harder mock 4 |
| Recall, scenario, comparison | 16, 34, 15 | 17, 35, 13 | |
| Correct option is the longest (of 52) | 14 | 15 | Validator limit: 40% |

- Together the two mocks cover all 69 objectives (mock 5: 61, mock 6: 62).
- All 130 questions were solved again from a reordered list without the saved answers: 0 mismatches. The same author wrote and solved them, so an independent check is still useful.
- 16 first drafts were replaced or changed, because a lesson check already used nearly the same question.
- Both mocks were taken from start to report in a browser at 380 px, and answered completely at 1280 px, in light and dark.

## Changes outside the two mock files

The owner of the site code agreed to these lines in this pull request.

| File | Change |
|---|---|
| `site/js/core/data.js`, `scripts/lib/content.mjs` | The lists of mocks go to 6 |
| `site/sw.js` | The two files are part of the offline copy |
| `scripts/lib/validate.mjs` | The text of one warning says "mocks 1 to 6" |
| `docs/SPEC.md` | Two lines with the number of mocks: 6 x 65 = 390 |

## Independent review (2026-12-27)

A second reviewer, who did not write the questions, checked both mocks.

- All 130 questions solved without the saved answers: 0 mismatches. All explanations and calculations read: no error.
- Compared with all other questions on the site: no copy.
- 52 cited pages opened, among them the 16 that were new on the site. The other links come from earlier audits.
- Fixed: one source each in M5-Q14, M5-Q19 and M5-Q48 did not support the point, and an explanation in M6-Q48 now says that only regular users keep a Legacy model.

## Next

Nothing in this package.

## Decisions

| Decision | Reason |
|---|---|
| Settings: logistics, energy, farming, telecom, property (mock 5), and games, sport, law, recruiting, cars, aid organizations (mock 6) | No scenario repeats from the other mocks |
| Prices in cost questions are examples, and the stem says so | Real prices change |
| No closed service and no service outside the exam guide is a correct answer | Guide 1.2 |

## Requests

None.

## Facts not verified

No question is marked `needs-review`. The key facts of 30 AWS documentation pages were compared with the live pages on 2026-12-27. The other links were already used on the site and checked in earlier audits.
