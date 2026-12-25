# MOCKS-A: status

Last updated: 2026-12-26

## Done

`mock-1.json` and `mock-2.json` are `"complete": true`. Each has 65 questions, split 13 / 16 / 18 / 9 / 9.

| | Mock 1 | Mock 2 | Target |
|---|---|---|---|
| Recall / scenario / comparison | 17 / 34 / 14 | 19 / 32 / 14 | 30% / 50% / 20% |
| Multiple response | 13 (20%) | 13 (20%) | about 20% |
| Easy / medium / hard | 15 / 43 / 7 | 14 / 40 / 11 | no target |
| Correct option is the longest | 13 of 52 | 14 of 52 | about 1 in 4 |

- Together the two mocks cover all 69 objectives.
- All 130 questions were solved again in random order, with shuffled options and hidden answers: 0 mismatches, so 0 answers were corrected. The same author wrote and solved them, so this does not replace AUDIT-C.
- The review changed the text of 4 questions: two unclear stems, one weak wrong option, and one question that was too close to Q-4.1.3-05.
- Each stem was compared with the practice, diagnostic, comparison and lesson check questions.

## Next

Nothing in this package. AUDIT-C checks it.

## Decisions

| Decision | Reason |
|---|---|
| Nothing marked [BEYOND EXAM] is in a mock | The spec does not allow it |
| Less common in-scope services are in the mocks: DocumentDB, Data Exchange, Glue DataBrew, Glue Data Catalog, Budgets, AgentCore Gateway and Browser, Priority tier | Ramanand asked to be ready for unexpected questions |
| One question in each mock asks for THREE answers | The exam guide allows two or more correct options |
| The price in the token cost question is an example, and the stem says so | Real prices change often |
| No question depends on a fact that an earlier package could not verify | See "Facts not verified" in the other status files |

## Requests

None.

## Facts not verified

None. No item is marked `needs-review`. Two notes for AUDIT-C:

- The Rekognition availability page does not name image moderation. It says that all features other than Streaming Video and Bulk Image Analysis are not affected.
- The service tiers page names a 1 or 3 month term only for Reserved. It does not say in words that Priority has no commitment.
