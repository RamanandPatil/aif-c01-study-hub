// The last two days: checklist, cheat sheets, top traps and the weakest cards.
import { active, indexSyllabus, loadCheatsheets, loadFlashcards, loadLessons, loadSyllabus } from '../core/data.js';
import { dayString, daysBetween } from '../core/dates.js';
import { ID_PATTERNS, domainOf, mainObjective, taskOf } from '../core/ids.js';
import { sourceList } from '../core/references.js';
import { goalOf, strength } from '../core/review.js';
import { store } from '../core/store.js';
import { external, h, inline, notice, pageHeader, verifyBadge } from '../core/ui.js';
import { linkList } from './compare.js';
import { checklist } from './labs.js';
import { loadForObjectives, reviewFlags, save } from './quiz.js';

const CARD_LIMIT = 20;

/**
 * Traps for each domain, by exam weight (20 in all). Weak objectives come first,
 * then untested ones, then strong ones, and tasks take turns.
 * @param quotas { [domain number]: how many }
 */
export function topTraps(lessons, progress, quotas) {
  const score = (lesson) => strength(progress, mainObjective(lesson)) ?? 0.8; // an untested one sits between weak and strong
  return Object.entries(quotas).flatMap(([domain, count]) => {
    const seen = {};
    const turn = lessons.filter((lesson) => domainOf(mainObjective(lesson)) === Number(domain))
      .flatMap((lesson) => lesson.examLens.traps.map((trap, position) => ({ lesson, trap, position })))
      .map((entry) => { const key = `${taskOf(mainObjective(entry.lesson))}-${entry.position}`; seen[key] = (seen[key] ?? 0) + 1; return { ...entry, order: seen[key] }; });
    return turn.sort((a, b) => a.position - b.position || score(a.lesson) - score(b.lesson) || a.order - b.order).slice(0, count);
  });
}

/** Cards that went back to day 1 most often. */
export const weakestCardIds = (reviews, limit = CARD_LIMIT) => Object.entries(reviews)
  .filter(([id, record]) => ID_PATTERNS.flashcard.test(id) && record.lapses > 0)
  .sort(([, a], [, b]) => b.lapses - a.lapses || b.last.localeCompare(a.last))
  .slice(0, limit).map(([id]) => id);

// Read on the pages in SOURCES, and on the Pearson VUE page for online exams, on 26 December 2026.
const SOURCES = [
  'https://aws.amazon.com/certification/policies/during-testing/', 'https://aws.amazon.com/certification/faqs/',
  'https://aws.amazon.com/certification/policies/after-testing/',
];
const CHECKLISTS = [
  ['Two days before', [
    ['id-name', 'My ID is an original, not expired, with photo and signature. My first name, last name and date of birth are the same as in my AWS Certification account.'],
    ['id-aadhaar', 'Only if I use an Aadhaar card: it is the PVC card issued by the government. Paper, laminated and digital versions are not accepted. A passport is the safer choice.'],
    ['id-two', 'Test centre: I have two IDs. The second one shows my first and last name in English letters. Online needs one.'],
    ['system-test', 'Online: I ran the system test on the same computer and the same network. No VPN, no company network, one screen only.'],
    ['move', 'I am sure about the time. I can move or cancel the exam until 24 hours before it. After that I lose the fee.'],
    ['sheets', 'I read the five domain sheets below and said each point in my own words.'],
  ]],
  ['The day before', [
    ['no-new', 'No new topics today. Only traps, weak cards and the whole-exam sheet.'],
    ['room', 'Online: the desk is empty. No notes, pens, phone, watch or headphones in reach, and nobody enters the room.'],
    ['route', 'Test centre: I know the way and how long it takes.'],
    ['sleep', 'I stop early and sleep well.'],
  ]],
  ['Exam day', [
    ['sheet-all', 'I read the whole-exam sheet once.'],
    ['early', 'Online: I start the check-in 30 minutes before. More than 15 minutes late means no exam and no refund. Test centre: I arrive 15 to 30 minutes before.'],
    ['toilet', 'I go to the toilet first. Online there are no breaks at all, and I may not leave the camera view. In a test centre the clock keeps running.'],
    ['restart', 'Online: I restarted the computer and closed every other program.'],
  ]],
  ['During the exam', [
    ['pace', 'About 80 seconds for each question. I should be near question 22 after 30 minutes, and question 44 after 60.'],
    ['read', 'I read the last sentence first, find words like MOST, LEAST and BEST, and check how many options to choose.'],
    ['flag', 'If I am stuck, I choose my best answer, flag it and go on.'],
    ['blank', 'I leave nothing blank. A wrong answer costs no more than a blank.'],
  ]],
];

export async function render(root, { page }) {
  const syllabus = await loadSyllabus();
  const { tasks } = indexSyllabus(syllabus);
  const progress = store.get();
  const cardIds = weakestCardIds(progress.reviews);
  const [flags, sheets, lessonResults, cards] = await Promise.all([
    reviewFlags(), loadCheatsheets(), Promise.allSettled(tasks.map((task) => loadLessons(task.id))),
    loadForObjectives(loadFlashcards, [...new Set(cardIds.map((id) => id.match(ID_PATTERNS.flashcard)[1]))])]);
  const lessonFiles = lessonResults.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  const failedLessons = lessonResults.length - lessonFiles.length;
  const { examDate } = goalOf(progress);
  const left = daysBetween(dayString(), examDate);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const weakest = cardIds.map((id) => byId.get(id)).filter(Boolean);
  const quotas = Object.fromEntries(syllabus.domains.map((domain) => [domain.id.slice(1), domain.diagnosticQuestions]));
  const traps = topTraps(lessonFiles.flatMap((file) => active(file.items)), progress, quotas);

  const tick = (ids) => (selected) => save((next) => {
    const others = (next.sessions.final48?.done ?? []).filter((id) => !ids.includes(id));
    next.sessions.final48 = { done: [...others, ...selected] };
  });
  const done = progress.sessions.final48?.done ?? [];

  root.append(...[
    pageHeader(page.title, page.about),
    left > 2 && notice('info', h('p', {}, `Your target date is in ${left} days. This page is for the last two. Until then, use `, h('a', { href: '#/today' }, 'Today'), '.')),
    left < 0 && notice('info', h('p', {}, 'Your target date has passed. Set a new one in ', h('a', { href: '#/settings' }, 'Settings'), '.')),
    left >= 0 && left <= 2 && h('p', { class: 'lead' }, left === 0 ? 'Your exam is today.' : left === 1 ? 'Your exam is tomorrow.' : 'Your exam is in 2 days.'),
    notice('info', 'Not booked yet, and English is not your first language? You can ask for 30 extra minutes, but only before you book. Look for the ESL accommodation in your AWS Certification account.'),

    h('h2', { class: 'group-title' }, 'Checklist'),
    ...CHECKLISTS.map(([legend, entries]) => checklist(legend, entries.map(([id, content]) => ({ id, content })), done, tick(entries.map(([id]) => id)))),
    h('p', {}, 'AWS posts the result in your account within five business days. If you do not pass, you can try again after 14 days.'),
    h('p', {}, 'Rules checked on 26 December 2026. They can change, so read your booking email too. For an exam at home, also read the ',
      external('https://www.pearsonvue.com/us/en/aws/onvue.html', 'Pearson VUE rules for online exams'), '.'),
    sourceList(SOURCES),

    h('h2', { class: 'group-title' }, 'Cheat sheets'),
    linkList(active(sheets.items).map((sheet) => ({ href: `#/cheatsheets/${sheet.id}`, title: sheet.title }))),
    h('a', { class: 'button button-quiet', href: '#/cheatsheets/all' }, 'Print all of them'),

    h('h2', { class: 'group-title' }, 'Top traps'),
    failedLessons > 0 && notice('warning', `${failedLessons} lesson ${failedLessons === 1 ? 'file' : 'files'} could not load, so some traps are missing. Check your connection and reload.`),
    h('p', {}, `${traps.length} traps, shared out by exam weight. Your weak objectives come first.`),
    h('ul', { class: 'traps' }, traps.map(({ lesson, trap }) => h('li', {},
      h('p', {}, h('strong', {}, 'Trap: '), inline(trap.trap)), h('p', {}, h('strong', {}, 'Truth: '), inline(trap.truth)),
      h('div', { class: 'trap-links' }, h('a', { class: 'link-row', href: `#/learn/${mainObjective(lesson)}` }, `Lesson ${mainObjective(lesson)}`), verifyBadge(lesson, flags))))),

    h('h2', { class: 'group-title' }, 'Your weakest cards'),
    weakest.length ? h('p', {}, 'The cards you got wrong most often. Say the answer, then open it.')
      : h('p', {}, 'None yet. Cards that you mark "Again" in Flashcards appear here.'),
    ...weakest.map((card) => h('details', { class: 'explained' }, h('summary', {}, h('span', {}, inline(card.front))),
      h('p', {}, h('strong', {}, inline(card.back)), ' ', verifyBadge(card, flags)), sourceList(card.sourceUrls))),
    h('div', { class: 'row' }, h('a', { class: 'button', href: '#/flashcards/weak' }, 'Review cards of my weak areas')),
  ].filter(Boolean));
}
