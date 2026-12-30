// Content ID patterns. Used by the site and by the validator.
// An ID is permanent: never rename it and never use it for different content.

const objective = String.raw`[1-5]\.\d+\.\d+`;
const slug = String.raw`[a-z0-9]+(?:-[a-z0-9]+)*`;

export const ID_PATTERNS = {
  objective: new RegExp(`^${objective}$`),
  lesson: new RegExp(`^L-(${objective})$`),
  check: new RegExp(`^C-(${objective})-\\d{2}$`),
  flashcard: new RegExp(`^F-(${objective})-\\d{2}$`),
  question: new RegExp(`^Q-(${objective})-\\d{2}$`),
  diagnostic: /^DG-\d{2}$/,
  mock: /^M(\d+)-Q\d{2}$/,
  freeTest: /^P([12])-Q\d{2}$/,
  domainTest: /^T([1-5])-Q\d{2}$/,
  service: new RegExp(`^S-${slug}$`),
  comparison: new RegExp(`^CMP-${slug}$`),
  comparisonQuestion: new RegExp(`^CQ-(${slug})-\\d{2}$`),
  glossary: new RegExp(`^G-${slug}$`),
  cheatsheet: /^CS-(D[1-5]|ALL)$/,
  mnemonic: new RegExp(`^MN-${slug}$`),
  clueWord: new RegExp(`^CW-${slug}$`),
  lab: /^LAB-\d{2}$/,
  beyond: new RegExp(`^BX-${slug}$`),
  change: /^CHG-\d{4}-\d{2}-\d{2}-\d{2}$/,
};

/** '1.1.3' -> '1.1' */
export const taskOf = (objectiveId) => objectiveId.split('.').slice(0, 2).join('.');

/** '1.1.3' -> 1 */
export const domainOf = (objectiveId) => Number(objectiveId.split('.')[0]);

/** The first objective of an item is its main one. It decides the domain and the counts. */
export const mainObjective = (item) => item.objectiveIds[0];
