# AUDIT-SITE: status

Last updated: 2026-12-26

## Done

| Check | Result |
|---|---|
| 281 addresses, each on a 380 px phone and on desktop, in light and dark theme, with saved progress | Passed after the fixes |
| Contrast, tap targets, headings, names of controls, repeated IDs, sideways scrolling | Passed after the fixes |
| Keyboard only: Tab and Shift+Tab on all 20 pages, phone and desktop | Passed after the fixes |
| Offline: every page after one visit, a dead connection, a new deploy | Passed |
| A content update (question removed, retired, reworded, added) keeps all saved progress | Passed |
| 332 links inside the site | No dead link |
| Outside links | 26 of 434 pages opened, all fine. See "Not verified" |
| Exam monitor | Last successful run on 25 December 2026, all 12 pages read. Both runs so far were started by hand |

## Fixed

- Keyboard: the top bar could cover the focused link, date fields showed no focus, and the phone menu stayed open behind the page.
- Diagrams fit on phones from 320 px, up to the 38 characters that the validator allows.
- One date format on every page. The search hint is readable in the dark theme. A chosen checkbox shows a tick.
- Service pages skipped a heading level. The iPhone home screen has an icon.
- A mistake on an objective that AWS removed can no longer block the readiness gate.
- `tests/extras/browser.mjs` expected 67 services. It now reads the number from the data.
- README: written for the finished site.

## Requests closed

| From | Request | Result |
|---|---|---|
| CONTENT-D2 | Diagrams too wide on a phone | Fixed in `base.css` |
| EXAM-UI | Today shows a running mock | Done, also the report when the time ran out |
| EXAM-UI | "I have read this" on Updates | Done. Progress and Updates share `markRead()` |
| EXTRAS-UI | Offline message | Done. The service worker tells the page when it used the saved copy |
| EXTRAS-UI | Comment about `sessions` in `store.js` | Done |
| MOCKS-B | Oval answer buttons | Now round |
| MONITOR | Status fields in `CONTENT_SCHEMA.md` | Added |
| CONTENT-D1 | Show "AWS Quick" too | The service page and lessons name both. `syllabus.json` keeps the exam guide name |

## Next

Nothing in this package. The check of every requirement in the spec follows in its own thread.

## Requests

None.

## Not verified

- 408 outside pages were not opened in this audit. The cloud session cannot reach AWS with a script. The content packages opened their sources while writing, but no script has checked every link.
- A scheduled run of the monitor. The first one is due on Monday 28 December 2026 at 09:13 India time.
- The live site, a real phone, iPhone Safari and a real printer. All browser tests used Chromium against the local files.
