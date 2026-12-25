# AUDIT-A: status

Last updated: 2026-12-26

Audit of Domain 1 and Domain 2: lessons, flashcards, practice questions and lesson checks.

## Report

| Item | Result |
|---|---|
| Questions solved again with hidden answers | 261 of 261 (note 1), 0 mismatches |
| New or changed questions solved again | 26 of 26, 0 mismatches |
| Lessons read in full | 31 of 31 |
| Flashcards read in full | 156 of 156 |
| Answers corrected | 0 |
| Wrong AWS facts found | 0 |
| Source gaps closed | 3 (ROI formula, Lex intents and slots, time-based split) |
| Items with "needs-review" | 2 before, 0 now |
| Questions rewritten because they were too close to another one | 5 |
| Questions with better wrong options or balanced lengths | 15 |
| Lesson diagrams made narrower (35 characters at most) | 9 |

Notes:

1. 168 practice questions and 93 lesson checks.
2. The solver did not write the content, but it is the same kind of AI as the writer. It can share the same blind spots. This is not a human expert review.
3. AWS pages were read through a web reader, and some came from stored copies that were up to three months old.

### The 3 weakest objectives

1. **2.3.2** (advantages of AWS services): several wrong options were easy to rule out, and the terms in the exam guide overlap. Improved.
2. **2.2.4 and 1.3.6** (business value and metrics): the ROI formula had no source that states it, and the two objectives had a different status. Fixed.
3. **2.1.5** (context engineering): the content is correct, but AWS pages say little about this topic, so the questions are easier than in other objectives.

## Done

- New topics: CNN and RNN (1.1.1), self-supervised learning (1.1.5), confusion matrix questions (1.3.6), reasoning tokens (2.1.4), human in the loop (2.1.6), small language models and reasoning models (2.2.3), Intelligent Prompt Routing (2.3.4). This is 6 cards, 6 questions and 8 lesson terms.
- Rewritten, same IDs: `C-1.1.3-02`, `C-2.1.1-01`, `C-2.1.6-01`, `Q-2.3.1-04`, `Q-2.3.3-03`.

| Content | Before | Now | Minimum |
|---|---|---|---|
| Lessons | 31 | 31 | 31 |
| Flashcards | 156 | 162 | 124 |
| Practice questions | 168 | 174 | 155 |

## Next

Nothing in this package.

## Decisions

| Decision | Reason |
|---|---|
| The ROI formula uses a page of the Queensland Government | No AWS page that we checked states the formula. The page says net profit divided by the cost of the investment |
| The new topics have no [BEYOND EXAM] label | The exam guide does not name them, but each one supports a listed objective. CONTENT-D2 did the same with GAN and prompt caching |
| `tests/content/validate.test.mjs`: the "retired" test now works with any number of questions | It assumed exactly 5 questions for 1.1.1 |

## Requests

- AUDIT-C: a glossary entry for CNN, RNN, self-supervised learning, small language model, reasoning tokens and Intelligent Prompt Routing would help. None of them is in the glossary now.

## Facts not verified

- None in Domains 1 and 2 with the status `needs-review`.
- Intelligent Prompt Routing: the AWS page does not say how it works for languages other than English, only that it is optimized for English.
