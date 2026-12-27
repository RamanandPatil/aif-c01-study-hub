# ENGINE: status

Last updated: 2026-12-25

## Done

- Pages: Today, Diagnostic, Plan, Learn, Notes, Flashcards, Quiz, Mistakes, Settings.
- `store.js`: format version 2 with an upgrade from version 1, checks on every imported entry, safe with two open tabs, a clear message when saving fails.
- `review.js`: spaced review, mastery, mistakes, weak objectives, recall and mixing of topics.
- 20 diagnostic questions, 4 / 5 / 5 / 3 / 3. 16 multiple choice, 4 multiple response. Style: 5 recall, 11 scenario, 4 comparison.
- Export and import of progress, export of cards to Anki, and the five buttons that copy a prompt for Claude.
- Study goal: start date, weekly hours and target date, all editable on Plan and in Settings. The defaults are today and 3 hours a week. The site calculates the target, and it moves with the start date and the hours. Turn the calculation off to enter a booked date, which never moves: the weekly hours are calculated backwards (`hoursFor`). The page follows the form before it is saved. Progress format version 3 adds `plan`, version 4 adds `plan.entered` and replaces the old default start.
- Tests: `tests/engine/*.test.mjs` run with `npm test`. `node tests/engine/browser.mjs [folder]` plays a learner's first days in a real browser (needs Playwright).

## Next

Nothing in this package. Waiting for review.

## Decisions

| Decision | Reason |
|---|---|
| Shared parts (question player, copy button, topic list) are exported from `js/pages/quiz.js`, with their styles in `css/pages/quiz.css` | ENGINE does not own `js/core/`. Other pages may import them: `playQuestions`, `resultView`, `questionReview` |
| Only a review that is **due** moves an item to the next gap. "Again" always counts | Five answers in one evening are not five reviews |
| A mistake is fixed by a correct answer, not a guess, to a **different** question in a retest, or to the same question on a later day | The same question on the same day only tests short-term memory |
| Practice questions and cards get spaced reviews. Diagnostic, mock and check questions do not | The spec says mock and diagnostic questions are never used elsewhere. If no practice question exists for an objective yet, a retest falls back to the original question |
| New cards enter the reviews when their lesson is complete, at most 20 a day | Cards about topics I have not read are guesses |
| The diagnostic runs once | The answers are easy to remember, so a second score means nothing |
| The plan keeps the order of the exam guide. Domains below 50% in the diagnostic get 25% more time, from 80% they get 20% less | Every objective must be taught anyway for the readiness gate |
| Plan estimates: 40 minutes for a lesson with its practice, 2.5 hours for a mock with its review, 40% of the time for daily reviews (20% until 27 December 2026) | My estimates, not AWS numbers. The page says so. Change `MINUTES` in `plan.js` |
| A calculated target date is saved, not calculated again every day | If it moved every day, the plan could never tell me that I am late |
| Without a saved goal the plan starts today, and from the first day of study it starts on that day | A default start must not move forward each day while I am already studying |
| A saved start of 1 January 2027 (the old default) moves to the day of the last change, once, if that day is earlier | Ramanand asked for the current date as default. The site cannot know if the date was typed or the default |
| Values I type are kept when the target calculation is switched on or off. A new exam date calculates new hours, a new start does so only if I did not type the hours | Ramanand asked that switching overwrites nothing |
| A calculated target date has one spare week | One missed week is normal |
| After the first week a quiz takes about 3 in 10 questions from older topics. A checkbox turns it off | "Mix topics in every quiz" |

## For other packages

- Read the start date, weekly hours and exam date with `goalOf(progress)` from `review.js`. `progress.settings.examDate` is null until the learner saves a goal or finishes the diagnostic.
- EXAM-UI: save each mock answer with `recordAnswer(progress, { question, selected, confidence: null, source: 'mock' })` from `review.js`, inside `store.update()`. It fills attempts and Mistakes. `progressText()` in `today.js` makes the text for "Copy progress for Claude".
- EXTRAS-UI: `reviews[id].lapses` counts how often a card went back to day 1. Use it for "my weakest cards". For Compare questions use `recordAnswer` with source `compare`.

## Requests

None.

## Facts not verified

None. The facts in the diagnostic were checked against the linked AWS pages on 2026-12-25. The answers were solved again by the same author, so AUDIT-C should still solve them without seeing them.
