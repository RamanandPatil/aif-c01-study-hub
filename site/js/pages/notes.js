// #/notes is the list of tasks, #/notes/1.1 the short notes of one task and the learner's own notes.
import { active, indexSyllabus, loadLessons, loadSyllabus } from '../core/data.js';
import { mainObjective } from '../core/ids.js';
import { sourceList } from '../core/references.js';
import { store } from '../core/store.js';
import { emptyState, h, inline, pageHeader, verifyBadge } from '../core/ui.js';
import { reviewFlags, save } from './quiz.js';

const SAVE_DELAY = 600;

function ownNotes(taskId) {
  const status = h('p', { class: 'note-status', role: 'status' });
  const area = h('textarea', { id: 'own-notes', rows: 8, 'aria-describedby': 'own-notes-help' });
  area.value = store.get().notes[taskId] ?? '';
  let timer = null;
  const flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    const saved = save((progress) => {
      if (area.value.trim()) progress.notes[taskId] = area.value;
      else delete progress.notes[taskId];
    });
    status.textContent = saved ? 'Saved on this device.' : 'Not saved. See Settings for the reason.';
  };
  area.addEventListener('input', () => { status.textContent = ''; clearTimeout(timer); timer = setTimeout(flush, SAVE_DELAY); });
  area.addEventListener('blur', flush);
  // A phone may close a hidden tab at any time.
  document.addEventListener('visibilitychange', flush);
  window.addEventListener('pagehide', flush);
  return {
    element: h('section', {}, h('h2', {}, h('label', { for: 'own-notes' }, 'My notes')),
      h('p', { id: 'own-notes-help' }, 'Saved while you type, on this device only.'), area, status),
    cleanup() {
      flush();
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    },
  };
}

export async function render(root, { page, params }) {
  const syllabus = await loadSyllabus();
  const { tasks, task: findTask } = indexSyllabus(syllabus);
  if (!params[0]) {
    const { notes } = store.get();
    root.append(pageHeader(page.title, page.about), ...syllabus.domains.map((domain) => h('section', {},
      h('h2', { class: 'domain-title' }, `${domain.id} ${domain.title}`),
      h('ul', { class: 'task-links' }, domain.tasks.map((task) => h('li', {}, h('a', { href: `#/notes/${task.id}` },
        h('span', {}, `${task.id} ${task.title}`), notes[task.id] && h('span', { class: 'badge' }, 'My notes'))))))));
    return undefined;
  }
  const task = findTask(params[0].split('.').slice(0, 2).join('.'));
  if (!task) {
    root.append(pageHeader(page.title), emptyState({ title: 'No such task', message: `The exam guide has no task "${params[0]}".`, action: h('a', { class: 'button', href: '#/notes' }, 'See all notes') }));
    return undefined;
  }
  const [file, flags] = await Promise.all([loadLessons(task.id), reviewFlags()]);
  const lessons = new Map(active(file.items).map((lesson) => [mainObjective(lesson), lesson]));
  const missing = task.objectives.filter((objective) => !lessons.has(objective.id));
  const own = ownNotes(task.id);
  const position = tasks.findIndex((entry) => entry.id === task.id);
  root.append(
    h('p', { class: 'crumb' }, h('a', { href: '#/notes' }, 'Notes'), ` / Task ${task.id}`),
    h('h1', {}, task.title),
    ...task.objectives.filter((objective) => lessons.has(objective.id)).map(({ id }) => {
      const lesson = lessons.get(id);
      return h('section', { class: 'note' },
        h('h2', {}, h('a', { href: `#/learn/${id}` }, `${id} ${lesson.title}`), ' ', verifyBadge(lesson, flags)),
        h('p', {}, inline(lesson.oneSentence)),
        h('ul', {}, lesson.rememberThis.map((text) => h('li', {}, inline(text)))),
        h('p', {}, h('strong', {}, 'Memory hook: '), inline(lesson.memoryHook)),
        sourceList(lesson.sourceUrls));
    }),
    ...(missing.length ? [h('p', { class: 'state' }, `Not written yet: ${missing.map((objective) => `${objective.id} ${objective.title}`).join(', ')}.`)] : []),
    own.element,
    h('nav', { class: 'row between', 'aria-label': 'Tasks' },
      tasks[position - 1] && h('a', { class: 'button button-quiet', href: `#/notes/${tasks[position - 1].id}` }, `Previous: ${tasks[position - 1].id}`),
      tasks[position + 1] && h('a', { class: 'button button-quiet', href: `#/notes/${tasks[position + 1].id}` }, `Next: ${tasks[position + 1].id}`)));
  return own.cleanup;
}
