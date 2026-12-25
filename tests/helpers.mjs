// Shared by the tests.
import { readData } from '../scripts/lib/content.mjs';

const real = await readData();
/** A fresh copy of the real data files, safe to change in a test. */
export const realFiles = () => structuredClone(real.files);
export const realReadErrors = real.errors;

export function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

/** A valid question with a unique text. */
export function question(id, objectiveId, stem, overrides = {}) {
  return {
    id, objectiveIds: [objectiveId], status: 'verified', sourceUrls: ['https://docs.aws.amazon.com/'],
    lastVerified: '2026-12-25', guideVersion: '1.2', type: 'multiple-choice', style: 'recall', difficulty: 'easy', stem,
    options: ['a', 'b', 'c', 'd'].map((option) => ({ id: option, text: `Text ${option}`, explanation: `Reason ${option} is here.` })),
    correct: ['a'], clue: 'A clue.', ...overrides,
  };
}
