// A test mock with the real shape: 65 questions, 13 / 16 / 18 / 9 / 9, every fifth one multiple response.
// It never goes into site/data: the tests hand it to the page.
import { realFiles, question } from '../helpers.mjs';

export function testMock(number = 1, total = 65) {
  const { domains } = realFiles()['syllabus.json'];
  const queues = domains.map((domain) => ({ left: domain.mockQuestions, ids: domain.tasks.flatMap((task) => task.objectives.map((o) => o.id)), used: 0 }));
  const items = [];
  while (items.length < total && queues.some((queue) => queue.left)) {
    for (const queue of queues) {
      if (!queue.left || items.length >= total) continue;
      queue.left -= 1;
      const n = items.length + 1;
      const id = `M${number}-Q${String(n).padStart(2, '0')}`;
      const objective = queue.ids[queue.used++ % queue.ids.length];
      items.push(question(id, objective, `Test question ${n} of mock ${number}?`, n % 5 ? {} : {
        type: 'multiple-response', stem: `Test question ${n} of mock ${number}? (Choose TWO.)`, correct: ['a', 'c'],
        options: ['a', 'b', 'c', 'd', 'e'].map((option) => ({ id: option, text: `Text ${option}`, explanation: `Reason ${option} is here.` })),
      }));
    }
  }
  return { schemaVersion: 1, id: `mock-${number}`, title: `Mock exam ${number}`, minutes: 90, complete: true, items };
}
