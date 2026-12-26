# REVIEW-REFERENCE: status

Last updated: 2026-12-26

A new check of the reference content (services, comparisons, glossary, cheat sheets, mnemonics, labs, Beyond) and of the documentation.

## How it was checked

| Check | Result |
|---|---|
| Source pages of the reference content | All 252 opened in a browser and their text read by a script. Every page loaded |
| All seven data files | Read in full and compared with the text of these pages |
| Glossary terms | A word search first. Where the term was not on its page, the page was read. A page that did not support the term was replaced |
| Prices, dates, limits and closed services | Compared one by one with the current AWS pages |
| Cheat sheets | All 6 printed to PDF. Each fits on one A4 page |

## Facts corrected

| Item | Was | Now |
|---|---|---|
| S-dynamodb, CQ-vector-stores-on-aws-02 | DynamoDB is not for vector search | DynamoDB can search vectors. Full-text plus vector search in one engine still points to OpenSearch Service. The answer of the question did not change |
| S-lambda | Not for jobs of hours, or with a GPU | One run of a normal function stops after 30 minutes at most |
| S-security-hub | Security Hub and Security Hub CSPM are one service | Two services: one collects findings, one checks best practices |
| BX-agentcore-parts, CS-D2 | Nine parts | Four new parts: Harness, Registry, Optimization, Payments |
| BX-bedrock-providers-lifecycle | Legacy models still work for existing users | At least 6 months, no new customers, and access can end after 15 days without use. More providers |
| CS-D3 | Four vector stores | S3 Vectors and DynamoDB added |
| LAB-03, LAB-04 | Exact menu names of the playground | General steps, because AWS removed the names from its guide |

## Sources replaced

About 100 entries had a link that opened, but the page did not contain the fact, or only part of it. They now have a page that does. Most common cases:

| Weak page | Topic | Better page |
|---|---|---|
| Bedrock model evaluation metrics | BERTScore, perplexity, toxicity | SageMaker accuracy and toxicity evaluation, Bedrock model customization analysis |
| Summary evaluation blog | BLEU | AWS blog about detecting hallucinations in RAG |
| What is prompt engineering | Zero-shot, single-shot, few-shot | Bedrock prompt engineering guidelines, exam guide Domain 3 |
| Common prompt attacks | Poisoning, exposure, jailbreaking | Security page of the generative AI data strategy, Guardrails prompt attack page, exam guide Domain 3 |
| Agentic protocols | MCP, A2A | Agentic AI Lens definitions, agent-to-agent protocols page |
| Machine learning lifecycle | Test set, leakage, feature engineering | The page of each step in the Machine Learning Lens |

## Documentation

- README: how the Plan page works now, the `monitor/` and workflow folders, and the link check.
- FOUNDATION: more AWS changes that break older study material.
- REFERENCE and WORK_PLAN: marked as a record of the work, because the numbers and open points are older than the site.

## Problems in SPEC.md and CONTENT_SCHEMA.md (not changed, Ramanand decides)

1. SPEC, "Repo structure": `link-check.yml`, `scripts/serve.mjs`, `scripts/smoke.mjs`, `scripts/lib/`, `monitor/lib/` and `monitor/objective-map.json` are missing.
2. SPEC, "Pages and features", Plan and Settings: they name only the exam date and the weekly hours. Now there is also a start date, a calculated target date, and weekly hours calculated from a booked exam date.
3. SPEC, "Pages and features": the glossary list is not mentioned. It is on the Search page.
4. CONTENT_SCHEMA, Lessons: a diagram line may have 38 characters. Measured earlier on a 380 px phone, only 35 fitted. The styles changed after that, so this is a question of wording, not a fault on the site.

## Not verified

- The definitions are in our own words. Not every sentence was matched with a sentence on an AWS page.
- Three exam guide terms have no AWS definition: G-discovery-prompting, G-multiple-comments-prompting, G-task-engineering. They keep the "Verify" badge.
- LAB-09 keeps the badge: the names of the tabs in the Textract demo are not on any page that was read. No lab was run in an AWS account.
- Practice and mock questions were outside this check. 79 of them cite a page that was too weak for some fact in this check. For many of them the page is fine, or a better page stands next to it. Nobody has compared them one by one. The answers were solved again in AUDIT-A, AUDIT-B and AUDIT-C.

## Requests

- Owner of `data/questions/` and `data/mocks/`: compare the sources of the 79 questions with the table above, and replace the links that do not support the answer.
