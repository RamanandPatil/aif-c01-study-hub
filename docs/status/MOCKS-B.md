# MOCKS-B: status

Last updated: 2026-12-26

## Done

`mock-3.json` and `mock-4.json` are `"complete": true`.

| | Mock 3 | Mock 4 | Minimum |
|---|---|---|---|
| Questions | 65 | 65 | 65 each |
| Domains 1 to 5 | 13, 16, 18, 9, 9 | 13, 16, 18, 9, 9 | 13, 16, 18, 9, 9 |
| Multiple choice, multiple response | 52, 13 | 52, 13 | |
| Easy, medium, hard | 11, 45, 9 | 2, 36, 27 | Mock 4 slightly harder |
| Recall, scenario, comparison | 19, 33, 13 | 17, 36, 12 | |
| Correct option is the longest (of 52) | 16 | 12 | |

- Together the two mocks cover all 69 objectives.
- All 130 questions were solved again from a shuffled list without the saved answers: 0 mismatches, 0 answers corrected. The same author wrote and solved them, so this does not replace AUDIT-C.
- Both mocks were taken from start to report in a browser at 380 px, mock 3 in the light theme and mock 4 in the dark theme.

## Next

Nothing in this package. AUDIT-C should solve both mocks again without the saved answers.

## Decisions

| Decision | Reason |
|---|---|
| Settings are manufacturing, media, education, insurance and public sector | From the work plan. Practice and diagnostic questions were read first, so that no scenario repeats |
| Mock 4 is harder through closer options and more steps, not through rare facts | The real exam tests choices, not details |
| Prices in cost questions are examples, and each stem says "in this example" or gives its own numbers | Real prices change |
| Newer topics are included: AgentCore, agent evaluation, context engineering, service tiers, prompt caching | They are in guide 1.2, and Ramanand asked for unexpected topics |

## AWS facts useful for later packages

Read on AWS pages on 2026-12-26.

| Service | Fact |
|---|---|
| Amazon Transcribe | List-format custom vocabularies are being deprecated. Use the table format |
| AWS Trusted Advisor | Developer, Business and Enterprise On-Ramp support plans end on 1 January 2027, so the list of checks for each plan can change |
| Bedrock Guardrails | Work with models outside Bedrock through the ApplyGuardrail API. The source is the [product page](https://aws.amazon.com/bedrock/guardrails/), not the first page of the user guide |

## Requests

- ENGINE or EXAM-UI: at 380 px the round answer buttons in a mock look oval (wider than high). It is only a visual point, and the buttons work.

## Facts not verified

None. No question is marked `needs-review`.
