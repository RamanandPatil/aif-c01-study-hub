# AUDIT-C: status

Last updated: 2026-12-26

## Done

Scope: Domains 4 and 5 (tasks 4.1, 4.2, 5.1, 5.2), mocks 1 to 4, the diagnostic, and all reference files.

| Check | Items | Result |
|---|---|---|
| Existing questions solved with shuffled options and hidden answers | 505 (117 practice, 57 lesson checks, 20 diagnostic, 51 comparison, 260 mock) | 0 wrong keys |
| New and changed questions solved the same way | 60 | 0 mismatches. The auditor wrote these, so this is not an independent check |
| Lessons read in full | 19 | 3 corrected |
| Flashcards read in full | 126 | 1 corrected, 1 retired and replaced |
| Reference items read in full | 67 services, 17 comparisons, 286 terms, 6 cheat sheets, 30 mnemonics, 16 labs, 26 beyond | See below |
| Exam guide | Version 1.2 | Still the newest. The objectives of Domains 4 and 5 match |

| Content | Before | Now |
|---|---|---|
| Services | 67 | 72 |
| Glossary terms | 286 | 296 |
| Beyond the exam | 26 | 32 |
| Active questions per mock | 65 | 65 |

## Facts corrected

| Item | Problem | Fix |
|---|---|---|
| L-4.1.3, F-4.1.3-03 | Customer Carbon Footprint Tool: AWS replaced it on 30 June 2026 | AWS Sustainability console |
| F-4.2.4-07 | The source page does not contain the claim | Retired. F-4.2.4-08 replaces it |
| L-5.1.4, S-guardduty | GuardDuty finds prompt injection only when Bedrock Guardrails is in use | Condition added |
| L-5.2.1, S-trusted-advisor | Old support plan names | Current plans, and the end date of the old ones |
| Security Hub | Old name for the posture checks | Security Hub CSPM |
| S-elasticache | Shown only as a cache | Vector search with Valkey added |
| BX-eu-ai-act | Missing changes from July 2026 | Dates updated |
| LAB-03, LAB-04, LAB-08, LAB-10 | Steps did not match the AWS pages | Steps corrected, now `verified` |

## Questions improved

- 35 questions in Domains 4 and 5 had wrong options that were too easy to reject. 55 options were replaced. The correct answers did not change.
- 15 mock questions repeated a scenario from another mock. They are retired, and new ones took their place (M2-Q66, M3-Q66 to M3-Q77, M4-Q66, M4-Q67). The objective and the position are the same.
- 9 comparison questions and DG-07 were rewritten, because the answer was given away or repeated elsewhere. This includes the request from AUDIT-B.

## Topics added

- Services: SageMaker Canvas, Nova Act, AWS WAF, Amazon Cognito, AWS Step Functions.
- Glossary: NIST AI RMF, membership inference, model inversion, content provenance.
- Glossary, asked for by AUDIT-A: CNN, RNN, self-supervised learning, small language model, reasoning tokens, Intelligent Prompt Routing. The facts and sources come from the lessons that AUDIT-A checked.
- [BEYOND EXAM]: NIST AI RMF, attacks on training data, content provenance, the Well-Architected AI lenses, Bedrock Data Automation, workflow or agent.

## Three weakest objectives

1. **4.2.4** (human-centered design for explainable AI): AWS says little about it.
2. **5.2.3** (governance processes): the terms are general, so wrong options are easy to reject.
3. **4.2.3** (tradeoff between safety and transparency): few AWS definitions.

## Next

Nothing in this package.

## Decisions

- Mock IDs can go past Q65. A retired question stays in the file, and the site does not show it.
- A lesson check and a practice question may test the same definition. Two mocks may not use the same scenario.

## Requests

None.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| LAB-09 | Names of the tabs in the Textract demo | No page that was read shows them. Still `needs-review` |
| G-discovery-prompting, G-multiple-comments-prompting, G-task-engineering | Exact meaning in the exam guide | No AWS definition found. Still `needs-review`. No question depends on them |

The labs were compared with the AWS documentation only. Nobody ran them in an AWS account.
