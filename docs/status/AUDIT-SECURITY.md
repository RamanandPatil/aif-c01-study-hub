# AUDIT-SECURITY: status

Last updated: 2026-12-27

Security and architecture review of the site code, saved progress, offline copy, scripts, workflows, exam monitor and tests. It builds on `AUDIT-CODE.md`.

## Fixed

| Problem | Now |
|---|---|
| A damaged backup could be imported, and then the Mistakes, Progress or mock report page did not open. Found with 1,077 damaged files that the import accepted | The import checks mock results, mistakes and the diagnostic too, and refuses such a file. The same files give no error now |
| After a deploy that was not saved completely, the offline copy could mix two versions, and pages did not open offline (reproduced in a test) | Only a complete download changes the offline copy |
| Anyone can comment on a public issue. A stranger who copied the monitor's marker into a comment could stop the alert about an AWS change | Only texts of the monitor and the repo owner count |
| The security policy of the page allowed inline styles, and images from `data:` and `blob:` | Only files of the site itself. A test keeps it strict and refuses unsafe calls such as `innerHTML` |
| "Reset progress" kept the copy of unreadable progress | It deletes that copy too, and says so first |

## Checked, no problem found

- No key, token or private e-mail address in the files, and no known key format in the Git history.
- No third-party code: no package, no outside script, no request to another host. The site has no login and no server.
- Workflows: small permissions, no `pull_request_target`, no untrusted text in a shell command. Pull requests run read-only.
- Content and notes are shown as text. Links must be `https`.
- Actions come only from GitHub (`actions/*`) and use version tags. That is accepted: fixed commit IDs would need regular updates by hand.

## Known limits

- All GitHub Pages sites of one account share one browser storage. Another project page under `ramanandpatil.github.io` could read or change the progress. Only an own domain separates them.
- GitHub Pages cannot send security headers, so the policy is in `index.html`. It cannot forbid that another site shows this one in a frame.

## Not verified

- GitHub settings for Actions and the Pages environment: a cloud session cannot read them.
- Safari, Firefox, a real phone, and the changed files on the live site.
- The first scheduled monitor run, due Monday 28 December 2026, 09:13 IST.

## Ideas, most valuable first

1. Protect `main` against force pushes and deletion. Do not require pull requests, because that blocks the monitor.
2. Combine progress from two devices on import. Today a file replaces everything.
3. Run the browser tests on every pull request (needs Playwright on GitHub).
4. Run the link check every month, and open an issue for dead links.
5. Warn in `npm run validate` when a source link is not on an approved host.
6. Move the site to an own domain.

## Where a references section fits

`sourceList()` in `js/pages/quiz.js` already shows the sources of lessons, questions, comparisons and cheat sheets, from `sourceUrls`. Move it to `js/core/ui.js` and extend it there, so every page changes at once. Two points:

- It shows bare addresses. Page titles, or sources for one section of a lesson, need a new optional field in `CONTENT_SCHEMA.md` and `validate.mjs`. Ramanand must approve that.
- Its label says "AWS sources", but some links are not AWS, for example `www.appsflyer.com` and `www.business.qld.gov.au`. Show AWS links and other links apart.

## Follow-up: ideas 2, 3 and 4 are built

- **Combine progress:** the rules are in `js/core/merge.js`. Both devices end with the same data, and combining twice changes nothing. A running mock is not copied, because it would end on both devices.
- **Browser tests on every pull request:** the job `browser` in `validate.yml`. Playwright is installed only there, in a fixed version.
- **Monthly link check:** `scripts/check-links.mjs`. Only a page that answers 404 or 410 three times counts as dead and opens an issue. When more than a quarter of the links cannot be opened, the run fails and reports nothing.
- **Fixed on the way:** the message "No connection to the site" could stay for up to a minute after the connection was back, because each file of a page made the site wait longer.

## Plan: more time for reviews

The study plan review simulated every study day and found that reviews need more than the planned 20% of the time. `REVIEW_SHARE` is now 40%, about 103 hours in total. From 27 December 2026: 3 h a week ends 31 August 2027, 5 h ends 27 May, 6 h ends 3 May, 8 h ends 3 April. Saved progress version 5 moves a calculated target to match. A date that the learner chose stays.

## Readiness: domains over 3 mocks together

A mock has only about 9 questions in Domain 4 and in Domain 5. With 9, 2 mistakes gave 77% and failed the old rule of 85% in every mock. Ramanand decided on 27 December 2026 to add the last 3 mocks together: at most 4 mistakes in 27. The rule of 90% in each of the 3 mocks stays.

## Plan: official exam after mock 2, labs, and reserve mocks

Ramanand approved these on 27 December 2026.

- The official AWS practice exam comes after mock 2, in the plan and in the next actions of a mock report.
- Each week shows about one optional lab, once its lessons are done or planned. Labs take about 7 hours in all and are **not** in the hours of the plan, because the exam has no hands-on part.
- Every plan has 4 mocks. A mock below 90%, or a domain below 85%, adds a new mock if one exists. So mocks 5 and 6 are a reserve and do not move the target date of a new learner.

## All open requests, checked on 27 December 2026

Every "Requests" section in `docs/status/` was read again. These are done, although their file still lists them:

| From | Request | Result |
|---|---|---|
| AUDIT-QUESTIONS | Better source for F-4.1.5-05 | Done in PR 34 |
| AUDIT-QUESTIONS-2 | End of AWS Data Exchange in `services.json` and `FOUNDATION.md` | Done in PR 34 |
| COVERAGE-PLAN | 40% review time | Done, see above |
| AUDIT-A | Glossary entries, such as CNN, RNN and Small language model | All exist |
| REFERENCES | One blog link opened the Chinese AWS site | Now the English page, opened and checked |
| AUDIT-LESSONS-CARDS, REVIEW-REFERENCE | Check the sources of the questions | Done in PR 29 and PR 33 |
| CONTENT-D2, EXAM-UI, EXTRAS-UI, MOCKS-B, MONITOR, REFERENCE | Page and layout points | Done, see `AUDIT-SITE.md` |

Still marked "Verify" on the site, because no AWS page settles them: three guide terms without a definition ("using multiple comments", "discovery", "task engineering"), card F-4.2.4-07 and the tab names in LAB-09. No question depends on them.

The rule "Require deployments to succeed" on `main` blocks the exam monitor. A real run on 27 December 2026 was refused with "Missing successful active github-pages deployment". The rule must be off.

## Requests

None.
