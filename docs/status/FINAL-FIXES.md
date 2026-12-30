# FINAL-FIXES: bugs found by the final production review

Last updated: 2026-12-30

## Done

| Bug | Fix | Test |
|---|---|---|
| "Challenge this answer" named the exam of the other study hub | It names AIF-C01 | `tests/engine/pages.test.mjs`: the prompt, and every text in `site/` outside comments and `site/data` |
| The plan can ask for a mixed quiz of 30 questions (about 7.5 to under 10 hours a week), but the quiz page opened with 10 | 30 is a choice | Every length the plan can give is a choice, and a browser test opens the link |
| Today showed the newest AWS guide version as the version this site follows | It shows the version in `syllabus.json`, as Updates does | Browser test with a newer version in `monitor-status.json` |
| "Copy progress for Claude" gave a mock the UTC day, so the day before for a mock finished between 00:00 and 05:30 in India | It gives the local day | Test in the time zone Asia/Kolkata |
| The source link of Q-3.1.4-10 had moved (Amazon DocumentDB vector search) | New address, page read: it supports the answer | `npm run links` checks the links |

## Decisions

- The AWS version stays visible on Updates, with a warning when it differs from the site.

## Requests

- CLF-C02 hub: check the same four code fixes there. The code is shared.

## Not verified

- A real phone.
