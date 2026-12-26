# AUDIT-LESSONS-CARDS: status

Last updated: 2026-12-27 (IST)

Accuracy check of all lessons and flashcards in Domains 1 to 5. The question was not "does the link open?" but "does the page say what the card or lesson claims?"

## Report

| Item | Result |
|---|---|
| Lessons read in full | 69 of 69 |
| Flashcards read in full | 442 of 442 (441 active, 1 retired) |
| Source pages compared with the content | 347 of 347 (note 1) |
| New source pages compared with the content before use | All pages that this change adds |
| Wrong AWS facts found | 0 |
| Text corrected | 5 flashcards, 3 lessons |
| Flashcards with a better or an extra source | 43 |
| Lessons with a better or an extra source | 28 |
| Lesson checks with a better or an extra source | 10 (question text not changed) |

Notes:

1. Pages were read through a web reader. Many came from stored copies, most of them one day to three months old. Some long blog posts were cut off, and the end was only seen as a summary. One page (the old AWS Artifact address) could not be read, so it was replaced.
2. The reviewer is an AI. This is not a human expert review.
3. The practice questions and mock exams were not part of this check.

## Text changes

| ID | Change |
|---|---|
| F-1.1.4-04 | Examples now match the AWS page: audio, video, free text. Photos are still named |
| F-1.2.6-04, L-1.2.6 | Says that a model's written reason can sound sure and still be wrong |
| F-2.2.4-03 | Conversion rate is the share of visitors who buy |
| F-5.2.2-02, L-5.2.2 | Data lifecycle now includes "create" and "share", as AWS lists them |
| F-5.2.3-04 | Review example now follows AWS advice: once a year and after a major change |
| L-1.2.3 | Diagram showed "CLASSIFICATIO". The last letter is back |

## Facts without full support from an AWS page

| Item | State |
|---|---|
| "Using multiple comments" and "discovery" (L-3.2.3, F-3.2.3-06) | AWS does not define them. Status stays `needs-review` |
| "Task engineering" (L-3.4.3, F-3.4.3-05) | The same |
| "Automation bias" (F-4.2.4-04, L-4.2.4) | AWS pages describe the problem ("approve by reflex") but do not use the term. The second source is Article 14 of the EU AI Act, on a site that is not official. That part of the page was only seen as a summary |
| Retest a prompt after a model change (F-3.2.3-05) | AWS says to compare prompts across models. It does not state this rule word for word |
| Deleting the gender column is not enough (F-4.1.5-05) | AWS warns about proxy features. It does not describe this exact case |
| ROI and ARPU (L-2.2.4) | No AWS page found. The sources are the Queensland Government and AppsFlyer |

## Decisions

- Correct content was kept. No card or lesson was removed, and no ID changed.
- A closed service keeps its place, with a source that shows the closing.

## Requests

- Practice questions and mock exams: check their sources in the same way. Some use the same pages that were too weak here. The answers were solved again in AUDIT-A, AUDIT-B and AUDIT-C.

## Next

Nothing in this package.
