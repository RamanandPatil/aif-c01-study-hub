// Every page of the site. The menu and the router both read this list.
// Page code lives in js/pages/<id>.js and css/pages/<id>.css.

export const GROUPS = ['Study', 'Test yourself', 'Reference', 'Track'];

export const PAGES = [
  { id: 'today', title: 'Today', group: 'Study', about: 'Your daily session: reviews due, the next lesson and your weakest objectives.' },
  { id: 'plan', title: 'Plan', group: 'Study', about: 'A week-by-week plan built from your exam date and weekly hours.' },
  { id: 'learn', title: 'Learn', group: 'Study', about: 'Full lessons for all 69 objectives, each with a 3-question check.' },
  { id: 'notes', title: 'Notes', group: 'Study', about: 'Short revision notes for each task, with a box for your own notes.' },
  { id: 'flashcards', title: 'Flashcards', group: 'Study', about: 'Flip cards with spaced review, and an export to Anki.' },
  { id: 'diagnostic', title: 'Diagnostic', group: 'Test yourself', about: '20 questions weighted like the exam, to find your starting point.' },
  { id: 'quiz', title: 'Quiz', group: 'Test yourself', about: 'Practice by topic and difficulty, with feedback after each question or at the end.' },
  { id: 'domain-tests', title: 'Domain tests', group: 'Test yourself', about: '20 new questions after each domain, to see if you can go on.' },
  { id: 'mock', title: 'Mock exam', group: 'Test yourself', about: '65 questions in 90 minutes, with a navigator and flag for review.' },
  { id: 'mistakes', title: 'Mistakes', group: 'Test yourself', about: 'Every wrong or guessed answer with its fix, and a retest.' },
  { id: 'compare', title: 'Compare', group: 'Reference', about: 'Side-by-side tables for terms and services that are easy to confuse.' },
  { id: 'services', title: 'Services', group: 'Reference', about: 'What each in-scope AWS service does, and when to choose it.' },
  { id: 'cheatsheets', title: 'Cheat sheets', group: 'Reference', about: 'One printable page for each domain, plus one for the whole exam.' },
  { id: 'memory', title: 'Memory', group: 'Reference', about: 'Mnemonics, and a trainer that links clue words to answers.' },
  { id: 'labs', title: 'Labs', group: 'Reference', about: 'Short hands-on exercises with a cost warning and clean-up steps.' },
  { id: 'beyond', title: 'Beyond', group: 'Reference', about: 'Deeper topics outside the exam guide. They never count in scores.' },
  { id: 'progress', title: 'Progress', group: 'Track', about: 'Mastery of all 69 objectives, mock history and the readiness checklist.' },
  { id: 'updates', title: 'Updates', group: 'Track', about: 'The exam guide version, the last AWS check and any detected changes.' },
  { id: 'final48', title: 'Final 48 hours', group: 'Track', about: 'Top traps, cheat sheets, your weakest cards and an exam-day checklist.' },
  { id: 'settings', title: 'Settings', group: 'Track', about: 'Exam date, weekly hours, theme, and export, import or reset of progress.' },
  // In the search box, not in the menu.
  { id: 'search', title: 'Glossary and search', group: 'Reference', about: 'All terms from A to Z, and one search over lessons, services, terms and cards.' },
];

export const DEFAULT_PAGE = 'today';

export function findPage(id) {
  return PAGES.find((page) => page.id === id) ?? null;
}
