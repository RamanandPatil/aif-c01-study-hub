# AIF-C01 Study Hub: rules for every thread

Static study site for the AWS AIF-C01 exam. Plain HTML, CSS and JavaScript modules. No framework, no third-party packages, no backend.

Read first: `docs/SPEC.md` (requirement), your section of `docs/WORK_PLAN.md`, `docs/CONTENT_SCHEMA.md` (data format), and `docs/status/<PACKAGE>.md` if it exists.

## Commands

| Command | Use |
|---|---|
| `npm run serve` | Site at http://localhost:8080/aif-c01-study-hub/ |
| `npm test` | All tests |
| `npm run validate` | Content rules. Must pass before every push |
| `npm run status` | Content counts against the minimum |
| `npm run smoke` | Opens every page in a browser: phone and desktop, light and dark. Needs Playwright (ready in Claude cloud sessions) |

## File ownership

- Change only the files your package owns (table in `docs/WORK_PLAN.md`), plus `docs/status/<PACKAGE>.md` and `tests/<area>/`.
- Shared files, ask Ramanand first: `index.html`, `css/base.css`, `js/core/` (except files your package owns), `syllabus.json`, `package.json`, `CLAUDE.md`, `docs/`, `scripts/`, `.github/workflows/`.
- Need a change elsewhere? Write it under "Requests" in your status file. Do not make it.

## Content

- IDs: `L-1.1.1`, `C-1.1.1-01`, `F-1.1.1-01`, `Q-1.1.1-01`, `DG-01`, `M1-Q01`, `T1-Q01`. The rest are in the schema. Never rename or reuse an ID. Set `"retired": true` instead of deleting.
- Official AWS pages beat memory. Could not check a fact? Set `status` to `needs-review`. Never invent a service, limit, price or link.
- Questions are original. Never name an option by its letter. Solve each one again with the answer hidden.
- Objective 1.1.1 is the quality standard.
- `docs/status/FOUNDATION.md` lists AWS service changes that break older study material.

## Site code

- A page is `js/pages/<id>.js` with `export async function render(root, ctx)`. The contract is at the top of `js/core/router.js`.
- Build DOM with `h()` from `js/core/ui.js`. Never use `innerHTML`.
- Load data only with `js/core/data.js`. Let its errors reach the router: it shows the message.
- Save progress only with `store.update()`. New format: raise `VERSION` and add a migration.
- Relative links only. Routes are hashes: `#/learn/1.1.1`. Use the CSS variables in `base.css`.
- Phone first at 380 px, tap targets of 44 px, both themes, keyboard use, correct or wrong shown by icon and text too.

## Git

- Branch from the latest `main`, named after your package. One PR. Never push to `main`, force-push or merge.
- Never commit keys, tokens or personal data. This repo is public.

## Before you say "done"

1. Run `npm test`, `npm run validate` and `npm run status`, and show the summary lines.
2. Site work: run `npm run smoke`, and look at the page yourself.
3. Content work: every question solved again, every mismatch fixed.
4. Check the "Done when" list. Say "tested" only for what you ran.
