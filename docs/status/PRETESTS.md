# PRETESTS: two free pretests and the official AWS tests

> The place of the official tests in the plan was changed on 2026-12-30: see [MATCH-CLF.md](MATCH-CLF.md).

Asked by the site owner on 30 December 2026: a free way for learners who do not want to pay for the two official AWS tests, and the official tests as steps of the plan, as in the CLF-C02 hub.

## Done

| Part | Result |
|---|---|
| `pretests/pretest-1.json`, `pretest-2.json` | 65 questions each, split 13 / 16 / 18 / 9 / 9, 52 multiple choice and 13 multiple response. Together they cover all 69 objectives |
| Pretest pages | `#/mock/pretest-1` and `#/mock/pretest-2`, with the engine of the mocks: clock, flags, report, pace |
| Disclaimer | In the list, before the start and in the report. The wording is from the site owner (`PRETEST_NOTICE` in `mock.js`). A test compares it |
| Plan | Question set after the lessons, pretest after mock 1, practice exam after mock 2. Each paid one shows our free pretest as the other option |
| Progress | "Official AWS tests": enter, change and remove a result, and one tick for "no paid subscription" |
| Saved progress | Version 7 adds `officialTests`. Older progress and backups are upgraded |

## Decisions

- A free pretest is saved in `progress.mocks` with the ID `pretest-<n>`. `firstAttempts()` ignores it, so it never counts for "Ready to book" and never takes the place of a mock in the plan.
- A step leaves the plan with a saved result, or with the free pretest in its place.
- Only a passed official practice exam ticks "Passed an outside practice exam". A correction takes back only that tick, not one that the learner set by hand.
- A practice exam result is passed or not passed, with an optional scaled score. It is never turned into a percentage.
- An official pretest 10 or more points below the average of the last 3 mocks shows a warning.
- The new steps add 195 minutes. A calculated target date moves (13 days at 3 hours a week). A date that the learner chose never moves.
- The site saves only results of AWS tests, never their questions.

## Checks

- Every question was solved again with the answers hidden and the options in a new order: 130 of 130 matched. The same author wrote and solved them, so a second reader can still find a weak option.
- Every source link opened on 30 December 2026.
- No question is the same as, or almost the same as, another question on the site (validator).

## Not verified

- The number of questions in the official AIF-C01 pretest. AWS does not show it on the public page.
- The two official paid tests were not opened. The free pretests follow the exam guide and not those tests.
