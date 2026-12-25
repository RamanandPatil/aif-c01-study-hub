// Deeper topics. Every one shows the [BEYOND EXAM] label, and nothing here counts in scores.
import { active, loadBeyond, loadSyllabus } from '../core/data.js';
import { domainOf, mainObjective } from '../core/ids.js';
import { h, inline, notice, pageHeader, paragraphs } from '../core/ui.js';
import { crumb, itemFooter, linkList, notFound, nothingYet, pager } from './compare.js';
import { reviewFlags } from './quiz.js';

const domainId = (topic) => (topic.objectiveIds.length ? `D${domainOf(mainObjective(topic))}` : null);

export async function render(root, { page, params }) {
  const [file, syllabus, flags] = await Promise.all([loadBeyond(), loadSyllabus(), reviewFlags()]);
  const groups = [...syllabus.domains, { id: null, title: 'Other' }]
    .map((domain) => ({ domain, topics: active(file.items).filter((topic) => domainId(topic) === domain.id) }))
    .filter((group) => group.topics.length);
  const topics = groups.flatMap((group) => group.topics);

  if (params[0]) {
    const topic = topics.find((entry) => entry.id === params[0]);
    if (!topic) { notFound(root, page, params[0]); return; }
    root.append(crumb(page, domainId(topic) ?? 'Other'), h('h1', {}, topic.title), h('p', {}, h('span', { class: 'badge badge-verify' }, topic.label)),
      h('p', { class: 'lead' }, inline(topic.summary)), ...paragraphs(topic.body), ...itemFooter(topic, flags).filter(Boolean), pager(page, topics, topic));
    return;
  }
  root.append(pageHeader(page.title, page.about));
  if (!topics.length) { root.append(nothingYet()); return; }
  root.append(notice('info', 'Read these only when the lesson is clear. They help with an unexpected question, but the exam guide does not ask for them.'),
    ...groups.map(({ domain, topics: list }) => h('section', {}, h('h2', { class: 'group-title' }, [domain.id, domain.title].filter(Boolean).join(' ')),
      linkList(list.map((topic) => ({ href: `#/beyond/${topic.id}`, title: topic.title, text: `${topic.label} ${topic.summary}` }))))));
}
