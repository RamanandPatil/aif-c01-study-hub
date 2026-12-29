# AUDIT-MAIN: status

Last updated: 2026-12-29

Review of `main` at d6f9104, after two direct commits: 8f76325 (offline fetch, backup checks, mock report time) and d6f9104 (`.gitignore`).

## Fixed

| Problem | Now |
|---|---|
| A backup with a damaged place in a running mock, such as question 1.5, passed the new import check, and then that mock did not open | It opens at the nearest question |
| Q-3.3.1-08 and M1-Q59 were the same question with the words in another order, so mock 1 was not fully new | Q-3.3.1-08 is retired. Q-3.3.1-09 asks about the limit of a distilled model. A test refuses such a pair in future |
| On the Mock exam page, the buttons "Repeat" and "Last report" had other names for screen readers and voice control (WCAG 2.5.3) | The names start with the text on the button |

## Checked, no problem found

- Both commits: the new checks accept the data that the site itself saves, and the old data formats still upgrade.
- All tests and all six browser tests.
- Accessibility with axe-core 4: 28 pages with saved progress, phone and desktop, light and dark. It was run by hand and is not part of the repo.
- Live site: every file equals `main`, all 20 pages open without an error, and 6 pages also open offline (Chromium).
- The correct option is the longest one in about 25% of single-answer questions, as chance would give with 4 options.
- The exam monitor saved and deployed its scheduled run of 28 December.

## Not verified

- A real phone, Safari and Firefox.
- The facts and answers of all questions were not checked again: the content did not change since `AUDIT-QUESTIONS-2.md` and `MOCKS-C.md`.

## Requests

None.
