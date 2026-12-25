# CONTENT-D3B: status

Last updated: 2026-12-26

## Done

Tasks 3.3 and 3.4 are `"complete": true`.

| Content | Have | Minimum |
|---|---|---|
| Lessons | 8 | 8 |
| Flashcards | 53 | 32 |
| Practice questions | 53 | 40 |
| Lesson check questions | 24 | 24 |

- All 77 questions were solved again from a shuffled list without the saved answers: 0 mismatches. The same author wrote and solved them, so this does not replace AUDIT-B.
- Exam guide: version 1.2 (29 October 2026) is still the newest. Tasks 3.3 and 3.4 match the AWS page.

## Next

Nothing in this package. AUDIT-B should start with "Facts not verified".

## Decisions

| Decision | Reason |
|---|---|
| Extra topics are in the lessons, cards and questions with the label [BEYOND EXAM] | Ramanand asked for topics that could come up unexpectedly. They are LoRA, DPO, reinforcement fine-tuning, catastrophic forgetting, METEOR, perplexity, data leakage, benchmark contamination, synthetic data, A/B tests, NPS, containment, cost per completed task |
| No question depends on which AWS service offers continued pre-training | AWS pages disagree. The Bedrock "custom models" page lists supervised fine-tuning, reinforcement fine-tuning and distillation only. An AWS guide says Bedrock also offers continued pre-training. The Amazon Nova announcement lists it for SageMaker AI |
| SageMaker Ground Truth and Clarify are labelled legacy | Both are closed to new customers |
| The AWS-managed review team for human evaluation is not taught | The Bedrock product page offers it, but the page that explains how to create a job only shows your own team |

## AWS facts useful for later packages

| Service | Fact | Source |
|---|---|---|
| Bedrock AgentCore Evaluations | Generally available since 31 March 2026. Levels: session, trace, tool call | [Link](https://aws.amazon.com/about-aws/whats-new/2026/03/agentcore-evaluations-generally-available/) |
| Bedrock custom models | Supervised fine-tuning, reinforcement fine-tuning, distillation | [Link](https://docs.aws.amazon.com/bedrock/latest/userguide/custom-models.html) |
| SageMaker Clarify | For evaluation of foundation models, AWS points to Bedrock Evaluations and the fmeval library | [Link](https://docs.aws.amazon.com/sagemaker/latest/dg/clarify-availability-change.html) |

## Requests

None.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| L-3.4.3, F-3.4.3-05 | The meaning of "task engineering" | The exam guide lists the term without a definition, and no AWS definition was found. The lesson says so. No question depends on it |
