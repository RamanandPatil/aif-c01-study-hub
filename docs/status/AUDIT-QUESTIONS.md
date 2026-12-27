# AUDIT-QUESTIONS: status

Last updated: 2026-12-27

Scope: 799 active questions (practice, diagnostic, 4 mocks, comparison questions). The first version of this file also named the lesson checks. That was wrong: the 207 lesson checks were not in the 799. AUDIT-QUESTIONS-2.md covers them.

## Done

| Check | Questions | Result |
|---|---|---|
| Solve again with shuffled options and no saved answer | 772 | 0 mismatches |
| Solve again, options in saved order (task 1.1) | 27 | 0 mismatches. Not a fully blind check: the correct option is stored first |
| Read every explanation for wrong facts | 799 | 0 factual errors found |
| Open every cited page | 799 | 3 bad links, used by 4 questions. All fixed |
| Compare each question with the pages it cites | 799 | 22 more questions had a source that did not show the point clearly. All fixed |

No question text, option, answer or explanation changed. Only `sourceUrls` and `lastVerified` changed, in 26 questions.

## Limits of this check

- An AI did the check, not a certified person.
- For the page comparison, a script picked the passages that match the question. Doubtful ones got a second search over all loaded pages. The pages were not all read from start to end.
- "0 errors found" does not prove that there are none.

## Links changed

Bad links:

| Question | Problem | Now |
|---|---|---|
| Q-3.2.4-04 | The page is gone and leads to the start of the guide | Generative AI Lens, GENSEC05-BP01 |
| Q-5.2.1-04, Q-5.2.1-07, DG-20 | The link leads to a landing page, not to the fact | "What is AWS Artifact?" |

Better source added or used instead:

| Question | Point that the new source shows |
|---|---|
| M1-Q18, M2-Q30 | BERTScore compares meaning. BLEU is for translation (M1-Q18) |
| Q-3.4.2-03 | One page that did not fit was removed. Two good ones stay |
| M1-Q12 | Zero-shot, one-shot, few-shot |
| M1-Q09 | Small models run on edge devices |
| Q-1.2.1-02 | AI supports the decision, people stay responsible |
| Q-1.3.2-01, Q-1.3.2-02 | Training from the start costs most. Open-weight models run on your own servers |
| Q-1.3.3-02, Q-1.3.3-03, Q-1.3.3-04 | Self-hosting on EC2, and shared responsibility |
| Q-1.3.5-03 | Alarms and rollback for a model release |
| Q-2.2.2-06 | Training data has a cut-off date |
| Q-5.1.3-03, M4-Q27 | Checksums show changed files |
| Q-5.1.3-06, M2-Q42 | Data quality rules |
| Q-5.1.5-07 | Confidence scores |
| M3-Q42 | Definition of time-series data |
| M3-Q52 | Definition of a counterfactual explanation |
| M4-Q14 | Delete data after different times |
| M4-Q40 | Postal code can stand in for a removed attribute |

## Same bad links in other content

Fixed in the same pull request, because Ramanand's production review covers these files. Only the link changed, so `lastVerified` stays as it was.

| Item | Now |
|---|---|
| L-3.1.6, L-3.2.4, L-5.1.4, F-5.1.4-06 | Generative AI Lens, GENSEC05-BP01: least privilege, user confirmation, excessive agency |
| G-soc-report, BX-compliance-words | "What is AWS Artifact?": download of SOC and ISO reports |

## Requests

| Item | Request |
|---|---|
| F-4.1.5-05 | Its sources do not describe the exact case. Add the finance fairness paper that M4-Q40 now cites |

## Facts not verified

None in the questions. All 799 stay `verified`.

## Next

Ramanand reviews and merges the pull request. Then add the source under "Requests".
