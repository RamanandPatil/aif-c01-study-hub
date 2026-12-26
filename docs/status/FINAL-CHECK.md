# FINAL-CHECK: status

Last updated: 2026-12-26

A check of every requirement in `docs/SPEC.md` against the finished site, and of the content against the official AWS pages.

## Result

- All pages and features of the spec exist. All 69 objectives have a lesson, cards, questions and mock questions.
- All example terms of exam guide 1.2 and all 51 in-scope services are covered.
- The gaps below were found and closed.

## Gaps closed

| Gap | What changed |
|---|---|
| Five services that AWS lists as out of scope (GuardDuty, Security Hub, WAF, Cognito, Clean Rooms) were only called "not in the exam list" | Services, lessons 5.1.3 and 5.1.4 and one card now say "out of scope for this exam" |
| Two questions had Amazon GuardDuty in the correct answer | Q-5.1.4-04 is retired and replaced by Q-5.1.4-09. C-5.1.4-03 asks about the idea, not the product |
| Domains 3 to 5 had too few easy recall questions (the spec asks for 30% recall) | 24 recall questions. The share is now 29% or 30% in the seven tasks that were low |
| The glossary could only be reached by searching | "Glossary and search" is in the menu and lists all terms from A to Z |
| Topics that could come as a surprise were thin or missing | 18 topics in Beyond, 53 glossary terms, 12 cards, all marked [BEYOND EXAM] |
| Only the 17 confusing sets from the spec | 7 more comparisons with 3 questions each, all about exam topics |
| The message "you see the saved copy" could stay after the connection was back | Fixed in `js/core/app.js`. `tests/site/flows.mjs` showed it in about half of its runs, and passed 12 of 12 after the fix |

## Link check

`.github/workflows/link-check.yml` starts only by hand and opens each outside link of the content once. The run of 26 December 2026 opened all 470 links: 464 worked, 1 was dead and 5 led to another address.

| Link | Result |
|---|---|
| Strands Agents quickstart | Dead. Replaced by the new address |
| Four AWS pages that AWS removed (they led to a general page) | Replaced by a current AWS page, or removed where the item has other sources |
| AWS Artifact console link | Fine. It leads to the right page |

## Decisions

- The extra comparisons count towards mastery, so they contain exam topics only. Beyond topics never count.
- The new questions were solved again with shuffled options and hidden answers: 47 of 47 matched.

## Not verified

- One link was added after the run: the PDF of a retired AWS white paper, for card F-4.2.1-05. A stored copy of it was read, not the live file.
- The live site, a real phone, iPhone Safari and a printer.
- The labs were never run in an AWS account. LAB-09 still says "Verify".
- Three terms of the exam guide have no AWS definition: "using multiple comments", "discovery", "task engineering".
- The first scheduled run of the exam monitor is due on Monday 28 December 2026, 09:13 India time.

## Requests

None.
