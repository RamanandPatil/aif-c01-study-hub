// Every service in one line, when to use it and when not. #/services/S-bedrock opens one of them.
import { active, loadServices } from '../core/data.js';
import { clear, emptyState, h, inline, pageHeader } from '../core/ui.js';
import { crumb, itemFooter, notFound, nothingYet } from './compare.js';
import { reviewFlags } from './quiz.js';
import { find, searchPatterns, serviceText } from './search.js';

const LEGACY = 'Legacy or unlisted';
/** Services outside the exam guide are one group of their own, so nobody learns them as exam services. */
export const groupOf = (service) => (service.listStatus === 'in-scope' ? service.category : LEGACY);

const bullets = (level, title, items) => items.length > 0 && [h(level, {}, title), h('ul', {}, items.map((text) => h('li', {}, inline(text))))];

function body(service, byId, flags, level = 'h3') {
  const similar = service.similar.map((id) => byId.get(id)).filter(Boolean);
  return h('div', { class: 'service-body' },
    bullets(level, 'Choose it when', service.whenToUse),
    bullets(level, 'Do not choose it when', service.whenNotToUse),
    bullets(level, 'Clue words in questions', service.clues),
    similar.length > 0 && [h(level, {}, 'Easy to confuse with'), h('div', { class: 'chips' }, similar.map((other) => h('a', { class: 'chip', href: `#/services/${other.id}` }, other.name)))],
    itemFooter(service, flags));
}

export async function render(root, { page, params, query }) {
  const [file, flags] = await Promise.all([loadServices(), reviewFlags()]);
  const services = active(file.items);
  const byId = new Map(services.map((service) => [service.id, service]));

  if (params[0]) {
    const service = byId.get(params[0]);
    if (!service) { notFound(root, page, params[0]); return; }
    root.append(crumb(page, groupOf(service)), h('h1', {}, service.name), h('p', { class: 'lead' }, inline(service.purpose)),
      ...(groupOf(service) === LEGACY ? [h('p', {}, h('span', { class: 'badge' }, LEGACY), ` Not in the exam guide's service list. Category: ${service.category}.`)] : []),
      body(service, byId, flags, 'h2'));
    return;
  }

  root.append(pageHeader(page.title, page.about));
  if (!services.length) { root.append(nothingYet()); return; }
  const groups = [...new Set(services.map(groupOf))].sort((a, b) => (a === LEGACY) - (b === LEGACY));
  const status = h('p', { role: 'status' });
  const list = h('div', {});
  const search = h('input', { type: 'search', id: 'service-search', name: 'q', value: query.q, autocomplete: 'off' });
  const select = h('select', { id: 'service-group', name: 'group' }, h('option', { value: '' }, 'All categories'), groups.map((name) => h('option', { value: name }, name)));
  const row = (service) => h('details', { class: 'service' },
    h('summary', {}, h('span', {}, h('strong', {}, service.name), h('span', { class: 'link-text' }, inline(service.purpose)))),
    body(service, byId, flags));

  function draw() {
    const text = search.value.trim();
    const pool = select.value ? services.filter((service) => groupOf(service) === select.value) : services;
    const searching = searchPatterns(text).length > 0;
    const found = searching ? find(pool, text, serviceText) : pool;
    const legacy = services.filter((service) => groupOf(service) === LEGACY).length;
    status.textContent = searching || select.value ? `${found.length} of ${services.length} services.`
      : `${services.length} services ready: ${services.length - legacy} in the exam guide, ${legacy} legacy or unlisted.`;
    clear(list);
    if (!found.length) list.append(emptyState({ title: 'No service fits', message: 'Try fewer words, or choose all categories.' }));
    else if (searching) list.append(...found.map((service) => { const item = row(service); if (groupOf(service) === LEGACY) item.querySelector('strong').after(' ', h('span', { class: 'badge' }, LEGACY)); return item; }));
    else for (const name of groups.filter((entry) => found.some((service) => groupOf(service) === entry))) {
      list.append(h('section', {}, h('h2', { class: 'group-title' }, name),
        name === LEGACY && h('p', {}, 'Not in the exam guide\'s service list. Some are old names, some are only options that can appear in a question. AWS says that a few are out of scope for this exam, and the text of the service tells you so. Learn to recognise the name, not the details.'),
        found.filter((service) => groupOf(service) === name).map(row)));
    }
  }
  root.append(h('form', { class: 'filters', role: 'search', 'aria-label': 'Services', onsubmit: (event) => event.preventDefault(), oninput: draw },
    h('div', { class: 'field' }, h('label', { for: 'service-search' }, 'Find a service or a clue word'), search),
    h('div', { class: 'field' }, h('label', { for: 'service-group' }, 'Category'), select)), status, list);
  draw();
}
