# AIF-C01 Study Hub

A free study website for the **AWS Certified AI Practitioner (AIF-C01)** exam.

**Live site:** https://ramanandpatil.github.io/aif-c01-study-hub/

It follows AWS exam guide version 1.2. A script checks the official AWS exam pages three times a week.

## What is inside

| Part | Amount |
|---|---|
| Lessons, one for each objective, with a 3-question check | 69 |
| Flashcards with spaced review | More than 400 |
| Practice questions | More than 400 |
| Mock exams of 65 questions, 90 minutes | 6 |
| Free pretests of 65 questions, in place of the paid AWS tests | 2 |
| Domain tests of 20 questions, one after each domain | 5 |
| Diagnostic test | 20 questions |
| Service pages, comparisons, glossary, cheat sheets, mnemonics, labs | See the Reference menu |

`npm run status` prints the exact counts. A yellow **Verify** badge marks a fact that could not be checked on an AWS page.

## How to study with it

1. Open **Plan**. It starts with today and 3 hours a week, and calculates a target date. Change the start date or the hours, and the target moves. Exam booked? Turn off **Calculate the target date for me** and enter the date: the page then calculates the weekly hours, and you can change them. Press **Save** to rebuild the plan.
2. Open **Today** each study day and press **Start today's session**. The first session offers the diagnostic.
3. After the last lesson of a domain, take its **Domain test**. The first try is the score.
4. Take the first mock exam when all lessons are done. Only the first try of each mock counts.
5. Open **Progress** to see what is missing before you book. In the last two days, use **Final 48 hours**.
6. Open **Settings** every week and press **Export progress**. That file is your only backup.

On a phone, use **Add to Home Screen** (iPhone, in the Share menu) or **Install app** (Android). After the first visit the site also works offline, and a message tells you when you see the saved copy.

## First-time setup

1. **Create the repo and make it public.** GitHub Pages needs a public repo on the free plan.
2. **Turn on GitHub Pages.** Open **Settings > Pages**. Under **Build and deployment > Source**, choose **GitHub Actions**.
3. **Merge the first pull request.** Open the **Actions** tab and wait for the **Deploy** run to turn green. Then open the live site.
4. **Save the starting snapshots.** Open **Actions > Exam monitor > Run workflow**.
5. **Turn on alerts.** Choose **Watch > All activity** on the repo page, or check **Settings > Notifications** in your GitHub account. This way you hear about exam change issues.

If the Deploy run fails at the "deploy" step, check step 2 first. Then open the failed run and choose **Re-run jobs**.

### If you protect the main branch

The exam monitor saves its results with a commit to `main`. In **Settings > Rules > Rulesets**, use only **Restrict deletions** and **Block force pushes**. These rules block the monitor or your own merges:

- **Restrict updates** and **Require a pull request before merging**: the monitor cannot save. You also cannot approve your own pull request.
- **Require deployments to succeed**: the site is published only after a merge, so this can never pass before it.

## Use it on your computer

You need [Node.js](https://nodejs.org/) 22 or newer. There is nothing to install.

```
npm run serve       open the site at http://localhost:8080/aif-c01-study-hub/
npm test            run the tests
npm run validate    check all content files
npm run status      count content against the minimum amounts
npm run smoke       open every page in a browser: phone, desktop, light, dark (needs Playwright)
npm run monitor -- --dry-run    check the AWS exam pages, and save nothing
npm run links       open every outside link and list the dead ones
```

These tests use the site like a learner. They also need Playwright:

```
node tests/site/browser.mjs      every address: phone, desktop, light, dark, keyboard
node tests/site/flows.mjs        content updates, running mock, exam changes, offline message
node tests/engine/browser.mjs    the first days of a learner
node tests/exam/browser.mjs      a full mock exam
node tests/site/shell.mjs        menu, theme and offline shell
node tests/extras/browser.mjs    reference pages, printing, offline use
node tests/site/engines.mjs firefox    every address in Firefox. Or: safari, on a Mac. GitHub runs both for each pull request
```

## How it is built

| Folder | What is inside |
|---|---|
| `site/` | The website. Only this folder is published |
| `site/data/` | All content, as JSON files |
| `scripts/` | Checks and tools |
| `monitor/` | The exam monitor: pages to watch, and the last saved text of each page |
| `.github/workflows/` | Deploy, check of pull requests, exam monitor, link check, test in Safari and Firefox |
| `tests/` | Tests |
| `docs/` | [Specification](docs/SPEC.md), [work plan](docs/WORK_PLAN.md), [content format](docs/CONTENT_SCHEMA.md), status of each package |

To change content, edit the JSON file, run `npm run validate`, and open a pull request. Every pull request is checked, also in a browser. A merge to `main` publishes the site. If a check fails, the old site stays live. If you add a file to `site/`, add it to the list in `site/sw.js` too, or it is missing offline.

Links to AWS pages can break. On the first day of each month the **Link check** opens every outside link, and opens an issue with the label `dead-link` when a page is gone. You can also start it by hand under **Actions > Link check > Run workflow**. The run also lists links that moved or that could not be opened. A link that works can still lead to a page that says something else, so read the page before you use it as a source.

## When AWS changes the exam

The exam monitor opens a GitHub issue with the label `exam-update`, and the **Updates** page shows the change. Lessons on changed objectives get a **Verify** badge. The script never edits lessons or questions: read the issue, update the content, and open a pull request. If the last good check is more than 7 days old, the site shows a warning. Then open **Actions > Exam monitor** and look at the failed run.

## Your progress

Progress stays in one browser on one device. It is lost if you clear the browser data. Content updates do not touch it, because it is saved by content ID. To move to another device, use **Export** and **Import** in Settings.

You study on a phone and a laptop? Export on the first, import the file on the second and choose **Combine both**. Then export on the second and combine on the first. Both now have all answers, lessons, reviews, notes and mock exams. Each device keeps its own study goal, and a mock exam that is still running is not copied. **Replace it** deletes the progress of the device and uses only the file.

## Disclaimer

This is an independent study project. It is not affiliated with or endorsed by
AWS. All questions are original and are not taken from the real exam. Always
check the official AWS exam guide.
