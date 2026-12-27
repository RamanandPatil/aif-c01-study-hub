// One search over lessons, services, glossary terms and cards. The box is in the top bar.
import { active, indexSyllabus, loadFlashcards, loadGlossary, loadLessons, loadServices, loadSyllabus } from '../core/data.js';
import { mainObjective } from '../core/ids.js';
import { sourceList } from '../core/references.js';
import { emptyState, h, inline, notice, pageHeader, verifyBadge } from '../core/ui.js';
import { reviewFlags } from './quiz.js';

const SHOWN = 5;

const plain = (text) => text.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').toLowerCase();
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * One pattern for each word. Long words match anywhere, so "vector" finds "pgvector".
 * Words of 1 to 3 letters must be whole words, or "ai" would find "train". A plural
 * also finds the singular, also of short words: "LLMs" finds "LLM".
 */
export function searchPatterns(query) {
  const words = [...new Set(plain(query).split(/[\s,;:"“”?!()]+/).filter((word) => /[\p{L}\p{N}]/u.test(word)))];
  return words.map((word) => {
    const whole = (text) => `(?<![\\p{L}\\p{N}])${escape(text)}s?(?![\\p{L}\\p{N}])`;
    const plural = word.length > 2 && /[^s]s$/.test(word);
    if (word.length <= 3) return new RegExp(plural ? `${whole(word)}|${whole(word.slice(0, -1))}` : whole(word), 'u');
    if (word.length === 4 && plural) return new RegExp(`${escape(word)}|${whole(word.slice(0, -1))}`, 'u');
    const stem = word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
    return new RegExp(escape(stem), 'u');
  });
}

/** 0 when a word is missing, else higher for a better match: words in the title count most. */
export function relevance(patterns, title, text = '') {
  if (!patterns.length) return 0;
  const [head, all] = [plain(title), `${plain(title)}\n${plain(text)}`];
  if (!patterns.every((pattern) => pattern.test(all))) return 0;
  const inTitle = patterns.filter((pattern) => pattern.test(head)).length;
  const starts = patterns.some((pattern) => head.search(pattern) === 0);
  return 1 + inTitle * 10 + (starts ? 5 : 0) + (inTitle === patterns.length ? 20 / (1 + head.split(/\s+/).length) : 0);
}

/** Items that match, best first. `read` gives { title, text } of an item. */
export function find(items, query, read) {
  const patterns = searchPatterns(query);
  return items
    .map((item) => { const { title, text } = read(item); return { item, score: relevance(patterns, title, text) }; })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

export const serviceText = (service) => ({
  title: service.name, text: [service.purpose, service.category, ...service.whenToUse, ...service.whenNotToUse, ...service.clues].join('\n'),
});

export const lessonText = (lesson) => ({
  title: `${mainObjective(lesson)} ${lesson.title}`,
  text: [
    lesson.oneSentence, lesson.whyItMatters, lesson.analogy ?? '', lesson.memoryHook, ...lesson.rememberThis,
    ...lesson.howItWorks.steps.flatMap((step) => [step.title, step.text]),
    ...lesson.terms.flatMap((term) => [term.term, term.meaning]),
    ...lesson.onAws.flatMap((entry) => [entry.service, entry.what, entry.chooseWhen]),
    ...lesson.tradeoffs.map((entry) => entry.text),
    ...lesson.examLens.clues.flatMap((entry) => [entry.clue, entry.pointsTo]),
    ...lesson.examLens.traps.flatMap((entry) => [entry.trap, entry.truth]),
  ].join('\n'),
});

/** The glossary by first letter, for people who do not know the word yet. Digits and signs come first, under "0-9". */
export function byLetter(items) {
  const sorted = [...items].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
  const groups = new Map(); // not Map.groupBy: iPhones before iOS 17.4 do not have it
  for (const item of sorted) {
    const letter = /^[a-z]/i.test(item.term) ? item.term[0].toUpperCase() : '0-9';
    groups.set(letter, [...(groups.get(letter) ?? []), item]);
  }
  return groups;
}

async function browse(root) {
  const [file, flags] = await Promise.all([loadGlossary(), reviewFlags()]);
  const terms = active(file.items);
  if (!terms.length) return;
  const sections = [...byLetter(terms)].map(([letter, items]) => h('details', { class: 'letter' },
    h('summary', {}, h('span', {}, h('strong', {}, letter), h('span', { class: 'link-text' }, `${items.length} ${items.length === 1 ? 'term' : 'terms'}, from ${items[0].term}`))),
    h('dl', { class: 'glossary' }, items.map((item) => h('div', {},
      h('dt', {}, item.term),
      h('dd', {}, h('p', {}, inline(item.meaning)),
        item.objectiveIds.length > 0 && h('a', { class: 'link-row', href: `#/learn/${mainObjective(item)}` }, `Lesson ${mainObjective(item)}`),
        verifyBadge(item, flags), sourceList(item.sourceUrls)))))));
  root.append(h('section', {}, h('h2', { class: 'group-title' }, `Glossary (${terms.length})`),
    h('p', {}, 'Every term in one line. Open a letter. The label [BEYOND EXAM] marks words that are not in the exam guide.'), sections));
}

/** The files that loaded, and one error for each kind of content that did not. */
async function loadAll(tasks) {
  const errors = [];
  const items = async (loads) => {
    const results = await Promise.allSettled(loads);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) { console.error(failed.reason); errors.push(failed.reason); }
    return results.flatMap((result) => (result.status === 'fulfilled' ? active(result.value.items) : []));
  };
  const [lessons, services, glossary, cards] = await Promise.all([
    items(tasks.map((task) => loadLessons(task.id))), items([loadServices()]), items([loadGlossary()]), items(tasks.map((task) => loadFlashcards(task.id)))]);
  return { lessons, services, glossary, cards, errors };
}

function group(name, matches, draw) {
  if (!matches.length) return null;
  const list = h('ul', { class: 'found' }, matches.slice(0, SHOWN).map(draw));
  const more = matches.length > SHOWN && h('button', {
    type: 'button', class: 'button button-quiet',
    onclick() {
      const rest = matches.slice(SHOWN).map(draw);
      list.append(...rest);
      more.remove();
      rest[0].tabIndex = -1;
      rest[0].focus();
    },
  }, `Show ${matches.length - SHOWN} more`);
  return h('section', {}, h('h2', { class: 'group-title' }, `${name} (${matches.length})`), list, more);
}

export async function render(root, { page, query }) {
  const wanted = (query.q ?? '').trim();
  root.append(pageHeader(page.title, page.about));
  const toBox = () => h('button', { type: 'button', class: 'button', onclick: () => document.getElementById('search-input').focus() }, 'Go to the search box');
  if (!searchPatterns(wanted).length) {
    root.append(emptyState({ title: 'What are you looking for?', message: 'Type one or more words in the box at the top. Results contain all of them. Or browse the glossary below.', action: toBox() }));
    await browse(root);
    return;
  }
  const [syllabus, flags] = await Promise.all([loadSyllabus(), reviewFlags()]);
  const { lessons, services, glossary, cards, errors } = await loadAll(indexSyllabus(syllabus).tasks);
  if (errors.length && !lessons.length && !services.length && !glossary.length && !cards.length) throw errors[0];

  const lessonLink = (item) => h('a', { class: 'link-row', href: `#/learn/${mainObjective(item)}` }, `Lesson ${mainObjective(item)}`);
  const entry = (title, text, links, sources) => h('li', {}, h('h3', {}, title), h('p', {}, text), h('div', { class: 'found-links' }, links), sources && sourceList(sources));
  const groups = [
    group('Lessons', find(lessons, wanted, lessonText), (lesson) => entry(
      h('a', { href: `#/learn/${mainObjective(lesson)}` }, `${mainObjective(lesson)} ${lesson.title}`), inline(lesson.oneSentence), [verifyBadge(lesson, flags)])),
    group('Services', find(services, wanted, serviceText), (service) => entry(
      h('a', { href: `#/services/${service.id}` }, service.name), inline(service.purpose),
      [service.listStatus !== 'in-scope' && h('span', { class: 'badge' }, 'Legacy or unlisted'), verifyBadge(service, flags)])),
    group('Glossary', find(glossary, wanted, (item) => ({ title: item.term, text: item.meaning })), (item) => entry(
      item.term, inline(item.meaning), [item.objectiveIds.length > 0 && lessonLink(item), verifyBadge(item, flags)], item.sourceUrls)),
    group('Cards', find(cards, wanted, (item) => ({ title: item.front, text: item.back })), (card) => entry(
      inline(card.front), inline(card.back), [lessonLink(card), verifyBadge(card, flags)], card.sourceUrls)),
  ].filter(Boolean);

  root.append(
    h('p', { role: 'status' }, `You searched for "${wanted}".`),
    ...errors.map((error) => notice('warning', `${error.userMessage ?? 'Some content did not load.'} The results may be incomplete.`)),
    ...(groups.length ? groups : [emptyState({ title: 'Nothing found', message: 'Every word must appear in a result. Try fewer words, or check the spelling.', action: toBox() })]));
}
