# AUDIT-B: status

Last updated: 2026-12-26

## Done

Scope: lessons, flashcards and questions for Domain 3 (tasks 3.1 to 3.4).

| Check | Items | Result |
|---|---|---|
| Existing questions solved with shuffled options and hidden answers | 179 (122 practice, 57 lesson checks) | 0 wrong keys |
| New and reworded questions solved the same way | 22 | 0 mismatches. The auditor wrote these, so this is not an independent check |
| Lessons read in full | 19 | 5 corrections, 5 diagrams made narrower |
| Flashcards read in full | 128 | 0 wrong facts |
| AWS pages read again | about 70 | See "Facts corrected" |
| Exam guide | Version 1.2 | Still the newest. All 19 objectives match the AWS page |

| Content | Before | Now | Minimum |
|---|---|---|---|
| Lessons | 19 | 19 | 19 |
| Flashcards | 128 | 141 | 76 |
| Practice questions | 122 | 132 | 95 |

## Facts corrected

| Item | Problem | Fix |
|---|---|---|
| C-3.1.4-03 | Wrong service name: "Amazon Data Exchange" | AWS Data Exchange |
| Q-3.4.2-04 | It said that BLEU would stay high when "not" is missing. BLEU with word groups can fall a lot | The explanation now says what BLEU cannot see |
| C-3.1.4-02, L-3.1.4 | ElastiCache was shown as only a fast store. AWS now lists it for vector search | Explanation and lesson corrected |
| L-3.1.6 and its card and question | The source page for MCP and A2A does not define them | New source: Agentic AI Lens |
| L-3.4.4 and related items | The source page does not name the agent evaluators | Added the page that lists them by session, trace and tool |
| L-3.2.3 | "For long prompts" is not in the AWS advice about the question at the end | Removed |
| L-3.3.3 | "AWS guide" for the dataset sizes. It is an AWS blog post | Corrected |

## Questions improved

- Answer given away by the wording: C-3.1.4-01, C-3.2.5-01, Q-3.1.1-06.
- Scenario too close to another question on the site: C-3.1.5-02, C-3.3.1-02, C-3.4.2-02, Q-3.1.1-07, Q-3.1.6-06, Q-3.2.4-04.

## Topics added

Contextual grounding check, structured data retrieval (question to SQL), agentic retrieval, tool use, extended thinking, Custom Model Import, semantic cache, prompt optimization, obfuscated attacks, epoch, learning rate, batch size, MMLU, citation precision and coverage. Topics outside the exam guide have the label [BEYOND EXAM]. Some older terms got this label too.

## Three weakest objectives

1. **3.2.3**: AWS does not define two of its terms.
2. **3.4.3**: AWS does not define "task engineering", and AWS pages say little about engagement.
3. **3.1.5**: AWS pages do not agree on hosting of custom models, and they give no exact cost order.

## Next

Nothing in this package.

## Requests

- **AUDIT-C**: CQ-customization-methods-02 and CQ-prompt-attacks-01 test the same idea as C-3.3.1-02 and C-3.2.4-03, in a similar setting.

## Facts not verified

| Item | Fact | Why |
|---|---|---|
| L-3.2.3, F-3.2.3-06 | Meaning of "using multiple comments" and "discovery" | Searched again. The AWS prompt engineering pages do not explain them. Still `needs-review`. No question depends on it |
| L-3.4.3, F-3.4.3-05 | Meaning of "task engineering" | No AWS definition found. Still `needs-review`. No question depends on it |

Not opened again: less used source pages, such as older AWS blog posts. For these, the check of the writer still stands. The Bedrock page "Guidelines for model customization" came back empty.
