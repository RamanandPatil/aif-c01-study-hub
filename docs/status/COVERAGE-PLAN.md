# COVERAGE-PLAN: status

Last updated: 2026-12-27

A project manager review: does the site cover the exam, and does the study plan lead to a high score?

## Result

- The live AWS exam guide is still version 1.2. All objectives and both service lists were compared line by line with `monitor/snapshots/`: no difference.
- All 69 objectives have a lesson (about 750 to 1,400 words), 4 or more cards, 5 or more practice questions and 2 or more mock questions.
- The content was broad, but some exam services were never drilled. That is fixed below.
- The study plan promises a date that is too early. See "Study plan".

This shows how ready the material is. It is not a promise of a score.

## Gaps closed

| Gap | Change |
|---|---|
| 14 in-scope services had no flashcard, so spaced review never asked for them (for example KMS, Secrets Manager, EMR, ECS, DynamoDB, Budgets, Cost Explorer) | Cards for all of them |
| Terms of the guide without a card of their own: neural network, foundation model, multi-modal, F1 score, repeatable process, workflow orchestration, regional coverage, zero-shot, encryption at rest and in transit, data leakage prevention, order of customization cost | One card each. With the services: 32 new cards |
| 11 in-scope services were never the correct answer of a practice question | Sent to the question review. PR 33 adds 11 questions |
| Names that could come as a surprise | One Beyond topic with 6 services, 6 glossary terms, 2 cards, all marked [BEYOND EXAM] |
| AWS Data Exchange: AWS announced its end | Services, lessons 4.1.5 and 5.1.2, one card |
| F-4.1.5-05 had no source for its exact case | Finance fairness paper added |

## Study plan

Every study day was simulated with the real functions of the site. Assumptions: 45 to 75 seconds for a question, 12 to 20 seconds for a card, 5 practice questions and all cards for each lesson, reviews before new lessons.

| Finding | Effect | Action |
|---|---|---|
| Only 20% of the time is reserved for reviews | At the slower speed, 3 hours a week finish 42 to 46 of 69 lessons by the calculated date | Requested: 40%. About 103 hours in all, not 77 |
| "No domain below 85%" is checked in each mock. D4 and D5 have only 9 questions, so 2 mistakes fail the check | A learner who knows 94% passes both mock checks in about 18% of cases. With the 3 mocks added together it is about 71% | Ramanand decides, because it is in the spec |
| 4 mocks, and the last 3 must reach 90% | One bad result in mock 2, 3 or 4 can never be repaired | Suggested: mocks 5 and 6 as a reserve |
| The official AWS practice exam comes after mock 4 | Blind spots of this site are found too late | Suggested: after mock 2 |
| The 16 labs are not in the plan | Easy to forget | Suggested: one optional lab a week |

Hours a week and the time needed at 40% for reviews: 3 hours = 247 days, 5 = 151, 6 = 127, 8 = 97.

What is good: the order of the lessons follows the guide, recall comes first each day, mocks count only once, and no mock question is used elsewhere.

## Requests

- `js/pages/plan.js`, `js/core/review.js`: `REVIEW_SHARE` 0.4 and a new `DEFAULT_GOAL.days`. Sent to the site code thread.

## Not verified

- The simulation uses assumed speeds and a made-up learner. Real progress will differ.
- The live site and a real phone.
- The four `needs-review` items of the lessons and cards did not change: AWS gives no definition for them.
