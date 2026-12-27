// One printable A4 page for each domain, and one for the whole exam.
// #/cheatsheets/CS-D1 is one sheet, #/cheatsheets/all is all of them, one per printed page.
import { active, loadCheatsheets } from '../core/data.js';
import { sourceList } from '../core/references.js';
import { h, inline, pageHeader, verifyBadge } from '../core/ui.js';
import { crumb, linkList, notFound, nothingYet, pager } from './compare.js';
import { reviewFlags } from './quiz.js';

const printButton = (label) => h('button', { type: 'button', class: 'button no-print', onclick: () => window.print() }, label);

const sheet = (item, flags, level) => h('article', { class: 'cheatsheet' },
  h(level, {}, item.title, ' ', verifyBadge(item, flags)),
  h('div', { class: 'cheat-columns' }, item.sections.map((section) => h('section', {},
    h(level === 'h1' ? 'h2' : 'h3', {}, section.heading),
    h('ul', {}, section.points.map((point) => h('li', {}, inline(point))))))),
  h('p', { class: 'print-only' }, `AIF-C01 exam guide ${item.guideVersion}. Checked ${item.lastVerified}. Independent study project, not affiliated with AWS.`));

export async function render(root, { page, params }) {
  const [file, flags] = await Promise.all([loadCheatsheets(), reviewFlags()]);
  const sheets = active(file.items);
  if (!params[0]) {
    root.append(pageHeader(page.title, page.about));
    if (!sheets.length) { root.append(nothingYet()); return; }
    root.append(linkList(sheets.map((item) => ({ href: `#/cheatsheets/${item.id}`, title: item.title }))),
      h('a', { class: 'button button-quiet', href: '#/cheatsheets/all' }, 'All sheets on one screen, ready to print'));
    return;
  }
  if (params[0] === 'all') {
    root.append(h('div', { class: 'no-print' }, crumb(page, 'All'), h('h1', {}, 'All cheat sheets'), h('div', { class: 'row' }, printButton(`Print all ${sheets.length} pages`))),
      ...sheets.map((item) => sheet(item, flags, 'h2')));
    return;
  }
  const item = sheets.find((entry) => entry.id === params[0]);
  if (!item) { notFound(root, page, params[0]); return; }
  root.append(h('div', { class: 'no-print' }, crumb(page, item.id.replace('CS-', '').replace('ALL', 'Whole exam'))),
    sheet(item, flags, 'h1'),
    h('div', { class: 'no-print' },
      h('div', { class: 'row' }, printButton('Print this page')),
      h('p', {}, 'It fits one A4 page. In the print window, keep the scale at 100%.'),
      sourceList(item.sourceUrls),
      pager(page, sheets, item)));
}
