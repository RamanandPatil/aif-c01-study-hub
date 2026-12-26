# REFERENCE: status

Last updated: 2026-12-26

> **This page is a record of the work on that date.** The numbers and open points changed later. For the current counts run `npm run status`. The newest check of the reference content is in [REVIEW-REFERENCE.md](REVIEW-REFERENCE.md).

## Done

| File | Count | Minimum |
|---|---|---|
| `services.json` | 67 (51 in scope, 16 legacy or unlisted) | 51 |
| `comparisons.json` | 17 sets, 51 questions | 17 sets, 51 questions |
| `glossary.json` | 286 terms | no minimum |
| `cheatsheets.json` | 6 (5 domains and the whole exam) | 6 |
| `mnemonics.json` | 30 mnemonics, 130 clue words. Every objective has a clue word | no minimum |
| `labs.json` | 16 | no minimum |
| `beyond.json` | 26, all labelled `[BEYOND EXAM]` | no minimum |

- All 51 comparison questions were solved again with shuffled options and hidden answers. No mismatch. The writer did this, so it is not an independent check. An audit package should solve them again.
- Each cheat sheet was printed to PDF with a test style (A4, 12 mm margins, two columns, Arial). All six fit one page at 10.5 pt. The real page comes from EXTRAS-UI.
- `tests/content/validate.test.mjs`: two tests assumed that services and comparisons were unfinished. They now remove one entry and expect the same error.

## Next

Nothing in this package. EXTRAS-UI shows this content.

## Decisions

| Decision | Reason |
|---|---|
| 16 extra services | Ramanand asked for topics that could come up unexpectedly. Older study material still uses many of these names |
| Amazon Quick shows both names | The exam guide says "Amazon Quick". AWS documentation now says "AWS Quick". This answers the request of CONTENT-D1 |
| LAB-01 is a zero spend budget | A learner should have an alert before any lab that costs money |
| The knowledge base lab uses S3 Vectors, not OpenSearch Serverless | OpenSearch Serverless can cost money for every hour, even without traffic |
| No token prices for Nova models | The AWS pages that we could read did not show them |
| The OWASP topic names six risks, not ten | The AWS article covers only six |

## Prices in the labs

Checked on AWS pages on 2026-12-26. They change, so check them again before a big update: Guardrails, Comprehend, Rekognition, Polly, Transcribe, Translate, Textract, Managed Knowledge Bases, AWS Budgets, Kiro free plan. The links are in `sourceUrls` of each lab.

No lab was run in a real AWS account. The steps come from AWS documentation.

## Requests

- **EXTRAS-UI**: print cheat sheets in two columns, 10.5 pt or smaller, with margins of about 12 mm. In one column they can need two pages.
- **EXTRAS-UI**: show `costWarning` of a lab above the steps, and `cleanUp` as a checklist.

## Facts not verified

These items had the status `needs-review` on that date. AUDIT-C checked `LAB-03`, `LAB-04`, `LAB-08` and `LAB-10` later. Only the three glossary terms and `LAB-09` are still open:

| Item | What could not be checked |
|---|---|
| `G-discovery-prompting`, `G-multiple-comments-prompting`, `G-task-engineering` | The exam guide uses these words, but no AWS page that we found defines them |
| `LAB-03`, `LAB-04` | The names of the menus in the Bedrock playground. The AWS guide sends the reader to the console |
| `LAB-08` | The names of the menus in the Polly console. The page came back empty |
| `LAB-09` | The names of the menus in the Textract console. The page came back empty |
| `LAB-10` | The exact policy for one foundation model that also uses an inference profile. The AWS page has no such example |
