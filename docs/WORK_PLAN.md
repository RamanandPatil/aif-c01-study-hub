# AIF-C01 STUDY HUB: WORK PLAN

The full requirement is in `docs/SPEC.md`. This file splits it into packages that threads can build at the same time without touching the same files.

**Status, 26 December 2026:** all seven waves are merged. The packages below are a record of how the site was built. The file ownership still applies.

# WAVES

Start a wave only when the packages it depends on are merged to `main`. In the project conversation, type the command.

| Command | Packages that run together | Needs |
|---|---|---|
| `wave 1` | FOUNDATION (alone) | Nothing |
| `wave 2` | ENGINE, MONITOR, CONTENT-D1 | FOUNDATION |
| `wave 3` | CONTENT-D2, CONTENT-D3A, CONTENT-D3B | FOUNDATION |
| `wave 4` | CONTENT-D45, REFERENCE, EXAM-UI | FOUNDATION, and ENGINE for EXAM-UI |
| `wave 5` | MOCKS-A, MOCKS-B, EXTRAS-UI | All CONTENT packages, and REFERENCE |
| `wave 6` | AUDIT-A, AUDIT-B, AUDIT-C | Everything above |
| `wave 7` | AUDIT-SITE (alone) | Wave 6 |

I can start studying D1 when wave 2 is merged.

# WHO OWNS WHICH FILES

A thread changes only its own files, plus its own `docs/status/<PACKAGE>.md` and its own `tests/<area>/`.

| Package | Owns |
|---|---|
| FOUNDATION | Everything, because it runs alone. Afterwards nobody changes the shared files without asking me: `index.html`, `css/base.css`, `js/core/`, `syllabus.json`, `package.json`, `CLAUDE.md`, `docs/`, `scripts/validate-content.mjs`, `scripts/status.mjs`, `deploy.yml`, `validate.yml` |
| ENGINE | `js/core/store.js`, `js/core/review.js`, and the page files for today, diagnostic, plan, learn, notes, flashcards, quiz, mistakes, settings. Also `data/diagnostic.json` |
| MONITOR | `monitor/`, `scripts/check-exam-updates.mjs`, `exam-monitor.yml`, `data/monitor-status.json`, `data/changelog.json`, `data/review-flags.json`, page files for updates |
| CONTENT-D1 | `data/lessons/`, `data/flashcards/`, `data/questions/` for tasks 1.1, 1.2, 1.3 |
| CONTENT-D2 | The same folders, tasks 2.1, 2.2, 2.3 |
| CONTENT-D3A | The same folders, tasks 3.1, 3.2 |
| CONTENT-D3B | The same folders, tasks 3.3, 3.4 |
| CONTENT-D45 | The same folders, tasks 4.1, 4.2, 5.1, 5.2 |
| REFERENCE | `data/services.json`, `comparisons.json`, `glossary.json`, `cheatsheets.json`, `mnemonics.json`, `labs.json`, `beyond.json` |
| EXAM-UI | Page files for mock and progress, `js/core/scoring.js`, `js/core/readiness.js` |
| MOCKS-A | `data/mocks/mock-1.json`, `mock-2.json` |
| MOCKS-B | `data/mocks/mock-3.json`, `mock-4.json` |
| EXTRAS-UI | Page files for compare, services, cheat sheets, memory, labs, beyond, final 48 hours, search. Also `sw.js`, `manifest.webmanifest`, `icons/` |
| AUDIT-A | Content files for D1 and D2 |
| AUDIT-B | Content files for D3 |
| AUDIT-C | Content files for D4 and D5, all mocks, the diagnostic, and the REFERENCE files |
| AUDIT-SITE | All site code, `README.md` |

"Page files" means `site/js/pages/<page>.js` and `site/css/pages/<page>.css`.

# PACKAGES

Each block can also be pasted by itself into a new thread or a separate session.

## FOUNDATION

```
You are working on package FOUNDATION. You run alone, and every later thread
builds on your work, so correctness matters more than speed.

First: check the AWS revisions page. If the exam guide is newer than 1.2, tell
me what changed and wait. Then look at the repo and show me a short plan.

Build:
1. Copy the two project files into the repo as docs/SPEC.md and
   docs/WORK_PLAN.md, without changing the text.
2. CLAUDE.md: under 60 lines. Commands, file ownership, ID patterns, the
   checks to run before "done", and links to the docs.
3. docs/CONTENT_SCHEMA.md: the exact format of every data file, with one
   complete example of each.
4. site/data/syllabus.json with all 5 domains, 14 tasks and 69 objectives.
5. The site shell: router with every page registered, menu, search box, light
   and dark theme, base styles, loading, empty and error states, footer. Each
   page has its own small file that shows "Coming soon".
6. js/core/: data loader, UI helpers, and a first version of store.js,
   review.js, scoring.js and readiness.js with clear function signatures.
7. One complete sample objective, 1.1.1: lesson, 4 cards, 5 questions. This
   is the quality standard that every content thread must match. Set task
   1.1 to "complete": false.
8. scripts/validate-content.mjs, scripts/status.mjs, tests, deploy.yml,
   validate.yml, package.json with all commands, and starting versions of
   every other data file, so nothing fails to load.
9. README.md with the first-time setup steps from the spec.

Done when: npm test, npm run validate and npm run status pass; every page
opens under the /<repo-name>/ sub-path; refreshing any page works; a broken
data file shows a clear message; the site works at 380 pixels wide. Then open
the PR and tell me the exact steps to turn on GitHub Pages.
```

## ENGINE

```
You are working on package ENGINE: the study features of the website.

Build these pages from docs/SPEC.md: Today, Diagnostic, Plan, Learn, Notes,
Flashcards, Quiz, Mistakes, Settings. Also build the progress store, spaced
review, mastery rules, export and import, Anki export, and the buttons that
copy a prompt for Claude.

Write the 20 diagnostic questions in data/diagnostic.json
(4 / 5 / 5 / 3 / 3 by domain, IDs DG-01 to DG-20).

Use the sample objective 1.1.1 for testing. Other content arrives from other
threads, so every page must work with little or missing content.

Done when: I can finish a lesson, review cards, take a quiz, see mistakes,
and export then import progress on another browser; tests cover review dates,
marking of multiple-response questions, mastery, import, and upgrade of old
progress data.
```

## MONITOR

```
You are working on package MONITOR: the exam update checker.

Build Layer 1 of "EXAM UPDATE MONITOR" in docs/SPEC.md, plus the Updates page.
Handle every trap listed there. In particular: start deploy.yml after the
monitor commits, treat an error page as a failed check, and never raise an
issue on the first run.

Test every source URL from this session. If the network blocks AWS here, say
so, test with saved sample pages, and tell me to run the workflow by hand on
GitHub after the merge to prove it.

Done when: tests pass for no change, new version, changed objective, service
added, error page and empty page; --dry-run changes nothing; the Updates page
shows the last check and warns after 7 days without a successful one; and you
give me steps to run it once on GitHub and what I should see.
```

## CONTENT-D1

```
You are working on package CONTENT-D1: Fundamentals of AI and ML.
Tasks 1.1, 1.2, 1.3. 17 objectives.
Minimum: 17 lessons, 68 flashcards, 85 practice questions.
```

Then add the CONTENT RULES block below.

## CONTENT-D2

```
You are working on package CONTENT-D2: Fundamentals of GenAI.
Tasks 2.1, 2.2, 2.3. 14 objectives.
Minimum: 14 lessons, 56 flashcards, 70 practice questions.
```

Then add the CONTENT RULES block below.

## CONTENT-D3A

```
You are working on package CONTENT-D3A: Applications of Foundation Models,
design and prompt engineering.
Tasks 3.1, 3.2. 11 objectives.
Minimum: 11 lessons, 44 flashcards, 55 practice questions.
```

Then add the CONTENT RULES block below.

## CONTENT-D3B

```
You are working on package CONTENT-D3B: Applications of Foundation Models,
training, fine-tuning and evaluation.
Tasks 3.3, 3.4. 8 objectives.
Minimum: 8 lessons, 32 flashcards, 40 practice questions.
```

Then add the CONTENT RULES block below.

## CONTENT-D45

```
You are working on package CONTENT-D45: Responsible AI, and Security,
Compliance and Governance.
Tasks 4.1, 4.2, 5.1, 5.2. 19 objectives.
Minimum: 19 lessons, 76 flashcards, 95 practice questions.
```

Then add the CONTENT RULES block below.

## CONTENT RULES (for every CONTENT package)

```
Read docs/SPEC.md (CONTENT REQUIREMENTS), docs/CONTENT_SCHEMA.md and the
sample objective 1.1.1. Match its quality.

Work on one task statement at a time:
1. Check the facts in current AWS documentation. Save the source links.
2. Write the lessons, then the cards, then the questions.
3. Solve every question again without looking at the saved answer. Rewrite
   any question where more than one option could be defended.
4. Run npm run validate and npm run status.
5. Set the task to "complete": true only when it meets the minimum.
6. Commit, push, and update your status file.

Before you write all the content, finish one objective, show me the lesson
and its questions, and continue unless I stop you.

Done when: every task you own is complete, validation passes, and your status
file lists every fact marked needs-review.
```

## REFERENCE

```
You are working on package REFERENCE: services, comparisons, glossary, cheat
sheets, mnemonics, labs and beyond-the-exam topics.

- One entry for every in-scope service in the spec.
- One comparison for every line in "Commonly confused sets", with the
  deciding clue and 3 test questions.
- 5 domain cheat sheets and 1 full sheet. Each fits one printed page.
- Labs: check the current cost of each service. Give a cost warning and full
  clean-up steps. Prefer labs that are free or cost very little.
- Label every topic in beyond.json [BEYOND EXAM].

Done when: validation passes, and your status file lists every fact marked
needs-review.
```

## EXAM-UI

```
You are working on package EXAM-UI: the mock exam page and the progress page.

Build the timer, question navigator, flag for review, auto-submit, recovery
after a page refresh, results report, mastery map, score history and the
readiness gate, all from docs/SPEC.md. Use a small test mock from your tests
folder, because the real mocks arrive from other threads.

The timer must stay correct when the phone locks or the tab sleeps. Use the
start time, not a counter.

Done when: a full mock can be taken, refreshed in the middle, submitted and
reviewed on a phone; tests cover scoring, time out and every readiness rule.
```

## MOCKS-A

```
You are working on package MOCKS-A: mock-1.json and mock-2.json.
Two mocks of 65 original questions, each split 13 / 16 / 18 / 9 / 9.

Use business settings from banking, retail, healthcare and travel. Read the
practice and diagnostic questions first, so you do not repeat a scenario.
Cover as many different objectives as you can. Match the level of the real
exam: foundational, but with careful wording.

Finish one domain at a time. Re-solve everything with the answers hidden.
Done when: validation passes and you report how many answers you corrected.
```

## MOCKS-B

```
You are working on package MOCKS-B: mock-3.json and mock-4.json.
Two mocks of 65 original questions, each split 13 / 16 / 18 / 9 / 9.

Use business settings from manufacturing, media, education, insurance and the
public sector. Read the practice and diagnostic questions first, so you do not
repeat a scenario. Make mock-4 slightly harder than the real exam.

Finish one domain at a time. Re-solve everything with the answers hidden.
Done when: validation passes and you report how many answers you corrected.
```

## EXTRAS-UI

```
You are working on package EXTRAS-UI: Compare, Services, Cheat sheets, Memory,
Labs, Beyond, Final 48 hours, Search, and offline use.

Follow docs/SPEC.md. Online, content always comes from the network first, so I
never study old content.

Done when: cheat sheets print cleanly on A4; search finds lessons, services,
glossary terms and cards; the site installs on a phone and works offline after
the first visit; a new deploy replaces the old version.
```

## AUDIT-A, AUDIT-B, AUDIT-C

```
You are working on package AUDIT-<A, B or C>. You did not write this content.
Your job is to find what is wrong with it. Assume mistakes exist.

1. Hide the saved answers. Solve every question yourself, then compare.
2. Check every service fact against current AWS documentation.
3. Look for: more than one defensible answer, clues that give the answer
   away, repeated scenarios, outdated service names, weak explanations.
4. Clear needs-review only after you check the fact.
5. Fix what you find. Keep the IDs.

Report: items checked, answers corrected, facts corrected, items still not
verified, and the 3 weakest objectives.
```

## AUDIT-SITE

```
You are working on package AUDIT-SITE: the final check of the whole website.

Test every page as a first-time user, on a 380-pixel screen and on desktop,
in light and dark theme, with keyboard only, and offline. Check that progress
survives a content update. Check every link. Resolve the open "Requests" in
docs/status/. Confirm that the monitor ran in the last 7 days.

Fix what you find, update the README, and give me a short report: what you
tested, what you fixed, and what remains.
```

# WEEKLY CLAUDE CHECK (OPTIONAL)

The GitHub script finds changes. This check tells me in plain words what they mean. After wave 2 is merged, paste this into the project conversation:

```
Create a scheduled task for every Saturday at 9:20 AM India time:

Check for changes to the AWS Certified AI Practitioner (AIF-C01) exam.
1. Open https://docs.aws.amazon.com/aws-certification/latest/ai-practitioner-01/aif-01-revisions.html
   and note the newest version and date.
2. In the repo, read site/data/monitor-status.json and the open issues
   labelled "exam-update" and "monitor-broken". Compare the guide version
   with the one on the site.
3. Check https://aws.amazon.com/certification/coming-soon/ for news about the
   AI Practitioner exam.
4. Report in under 150 words: current version, what changed, whether my study
   content is out of date, and whether the monitor ran in the last 7 days.
   If nothing changed, say so in one line.
Do not change the repo. If content needs updating, tell me to type
"check-updates".
```
