# FINAL-CONTENT-CHECK: status

Last updated: 2026-12-30

Asked by the site owner on 30 December 2026: does the site cover the complete exam syllabus, and is the content accurate? The comparison with the CLF-C02 hub runs separately (`MATCH-CLF.md`).

## Result

- The live AWS exam guide is still version 1.2. The monitor read all 12 AWS pages: no change.
- All 69 objectives have a lesson, 4 or more cards, 5 or more practice questions, and questions in the mocks, the domain tests and the pretests.
- About 90 example terms of the guide were searched in the lessons. Each one is taught.
- The 130 pretest questions and 100 domain-test questions were solved by a second reader with the answers hidden: 230 of 230 match. All their explanations were read.
- 572 different links in the data: 556 open, 0 dead, 16 could not be opened from this environment (sites outside AWS docs).

## Fixed

| Problem | Now |
|---|---|
| Rekognition, DataBrew, DocumentDB, S3 Glacier, AWS Budgets, AWS Data Exchange and the Well-Architected Tool were never the correct answer of a practice question, only in mocks. The AI services of 1.2.5 had only 5 questions | 10 new practice questions |
| No lesson named Amazon CloudFront, a service of the exam list | Lesson 2.3.4 |
| T4-Q09 gave a percentage of "right" house prices, which does not fit a number prediction | It gives the average error |
| Beyond: "the Legacy phase of a Bedrock model lasts at least 6 months". AWS changed this for models from 7 September 2026 | Corrected: 6 months or 45 days |
| New AWS AI names of December 2026 (Amazon Ergo, AWS Greenlight, AWS Context) | One Beyond topic, marked [BEYOND EXAM] |

## Closed from older lists

- F-4.1.5-05 has its better source since PR 34.
- The end of AWS Data Exchange is in the services page, lessons, card and mock 2.

## Not verified

- The lessons, cards, cheat sheets and mocks were not compared with AWS line by line again. The earlier audits did that on 26 and 27 December. This time: the coverage search, all six cheat sheets read in full, and the AWS lists of closing services.
- Seven active entries keep "Verify": AWS gives no definition for three terms of the guide (two cards, three glossary terms, two lessons). LAB-09 also keeps it. No lab was run in an AWS account.
- Many wrong options are easy to exclude. The real exam can be harder than a good result here suggests, so the official AWS practice exam stays an important step.

## Requests

None.
