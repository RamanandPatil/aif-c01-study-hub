# EXTRAS-UI: status

Last updated: 2026-12-26

## Done

- Pages: Compare, Services, Cheat sheets, Memory, Labs, Beyond, Final 48 hours, Search.
- Offline use (`sw.js`): the first visit saves the whole site. Online, every file comes from the network first. A new deploy replaces the saved copy.
- Install on a phone: `manifest.webmanifest` with PNG icons of 192 and 512 pixels, and a maskable icon.
- Both requests from REFERENCE: cheat sheets print in two columns, and each lab shows its cost above the steps. Clean-up is a checklist that stays ticked.
- Tests: `tests/extras/extras.test.mjs` runs with `npm test`. `node tests/extras/browser.mjs [folder]` checks every detail page, printing, offline use and a new deploy in a real browser (needs Playwright).

## Next

Nothing in this package.

## Decisions

| Decision | Reason |
|---|---|
| `FILES` in `sw.js` is a list written by hand. A test fails when it does not match the `site/` folder | A new file must be added there, or it is missing offline. `deploy.yml` belongs to another package |
| The whole site is saved at the first visit | Every page must work offline, also one that was never opened |
| The saved copy is used when the network fails, answers with a server error, or gives no answer for 8 seconds | A dead connection would leave a blank page |
| Parts for the reference pages are exported from `js/pages/compare.js`, with styles in `css/pages/compare.css` | This package does not own `js/core/` |
| Tables on a phone show one row at a time, with the name of each column | Seven columns do not fit in 380 pixels |
| The clue word trainer asks me to say the answer, and I mark myself | Several answers are close to each other, so a random list of options could contain two right ones |
| The trainer is not part of spaced review | The Progress page counts every review that is due, and Today could not clear these |
| Labs, trainer and checklist save in `progress.sessions` as `labs`, `memory` and `final48` | The format allows it, so no migration is needed. Export and import keep them |
| Top traps: 20, shared 4 / 5 / 5 / 3 / 3 by exam weight. Weak objectives come first | The same split as the diagnostic |
| Printing uses 10 pt Arial | REFERENCE measured that 10.5 pt fits. 10 pt leaves room for other printers |

## Requests

1. FOUNDATION or AUDIT-SITE (`app.js`): show a short message when the site is offline, so I know that I see the saved copy.
2. FOUNDATION or AUDIT-SITE (`store.js`): add `labs`, `memory` and `final48` to the comment about `sessions`.

## Facts not verified

- The exam-day rules were read on 26 December 2026 on the AWS policy pages, the AWS FAQ and the Pearson VUE page. The AWS page accepts only the PVC Aadhaar card. Pearson VUE has a separate Aadhaar policy (PDF) that was not read.
- That the ESL extra time must be requested before booking comes from the AWS FAQ. Whether it works the same for online exams was not found.
- Not tested: installing on a real phone, and printing on a real printer or from Safari. Both were tested only with Chromium on a computer.
