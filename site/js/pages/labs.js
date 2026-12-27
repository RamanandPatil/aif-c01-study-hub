// Hands-on exercises. The cost comes before the steps, and the clean-up is a checklist
// that stays ticked, because a forgotten resource costs money every day.
import { active, loadLabs } from '../core/data.js';
import { store } from '../core/store.js';
import { h, icon, inline, notice, pageHeader, verifyBadge } from '../core/ui.js';
import { crumb, itemFooter, linkList, notFound, nothingYet, pager } from './compare.js';
import { choice, reviewFlags, save } from './quiz.js';

/** Checkboxes that save. entries: [{ id, content }]. `keep` gets the IDs that are ticked. */
export function checklist(legend, entries, ticked, keep) {
  const box = h('fieldset', {
    class: 'choices checklist',
    onchange: () => keep([...box.querySelectorAll('input:checked')].map((input) => input.value)),
  }, h('legend', {}, legend), entries.map(({ id, content }) => choice({ type: 'checkbox', value: id, checked: ticked.includes(id) }, content)));
  return box;
}

/** Ticks are saved with the text of the step, so a changed step has to be done again. */
const cleaned = (lab, progress) => (progress.sessions.labs?.[lab.id] ?? []).filter((text) => lab.cleanUp.includes(text));

export const labState = (lab, progress) => {
  const done = cleaned(lab, progress).length;
  return done === 0 ? 'none' : done === lab.cleanUp.length ? 'clean' : 'open';
};
export const isFree = (lab) => /^free\b/i.test(lab.costWarning);

function tag(lab, progress) {
  const state = labState(lab, progress);
  if (state === 'clean') return h('span', { class: 'badge badge-good' }, icon('check'), 'Cleaned up');
  if (state === 'open') return h('span', { class: 'badge badge-verify' }, icon('alert'), 'Finish clean-up');
  return h('span', { class: 'badge' }, isFree(lab) ? 'Free' : 'Can cost money');
}

export async function render(root, { page, params }) {
  const [file, flags] = await Promise.all([loadLabs(), reviewFlags()]);
  const labs = active(file.items);
  if (!params[0]) {
    root.append(pageHeader(page.title, page.about));
    if (!labs.length) { root.append(nothingYet()); return; }
    root.append(h('p', {}, 'Labs are optional: the exam has no hands-on part. The steps come from AWS documentation and were not run in a real account, so a menu can have another name.'),
      linkList(labs.map((lab) => ({
        href: `#/labs/${lab.id}`, title: `${Number(lab.id.slice(4))}. ${lab.title}`, text: `${lab.minutes} minutes. ${lab.services.join(', ') || 'No AWS service'}`, tag: tag(lab, store.get()),
      }))));
    return;
  }
  const lab = labs.find((entry) => entry.id === params[0]);
  if (!lab) { notFound(root, page, params[0]); return; }
  const state = h('p', { role: 'status' });
  const tell = () => { state.textContent = labState(lab, store.get()) === 'clean' ? 'Clean-up finished. Check your bill again tomorrow.' : ''; };
  root.append(
    crumb(page, `Lab ${Number(lab.id.slice(4))}`),
    h('h1', {}, lab.title),
    h('p', { class: 'lead' }, inline(lab.goal)),
    h('p', {}, `${lab.minutes} minutes. ${lab.services.join(', ')} `, verifyBadge(lab, flags)),
    notice(isFree(lab) ? 'info' : 'warning', [h('strong', {}, 'Cost. '), ...inline(lab.costWarning)]),
    h('h2', {}, 'Steps'),
    h('ol', { class: 'steps' }, lab.steps.map((step) => h('li', {}, inline(step)))),
    checklist('Clean up', lab.cleanUp.map((text) => ({ id: text, content: inline(text) })), cleaned(lab, store.get()), (ids) => {
      save((progress) => { progress.sessions.labs = { ...progress.sessions.labs, [lab.id]: ids }; });
      tell();
    }),
    state,
    ...itemFooter({ ...lab, status: 'verified' }, []).filter(Boolean), // its badge is at the top
    pager(page, labs, lab));
  tell();
}
