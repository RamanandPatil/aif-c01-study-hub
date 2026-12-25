// First version. The ENGINE package builds this page.
import { loadSyllabus } from '../core/data.js';
import { mastery } from '../core/review.js';
import { store } from '../core/store.js';
import { answerSheet, comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const syllabus = await loadSyllabus();
  comingSoon(root, page);
  root.append(
    h('h2', { class: 'sheet-title' }, 'Your answer sheet'),
    h('p', {}, 'One bubble for each of the 69 objectives. A bubble fills in when you master its objective.'),
    answerSheet(syllabus, (id) => mastery(store.get(), id).state, {
      empty: 'not started', part: 'started', full: 'mastered',
    }),
  );
}
