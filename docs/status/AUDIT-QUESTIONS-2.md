# AUDIT-QUESTIONS-2: status

Last updated: 2026-12-27

Scope: all 1,006 questions that were active at the start: 447 practice, 207 lesson checks, 20 diagnostic, 260 mock, 72 comparison.

## Result

| Check | Result |
|---|---|
| Solve all 1,006 again, options shuffled, saved answer hidden | 0 mismatches |
| Read every explanation, look for a second defensible option | No wrong answer. 1 wrong option was unclear (Q-5.1.5-05), fixed |
| Check about 45 AWS pages for facts that change often | 1 change that was not on the site: AWS Data Exchange, see below |
| Compare domain weights with the exam guide | All 4 mocks have 13/16/18/9/9. The diagnostic has 4/5/5/3/3. They match |
| Question types | One correct of four, or two or more correct of five or six. Each question says how many. Matches the guide |
| Correct option is the longest one (chance: 25%) | Practice 28%, lesson checks 25%, mocks 22% to 27%. Mock 3 had 38% before this change |
| Official AWS link | Every question has one. Q-2.3.1-01 had only kiro.dev, fixed |

## Changed: 59 questions

No correct answer changed. No ID changed.

| What | Questions |
|---|---|
| Thin explanations of wrong options now give the reason | 38 |
| Clue quoted words that are not in the question | 10 |
| Mock 3: a wrong option is longer, so length gives less away | 8 |
| Wrong option reworded | Q-5.1.5-05 |
| Question text made clearer | Q-2.3.3-03 |
| Official page added | Q-2.3.1-01, M2-Q10 |

## Added: 11 practice questions

The coverage check found in-scope services that were never the correct answer in a practice question. The list was checked against all questions first. Practice now has 458 questions, and all questions together 1,017.

| Service | Question |
|---|---|
| Amazon Redshift | Q-1.1.4-06 |
| Amazon EMR | Q-1.3.1-06 |
| SageMaker JumpStart | Q-1.3.2-06 |
| Amazon ECS, Amazon EKS | Q-1.3.3-06, Q-1.3.3-07 |
| AWS Lambda, Amazon DynamoDB | Q-2.1.6-07, Q-2.1.6-08 |
| AWS Cost Explorer, Amazon CloudFront | Q-2.3.4-09, Q-2.3.4-10 |
| Amazon RDS for PostgreSQL | Q-3.1.4-09 |
| AWS KMS | Q-5.1.1-10 |

Each one was solved again with shuffled options: one correct answer each. The facts were compared with AWS pages on 2026-12-27.

## AWS change found

AWS announced on 2026-12-15 that AWS Data Exchange [ends on 28 February 2028](https://docs.aws.amazon.com/data-exchange/latest/userguide/data-exchange-end-of-support.html). It takes no new subscribers after 15 January 2027. The exam guide still lists it, so M2-Q10 stays and its explanation tells this.

## Limits

- An AI did the check, not a certified person.
- "0 mismatches" does not prove that there are no errors.
- Nobody outside AWS knows the difficulty of the real exam. Mock 4 is harder on purpose.
- The answers were checked against known AWS behaviour. Links were compared one by one in AUDIT-QUESTIONS.md. This time only pages about changing facts were opened.
- Many short explanations remain, such as "This is Amazon Lex." They are correct and name the right term.

## Requests

- `site/data/services.json` (S-data-exchange): add the end of support. Owner: content of the reference pages.
- `docs/status/FOUNDATION.md`: add AWS Data Exchange to the list of AWS changes.

## Facts not verified

None in the questions.

The 10 questions with changed question or option text were solved again: same single correct answer.
