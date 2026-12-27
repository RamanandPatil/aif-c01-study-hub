# REFERENCES: status

Last updated: 2026-12-27

Every page with AWS facts has its own list of official AWS references. The data format did not change.

## Done

| Where | What the learner sees |
|---|---|
| Lesson | An open section "Official AWS references": the exam guide page of the domain first, then the sources. Sources that are not from AWS have their own heading |
| Lesson, "Terms" and "On AWS" | A closed list with the AWS page for each term or service |
| Learn, and each task | A link to the exam guide page of the domain |
| Notes | A closed list under each objective |
| Flashcards, clue words, mnemonics, glossary, search results, weakest cards | A closed list. In Flashcards and the trainer it appears only with the answer |
| Questions, Compare, Services, Labs, Beyond, cheat sheets, Final 48 hours | The list they had before, now with readable names |

The footer of every page already links to the exam guide. Today, Plan, Progress, Settings and similar pages teach no AWS facts, so they have no list of their own.

## Decisions

| Decision | Reason |
|---|---|
| Names come from the address (`js/core/references.js`) | Content files hold only addresses. A name shows the topic and the guide, and it is not always the exact title of the page |
| The 44 Well-Architected pages show the title that AWS uses | Their addresses are only codes, such as `mlcost01-bp01`. Titles were read on AWS or in search results of docs.aws.amazon.com on 2026-12-27 |
| Section links come from the glossary and the services list | They have sources already. A term is linked only when the name is the same and the domain fits, so "agent" in reinforcement learning does not open a page about AI agents |
| Kiro, Strands Agents and PartyRock count as AWS | AWS makes them |

## Limits

- 246 of 581 lesson terms and 264 of 300 service entries have a link in their section. The others have no exact match in the glossary or the services list. The list at the end of the lesson covers them.
- The links themselves did not change, so they were not opened again. The last check of all links is in `AUDIT-QUESTIONS.md` and `FINAL-CHECK.md`.

## Not verified

- Safari, Firefox and a real phone.

## Requests

For the owner of the content files:

- One blog link opens the Chinese section of the AWS website (`aws.amazon.com/cn/blogs/...owasp-top-10-mitigation/`). Check if the address without `/cn` works.
- A glossary entry for more lesson terms gives more links in the "Terms" section. No code change is needed.
