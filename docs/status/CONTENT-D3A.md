# CONTENT-D3A: status

Last updated: 2026-12-25

## Done

Tasks 3.1 and 3.2 are `"complete": true`.

| Content | Have | Minimum |
|---|---|---|
| Lessons | 11 | 11 |
| Flashcards | 75 | 44 |
| Practice questions | 69 | 55 |
| Lesson check questions | 33 | 33 |

- All 102 questions were solved again from a shuffled list without the saved answers: 0 mismatches. The same author wrote and solved them, so this does not replace AUDIT-B.
- One question (Q-3.2.5-03) was reworded because a second option could be defended.
- Extra topics beside the named terms: batch inference, service tiers, Provisioned Throughput, intelligent prompt routing, chunking, hybrid search, reranking, metadata filters, GraphRAG, reinforcement fine-tuning, MCP, A2A, prompt chaining, self-consistency, tree of thoughts, indirect injection, prompt leakage, Flows.

## Next

Nothing in this package. AUDIT-B should start with "Facts not verified".

## Decisions

| Decision | Reason |
|---|---|
| "Hijacking" is taught as prompt injection | AWS pages use "hijack" without a definition. The Guardrails page defines prompt injection as input that overrides the developer's instructions |
| No question orders distillation against fine-tuning by cost | AWS sources place them differently, and distillation includes a training step |
| Custom models: "some run on demand, others need Provisioned Throughput" | Two AWS pages disagree. One lists models that support on-demand; the other says custom models always need Provisioned Throughput |
| No question depends on S3 Vectors latency | AWS pages disagree: "sub-100 ms" and "100 ms or more" |
| Prompt caching minimums and cache times are not taught as numbers | They differ by model and change often |

## AWS changes found

Found on 2026-12-25. Useful for later packages.

| Service | Change | Source |
|---|---|---|
| Amazon Nova Canvas | End of life on 30 September 2026. Requests fail | [Link](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-canvas.html) |
| Amazon Kendra | Closed to new customers since 30 July 2026. AWS points to Bedrock Knowledge Bases | [Link](https://docs.aws.amazon.com/kendra/latest/dg/kendra-availability-change.html) |
| Bedrock Managed Knowledge Base | New in 2026, and recommended by AWS. Bedrock also runs the vector store | [Link](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base.html) |
| Bedrock customization | The current page lists supervised fine-tuning, reinforcement fine-tuning and distillation. Continued pre-training is not on it | [Link](https://docs.aws.amazon.com/bedrock/latest/userguide/custom-models.html) |

## Requests

None.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| L-3.2.3, F-3.2.3-06 | Meaning of "using multiple comments" and "discovery" | The exam guide lists both without a definition, and no AWS page that was checked explains them. The text says that this is our reading. No question depends on it |
