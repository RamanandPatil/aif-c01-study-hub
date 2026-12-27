// #/learn is the list, #/learn/1.1 one task, #/learn/1.1.1 one lesson with its check.
import { active, indexSyllabus, loadGlossary, loadLessons, loadQuestions, loadServices, loadSyllabus } from '../core/data.js';
import { domainOf, mainObjective } from '../core/ids.js';
import { describe, examGuideUrl, matchReferences, sectionReferences, sourceGroups } from '../core/references.js';
import { completeLesson, mastery, pickQuestions } from '../core/review.js';
import { store } from '../core/store.js';
import { clear, emptyState, h, icon, inline, pageHeader, paragraphs, toast, verifyBadge } from '../core/ui.js';
import { copyButton, loadForObjectives, newSession, playQuestions, resultView, reviewFlags } from './quiz.js';

const STATES = { empty: 'Not started', part: 'Started', full: 'Mastered' };
const CHECK_SIZE = 3;

// --- Prompts -------------------------------------------------------------------------

const about = (lesson) => `AWS AIF-C01, exam guide ${lesson.guideVersion}, objective ${mainObjective(lesson)}: ${lesson.title}`;

export const explainPrompt = (lesson) => `Explain this topic to me in a different way.

Topic: ${about(lesson)}
The site says: ${lesson.oneSentence}
The site's analogy: ${lesson.analogy ?? 'none'}

Please use plain words and a new analogy, not the one above. Give one real business example. Then ask me 2 short questions to check that I understood, and wait for my answers. Check AWS facts in current AWS documentation.`;

export const deeperPrompt = (lesson) => `Go deeper on this topic. Label everything outside the exam guide [BEYOND EXAM].

Topic: ${about(lesson)}
I already know: ${lesson.rememberThis.join(' ')}

Please cover how it works inside, when to use it and when not, what it costs, and what goes wrong in production. Check AWS facts in current AWS documentation and give the links. End with the one part that matters most for the exam.`;

export const teachBackPrompt = (lesson, terms, explanation) => `Grade my explanation (teach-back).

Topic: ${about(lesson)}
Terms the exam guide lists: ${terms.join(', ')}

My explanation:
"""
${explanation.trim()}
"""

Marking rules, 10 points in total:
- Correct facts: 4
- Covers the main ideas and terms: 3
- Says when to use it, or how to tell it from similar terms: 2
- Clear and simple words: 1

Give the score for each line and the total. Quote each wrong or missing part and correct it. Be honest, no empty praise. Then ask me one question about my weakest point. Check AWS facts in current AWS documentation.`;

// --- List ------------------------------------------------------------------------------

function stateIcon(state) {
  return h('span', { class: `bubble bubble-${state} state-bubble`, 'aria-hidden': 'true' }, h('span', {}, state === 'full' ? icon('check') : ''));
}

function objectiveList(task, progress) {
  return h('ul', { class: 'objectives' }, task.objectives.map((objective) => {
    const { state, lessonDone } = mastery(progress, objective.id);
    return h('li', {}, h('a', { href: `#/learn/${objective.id}` }, stateIcon(state),
      h('span', {}, `${objective.id} ${objective.title}`,
        h('small', {}, state === 'full' ? STATES.full : lessonDone ? 'Lesson done' : STATES[state]))));
  }));
}

const examGuideLink = (id) => {
  const url = examGuideUrl(id);
  return h('a', { class: 'link-row', href: url, rel: 'noopener', target: '_blank' }, `Official AWS ${describe(url).name.toLowerCase()}`);
};

function renderList(root, page, syllabus) {
  const progress = store.get();
  const all = syllabus.domains.flatMap((domain) => domain.tasks.flatMap((task) => task.objectives));
  const done = all.filter((objective) => progress.lessons[objective.id]?.completedAt).length;
  root.append(pageHeader(page.title, page.about), h('p', {}, `${done} of ${all.length} lessons done.`),
    ...syllabus.domains.map((domain) => h('section', {},
      h('h2', { class: 'domain-title' }, `${domain.id} ${domain.title} `, h('span', { class: 'sheet-weight' }, `${domain.weight}%`)),
      h('p', {}, examGuideLink(domain.tasks[0].id)),
      domain.tasks.map((task) => {
        const finished = task.objectives.filter((o) => progress.lessons[o.id]?.completedAt).length;
        return h('details', { class: 'task', open: finished > 0 && finished < task.objectives.length },
          h('summary', {}, h('strong', {}, `${task.id} ${task.title}`), h('span', {}, `${finished} of ${task.objectives.length}`)),
          objectiveList(task, progress));
      }))));
}

// --- Lesson ------------------------------------------------------------------------------

const section = (title, ...content) => h('section', {}, h('h2', {}, title), ...content);
const pairs = (list) => h('dl', { class: 'pairs' }, list.map(([term, ...text]) => h('div', {}, h('dt', {}, term), h('dd', {}, ...text))));
const ASPECTS = { cost: 'Cost', speed: 'Speed', accuracy: 'Accuracy', risk: 'Risk' };

/**
 * AWS pages for the terms and services of a lesson, from the glossary and the services list.
 * They are extra: when a file does not load, the lesson still opens, with its own references.
 */
async function sectionPages(lesson) {
  const load = (loading) => loading.then((file) => active(file.items), (error) => { console.warn(error); return []; });
  const [glossary, services] = await Promise.all([load(loadGlossary()), load(loadServices())]);
  // The same word can mean something else in another domain, such as "agent".
  const sameDomain = glossary.filter((item) => item.objectiveIds.some((id) => domainOf(id) === domainOf(mainObjective(lesson))));
  return {
    terms: matchReferences(lesson.terms.map((entry) => entry.term), sameDomain, (item) => item.term),
    onAws: matchReferences(lesson.onAws.map((entry) => entry.service), services, (item) => item.name),
  };
}

function lessonBody(lesson, pages) {
  const { steps, diagram } = lesson.howItWorks;
  return [
    section('In one sentence', h('p', { class: 'one-sentence' }, inline(lesson.oneSentence))),
    section('Why it matters', ...paragraphs(lesson.whyItMatters)),
    section('How it works',
      h('ol', { class: 'steps' }, steps.map((step) => h('li', {}, h('strong', {}, inline(step.title)), h('p', {}, inline(step.text))))),
      diagram && h('pre', { role: 'img', 'aria-label': diagram.alt }, diagram.lines.join('\n'))),
    lesson.terms.length > 0 && section('Terms', pairs(lesson.terms.map(({ term, meaning }) => [term, inline(meaning)])), sectionReferences('AWS references for these terms', pages.terms)),
    lesson.analogy && section('Analogy', ...paragraphs(lesson.analogy)),
    lesson.onAws.length > 0 && section('On AWS', pairs(lesson.onAws.map((entry) => [
      h('span', {}, entry.service, entry.listStatus !== 'in-scope' && h('span', { class: 'badge legacy' }, 'Legacy or unlisted')),
      h('p', {}, inline(entry.what)), h('p', {}, h('strong', {}, 'Choose it when: '), inline(entry.chooseWhen))])), sectionReferences('AWS references for these services', pages.onAws)),
    section('Tradeoffs', pairs(lesson.tradeoffs.map(({ aspect, text }) => [ASPECTS[aspect] ?? aspect, inline(text)]))),
    section('Exam lens',
      h('h3', {}, 'Clue words'), pairs(lesson.examLens.clues.map(({ clue, pointsTo }) => [inline(clue), 'Points to: ', inline(pointsTo)])),
      h('h3', {}, 'Common traps'), pairs(lesson.examLens.traps.map(({ trap, truth }) => [inline(trap), inline(truth)]))),
    section('Memory hook', h('p', {}, inline(lesson.memoryHook))),
    section('Remember this', h('ul', {}, lesson.rememberThis.map((text) => h('li', {}, inline(text))))),
  ].filter(Boolean);
}

/**
 * Three questions for another try at the check: practice questions first, and check
 * questions only when there are not enough of them.
 */
export function redrawCheck(lesson, practice, progress, justAsked = [], random = Math.random) {
  const fresh = practice.filter((question) => !justAsked.includes(question.id));
  const drawn = pickQuestions(fresh, CHECK_SIZE, { progress, random });
  const rest = [...practice.filter((question) => justAsked.includes(question.id)), ...lesson.check];
  return [...drawn, ...rest.slice(0, CHECK_SIZE - drawn.length)];
}

function checkSection(lesson, { flags, syllabus, next, isCurrent, onState }) {
  const id = mainObjective(lesson);
  const host = h('div', {});
  const doneAt = store.get().lessons[id]?.completedAt;

  function run(questions, missed = []) {
    playQuestions(host, {
      questions, session: newSession(questions), flags, mode: 'practice', source: 'check',
      retests: Object.fromEntries(missed.map((mistakeId, i) => [questions[i]?.id, mistakeId])),
      complete(progress, { score }) { if (score.correct === score.total) completeLesson(progress, id); },
      onFinish(result) {
        const passed = result.score.correct === result.score.total;
        onState(STATES[mastery(store.get(), id).state]);
        const again = h('button', {
          type: 'button', class: 'button',
          async onclick() {
            again.disabled = true;
            try {
              const practice = await loadForObjectives(loadQuestions, [id]);
              const wrong = result.questions.filter((q) => !result.score.results[q.id]).map((q) => q.id);
              if (isCurrent()) run(redrawCheck(lesson, practice, store.get(), result.session.ids), wrong);
            } catch (error) {
              console.error(error);
              toast(error.userMessage ?? 'New questions could not load. Try again.');
              again.disabled = false;
            }
          },
        }, 'Try 3 new questions');
        clear(host).append(resultView(result, {
          title: passed ? 'Lesson complete' : 'Not complete yet', syllabus, flags,
          message: passed ? h('p', {}, 'Its flashcards are now in your reviews.')
            : h('div', { class: 'other-way' }, h('h3', {}, 'Here is another way to see it'), ...paragraphs(lesson.altExplanation)),
          actions: passed ? [
            next && h('a', { class: 'button', href: `#/learn/${next.id}` }, `Next: ${next.id} ${next.title}`),
            h('a', { class: `button${next ? ' button-quiet' : ''}`, href: `#/flashcards/${id}` }, 'Review its cards'),
            h('a', { class: 'button button-quiet', href: '#/today' }, 'Back to Today'),
          ] : [again],
        }));
      },
    });
  }
  host.append(
    h('p', {}, doneAt ? `You completed this lesson on ${new Date(doneAt).toLocaleDateString('en-GB', { dateStyle: 'long' })}. You can take the check again.`
      : 'Answer all 3 questions correctly to complete the lesson.'),
    h('button', { type: 'button', class: 'button', onclick: () => run(lesson.check) }, doneAt ? 'Take the check again' : 'Start the check'));
  return h('section', { class: 'check' }, h('h2', {}, 'Check'), host);
}

function teachBack(lesson, terms) {
  const area = h('textarea', { id: 'teach-back', rows: 6, 'aria-describedby': 'teach-back-help' });
  return section('Explain it back',
    h('p', { id: 'teach-back-help' }, 'Explain the topic in your own words, as if to a new colleague. The button copies your text with marking rules, for you to paste into Claude. It is not saved here.'),
    h('label', { for: 'teach-back' }, 'Your explanation'), area,
    h('div', { class: 'row' }, copyButton('Grade my explanation', () => {
      if (area.value.trim()) return teachBackPrompt(lesson, terms, area.value);
      toast('Write your explanation first.');
      area.focus();
      return null;
    })));
}

async function renderLesson(root, { objective, index, syllabus, isCurrent }) {
  const task = index.task(objective.taskId);
  const position = index.objectives.findIndex((o) => o.id === objective.id);
  const [previous, next] = [index.objectives[position - 1], index.objectives[position + 1]];
  const [file, flags] = await Promise.all([loadLessons(task.id), reviewFlags()]);
  const lesson = active(file.items).find((item) => mainObjective(item) === objective.id);
  const crumb = h('p', { class: 'crumb' }, h('a', { href: '#/learn' }, 'Learn'), ' / ', h('a', { href: `#/learn/${task.id}` }, `Task ${task.id}`), ` / ${objective.id}`);
  const nav = h('nav', { class: 'row between', 'aria-label': 'Lessons' },
    previous && h('a', { class: 'button button-quiet', href: `#/learn/${previous.id}` }, `Previous: ${previous.id}`),
    next && h('a', { class: 'button button-quiet', href: `#/learn/${next.id}` }, `Next: ${next.id}`));

  if (!lesson) {
    root.append(crumb, h('h1', {}, objective.title), emptyState({
      title: 'This lesson is not written yet', message: `It will cover: ${objective.terms.join(', ')}.`,
      action: h('a', { class: 'button', href: '#/learn' }, 'See all lessons'),
    }), nav);
    return;
  }
  const pages = await sectionPages(lesson);
  if (!isCurrent()) return;
  const state = h('span', {}, STATES[mastery(store.get(), objective.id).state]);
  root.append(
    crumb,
    h('header', { class: 'page-header' }, h('h1', {}, lesson.title),
      h('p', { class: 'meta' }, `${lesson.minutes} minutes. `, state, '. ', verifyBadge(lesson, flags))),
    h('article', { class: 'lesson' }, ...lessonBody(lesson, pages)),
    h('div', { class: 'row' }, copyButton('Explain differently', () => explainPrompt(lesson)), copyButton('Go deeper', () => deeperPrompt(lesson))),
    checkSection(lesson, { flags, syllabus, next, isCurrent, onState: (text) => { state.textContent = text; } }),
    teachBack(lesson, objective.terms),
    h('section', { class: 'sources', 'aria-labelledby': 'references' }, h('h2', { id: 'references' }, 'Official AWS references'),
      h('p', {}, 'Read these pages when you want the details from AWS itself. Each link opens in a new tab.'),
      sourceGroups([examGuideUrl(objective.id), ...lesson.sourceUrls]),
      h('p', { class: 'meta' }, `Last checked: ${lesson.lastVerified}. Exam guide ${lesson.guideVersion}.`)),
    nav);
}

export async function render(root, { page, params, isCurrent }) {
  const syllabus = await loadSyllabus();
  const index = indexSyllabus(syllabus);
  const [id] = params;
  if (!id) { renderList(root, page, syllabus); return; }
  const objective = index.objective(id);
  if (objective) { await renderLesson(root, { objective, index, syllabus, isCurrent }); return; }
  const task = index.task(id);
  if (task) {
    root.append(h('p', { class: 'crumb' }, h('a', { href: '#/learn' }, 'Learn'), ` / Task ${task.id}`), h('h1', {}, task.title), h('p', {}, examGuideLink(task.id)), objectiveList(task, store.get()));
    return;
  }
  root.append(pageHeader(page.title), emptyState({
    title: 'No such lesson', message: `The exam guide has no objective or task "${id}".`, action: h('a', { class: 'button', href: '#/learn' }, 'See all lessons'),
  }));
}
