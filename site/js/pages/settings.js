// Study goal, theme, and export, import or reset of progress.
import { indexSyllabus, loadSyllabus } from '../core/data.js';
import { dayString } from '../core/dates.js';
import { backupDue } from '../core/review.js';
import { ProgressError, store } from '../core/store.js';
import { h, notice, pageHeader, toast } from '../core/ui.js';
import { download } from './flashcards.js';
import { goalForm, updateTarget } from './plan.js';
import { choices, copyButton, save } from './quiz.js';
import { progressText } from './today.js';

const when = (time) => new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const lessonsIn = (progress) => Object.values(progress.lessons).filter((lesson) => lesson.completedAt).length;
const isEmpty = (progress) => [progress.lessons, progress.attempts, progress.reviews, progress.notes, progress.mocks].every((part) => Object.keys(part).length === 0);
const summary = (progress) => `${lessonsIn(progress)} lessons done, ${progress.attempts.length} answers, ${Object.keys(progress.reviews).length} items in review, last changed ${progress.updatedAt ? when(progress.updatedAt) : 'never'}`;

function exportButton(quiet = false) {
  return h('button', {
    type: 'button', class: `button${quiet ? ' button-quiet' : ''}`,
    onclick() {
      download(`aif-c01-progress-${dayString()}.json`, store.exportText(), 'application/json');
      toast('Backup downloaded. Keep it in a safe place.');
    },
  }, 'Export progress');
}

/** A question in the page. `actions`: [[label, action]], the best one first. The focus goes to it. */
function confirmBox(title, text, actions, close) {
  const heading = h('h3', { tabindex: '-1' }, title);
  const box = h('div', { class: 'state confirm', role: 'group', 'aria-label': title }, heading, text,
    h('div', { class: 'row' },
      actions.map(([label, action], i) => h('button', { type: 'button', class: `button${i ? ' button-quiet' : ''}`, onclick: action }, label)),
      h('button', { type: 'button', class: 'button button-quiet', onclick: close }, 'Cancel')));
  queueMicrotask(() => heading.focus());
  return box;
}

export async function render(root, { page }) {
  const syllabus = await loadSyllabus();
  const { objectives } = indexSyllabus(syllabus);
  const redraw = () => { root.replaceChildren(); draw(); };

  function draw() {
    const progress = store.get();
    const damaged = store.damagedText();
    const place = h('div', {});
    const problem = h('p', { class: 'form-problem', role: 'alert' });
    const file = h('input', {
      type: 'file', id: 'import-file', accept: '.json,application/json',
      async onchange() {
        problem.textContent = '';
        place.replaceChildren();
        const [chosen] = file.files;
        if (!chosen) return;
        try {
          const text = await chosen.text();
          const backup = store.readBackup(text);
          const finish = (saved, done) => {
            redraw();
            toast(saved ? done : 'Imported, but this browser could not save it.');
            root.querySelector('h1').focus();
          };
          const replace = ['Replace it', () => finish(store.importText(text), 'Progress imported.')];
          const combine = ['Combine both', () => {
            const before = store.get().diagnostic?.completedAt;
            const saved = store.mergeText(text);
            // Another diagnostic changes the amount of work, as when it is taken here.
            const { plan, diagnostic } = store.get();
            if (plan && diagnostic?.completedAt !== before) save((next) => updateTarget(next, objectives));
            finish(saved, `Combined. This device now has: ${summary(store.get())}.`);
          }];
          const empty = isEmpty(store.get());
          place.replaceChildren(confirmBox(empty ? 'Import this progress?' : 'Combine the two, or replace the progress on this device?', h('div', {},
            h('p', {}, h('strong', {}, 'In the file: '), `${summary(backup)}.`),
            h('p', {}, h('strong', {}, 'On this device: '), `${summary(store.get())}.`),
            empty ? null : [
              h('p', {}, h('strong', {}, 'Combine both: '), 'keeps the answers, lessons, reviews, notes and mock exams of both. Your study goal stays as it is here. Then export here and combine on the other device, so that both are the same.'),
              h('p', {}, h('strong', {}, 'Replace it: '), 'deletes what is on this device and uses only the file.')]),
          empty ? [['Import it', replace[1]]] : [combine, replace], () => { place.replaceChildren(); file.value = ''; file.focus(); }));
        } catch (error) {
          if (!(error instanceof ProgressError)) console.error(error);
          problem.textContent = `${error instanceof ProgressError ? error.message : 'The file could not be read.'} Nothing was changed.`;
          file.value = '';
        }
      },
    });
    const resetPlace = h('div', {});
    const resetButton = h('button', {
      type: 'button', class: 'button button-quiet',
      onclick() {
        resetPlace.replaceChildren(confirmBox('Delete all progress on this device?', h('div', {},
          h('p', {}, `You lose: ${summary(store.get())}. Your notes and settings go too.`),
          store.damagedText() && h('p', {}, 'The copy that could not be read is deleted too. Download it first if you want to keep it.'),
          h('p', {}, 'You cannot undo this. Export first if you are not sure.')),
        [['Delete everything', () => { store.reset(); redraw(); toast('All progress was deleted.'); root.querySelector('h1').focus(); }]],
        () => { resetPlace.replaceChildren(); resetButton.focus(); }));
      },
    }, 'Reset progress');

    const theme = choices('Theme', 'theme', [['system', 'Same as my device'], ['light', 'Light'], ['dark', 'Dark']], progress.settings.theme, 'choices-row');
    theme.addEventListener('change', (event) => save((next) => { next.settings.theme = event.target.value; }));

    const heading = pageHeader(page.title, page.about);
    heading.querySelector('h1').tabIndex = -1;
    root.append(heading,
      ...(store.problem ? [notice('warning', store.problem)] : []),
      h('section', {}, h('h2', {}, 'Study goal'), goalForm(objectives, { onSaved: (saved) => { if (saved) toast('Saved. Your plan is up to date.'); } })),
      h('section', {}, h('h2', {}, 'Look'), theme),
      h('section', {}, h('h2', {}, 'Your progress'),
        notice('info', 'Your progress is only in this browser on this device. If you clear the browser data, it is gone. Export it every 7 days. Safari can also delete it when you use Safari for 7 days without a visit here. To avoid that on an iPhone, add the site to the Home Screen and study there: it keeps its own progress, so export in Safari and import in the new app.'),
        damaged && h('div', {}, notice('warning', 'This browser has a copy of progress that could not be read. Keep the file, because the text in it can perhaps be repaired.'),
          h('p', {}, h('button', { type: 'button', class: 'button button-quiet', onclick: () => download(`aif-c01-unreadable-${dayString()}.txt`, damaged, 'text/plain') }, 'Download the unreadable copy'))),
        backupDue(progress) && notice('warning', 'It is time for a new backup.'),
        h('p', {}, progress.lastExportAt ? `Last export: ${when(progress.lastExportAt)}.` : 'You have not exported yet.'),
        h('div', { class: 'row' }, exportButton(), copyButton('Copy progress for Claude', () => progressText({ progress: store.get(), syllabus }))),
        h('div', { class: 'field' }, h('label', { for: 'import-file' }, 'Import a backup file'), file), problem, place),
      h('section', {}, h('h2', {}, 'Start again'), h('p', {}, 'Deletes your answers, reviews, mistakes, notes and settings from this browser.'), resetButton, resetPlace));
  }
  draw();
}
