# CONTENT-D45: status

Last updated: 2026-12-25

## Done

Tasks 4.1, 4.2, 5.1 and 5.2 are `"complete": true`.

| Content | Have | Minimum |
|---|---|---|
| Lessons | 19 | 19 |
| Flashcards | 126 | 76 |
| Practice questions | 117 | 95 |
| Lesson check questions | 57 | 57 |

- All 174 questions were solved again from a shuffled list without the saved answers: 0 mismatches. The same author wrote and solved them, so this does not replace AUDIT-B.

## Next

Nothing in this package. AUDIT-B should start with "Facts not verified".

## Decisions

| Decision | Reason |
|---|---|
| Extra topics are in the lessons and cards with the label [BEYOND EXAM] | Ramanand asked for topics that could come up unexpectedly. Examples: OWASP Top 10 for LLM applications, Cedar, federated learning, OpenLineage, legal hold, ISO/IEC 42001, Agentic AI Security Scoping Matrix |
| GuardDuty, WAF, Clean Rooms, Audit Manager and Amazon A2I are labelled legacy or unlisted | They are not in the in-scope list of the exam guide. GuardDuty is in one comparison with Inspector, because threat detection and vulnerability management are both exam terms |
| SageMaker Clarify and A2I are not taught as the answer for new projects | Both are closed to new customers |
| No question depends on prompt text being absent from CloudTrail | The AWS page shows who, when and IP address, but does not state this |

## AWS facts useful for later packages

| Service | Fact | Source |
|---|---|---|
| Policy in AgentCore | Generally available since March 2026. Checks each tool call at the gateway, outside the agent. Default deny, forbid wins | See the sources in L-5.1.1 |
| Bedrock model invocation logging | Off by default. Writes to CloudWatch Logs and Amazon S3 | See L-5.1.4 |
| Bedrock Automated Reasoning checks | Report findings only. They do not block | See L-4.1.2 |
| Bedrock cross-Region inference | A geographic profile stays in its area. A global profile does not | See L-5.2.2 |
| AWS Glue Data Catalog | Lineage for data and AI assets since November 2026 | See L-5.1.2 |
| CloudTrail Lake, Audit Manager | Closed to new customers | [Link](https://aws.amazon.com/about-aws/whats-new/2026/03/aws-service-availability/) |

## Requests

None.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| F-4.2.4-07 | Three design ideas: amplified decision-making, unbiased decision-making, human and AI learning | Found only in third-party course notes, not on an AWS page. Labelled [BEYOND EXAM]. No question depends on it |
