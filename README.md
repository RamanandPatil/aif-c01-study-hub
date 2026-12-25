# AIF-C01 Study Hub

A free study website for the **AWS Certified AI Practitioner (AIF-C01)** exam.

**Live site:** https://ramanandpatil.github.io/aif-c01-study-hub/

> Status: under construction. The site shell and one sample objective (1.1.1) are ready. Run `npm run status` for exact counts.

## What it will have

- Lessons for all 69 study objectives of exam guide version 1.2
- Flashcards with spaced review
- Practice quizzes and four full mock exams
- Cheat sheets and service comparisons
- Progress tracking, saved only in your browser
- Exam guide checks three times a week

## First-time setup

1. **Create the repo and make it public.** GitHub Pages needs a public repo on the free plan.
2. **Turn on GitHub Pages.** Open **Settings > Pages**. Under **Build and deployment > Source**, choose **GitHub Actions**.
3. **Merge the first pull request.** Open the **Actions** tab and wait for the **Deploy** run to turn green. Then open the live site.
4. **Save the starting snapshots.** Open **Actions > Exam monitor > Run workflow**. This workflow arrives with the MONITOR package, so it is not in the list before that.
5. **Turn on alerts.** Choose **Watch > All activity** on the repo page, or check **Settings > Notifications** in your GitHub account. This way you hear about exam change issues.

If the Deploy run fails at the "deploy" step, check step 2 first. Then open the failed run and choose **Re-run jobs**.

### If you protect the main branch

The exam monitor saves its results with a commit to `main`. A branch rule that requires pull requests can block that commit. Leave `main` without that rule, or let GitHub Actions bypass it.

## Use it on your computer

You need [Node.js](https://nodejs.org/) 22 or newer. There is nothing to install.

```
npm run serve       open the site at http://localhost:8080/aif-c01-study-hub/
npm test            run the tests
npm run validate    check all content files
npm run status      count content against the minimum amounts
npm run smoke       open every page in a browser (needs Playwright)
```

## How it is built

| Folder | What is inside |
|---|---|
| `site/` | The website. Only this folder is published |
| `site/data/` | All content, as JSON files |
| `scripts/` | Checks and tools |
| `tests/` | Tests |
| `docs/` | [Specification](docs/SPEC.md), [work plan](docs/WORK_PLAN.md), [content format](docs/CONTENT_SCHEMA.md), status of each package |

To change content, edit the JSON file, run `npm run validate`, and open a pull request. Every pull request is checked. A merge to `main` publishes the site. If a check fails, the old site stays live.

## Your progress

Progress stays in one browser on one device. It is lost if you clear the browser data.

## Disclaimer

This is an independent study project. It is not affiliated with or endorsed by
AWS. All questions are original and are not taken from the real exam. Always
check the official AWS exam guide.
