// First version. The ENGINE package builds this page.
import { indexSyllabus, loadFlashcards, loadSyllabus } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page, params }) {
  const syllabus = indexSyllabus(await loadSyllabus());
  const taskId = params[0]?.split('.').slice(0, 2).join('.') ?? '1.1';
  const task = syllabus.task(taskId);
  if (!task) {
    comingSoon(root, page, h('p', {}, `There is no task ${taskId} in the syllabus.`));
    return;
  }
  const { items } = await loadFlashcards(taskId);
  comingSoon(root, page, h('p', {}, `Cards ready for task ${task.id}, ${task.title}: ${items.length}.`));
}
