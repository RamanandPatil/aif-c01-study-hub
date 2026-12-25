// Calendar-day helpers. Days are local days, so "due tomorrow" means the next
// morning for the learner, not 24 hours from now.

/** Date -> 'YYYY-MM-DD' in local time. */
export function dayString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isDay(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

const toUtc = (day) => Date.parse(`${day}T00:00:00Z`);

/** addDays('2026-12-31', 1) -> '2027-01-01' */
export const addDays = (day, count) => new Date(toUtc(day) + count * 86_400_000).toISOString().slice(0, 10);

/** Whole days from one day to another. Negative when `to` is earlier. */
export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
