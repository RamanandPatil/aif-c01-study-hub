# AUDIT-CODE: status

Last updated: 2026-12-26

Review of all code (site, scripts, validators, tests, workflows, exam monitor) and of the Plan page.

## Fixed

| Problem | Now |
|---|---|
| A mistyped exam date, such as year 9999, froze the Plan page. If it was saved, the page froze again on every visit | Dates more than 5 years away are refused, and the plan has a limit |
| After unreadable progress, an import was not always saved, and the warning stayed | The import is saved and the warning ends. The unreadable copy can be downloaded in Settings |
| Damaged saved data could break the Quiz and Labs pages | The damaged part is ignored |
| Opening a data file in its own tab replaced the offline home page with that file | Only the home page can fill that place |
| A failed download of page code could not be retried in Safari and Firefox | "Try again" reloads the site |
| Today kept yesterday's list, and could tick a step for the wrong day, when the app stayed open overnight | It reloads on a new day, and steps count for the real current day |
| The advised weekly hours did not work in 316 of 6,972 short-date cases | The advice always works. If no number of hours works, only a later date is advised |
| Search did not work before iOS 17.4, and "LLMs" did not find "LLM" | Both work |
| A failed save was shown only in Settings | Every page shows it at once |
| The practice exam in the plan had no link | It links to the official AIF-C01 page on AWS Skill Builder |

Also: the site asks the browser to keep saved progress, and Settings explains Safari's 7-day deletion.

## Checked, no problem found

- Plan: 77 hours in total. Start on 26 December 2026: 2 h a week ends 29 September 2027, 3 h ends 1 July, 4 h ends 17 May, 5 h ends 20 April.
- Tests pass in the time zones of Kolkata and Los Angeles, and with the clock 100 and 700 days ahead.
- Secrets, text handling in pages, content security policy, workflow permissions, validators and the exam monitor.
- A detected exam change does not block the deploy (simulated).
- Live site on 26 December 2026, before these fixes: all 117 files load, and the 10 main pages open without an error.
- Accessibility scan of 29 pages, phone and desktop, light and dark: one finding, two search areas with the same name. Fixed.

## Not verified

- A real phone, and Safari or Firefox. The browser tests run in Chromium.
- Offline use on the live site. The browser used there does not allow service workers on any site tried. Offline use passes in the local tests.
- The first scheduled monitor run, due Monday 28 December 2026, 09:13 IST.

## Requests

None.
