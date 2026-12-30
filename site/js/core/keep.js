// Asks the browser to keep the saved progress. Without this, a browser may delete it when
// the device is full, or when the site was not used for some time.

const storage = globalThis.navigator?.storage;

/** true: the browser promised to keep the data. false: it did not. null: it cannot say. */
export async function isKept() {
  try { return (await storage?.persisted?.()) ?? null; } catch { return null; }
}

/** Asks for the promise. Returns the same as isKept(). */
export async function askToKeep() {
  try { return (await storage?.persist?.()) ?? null; } catch { return null; }
}

/** Chrome, Edge and Safari decide without a question. Firefox asks the user, so there only the button in Settings may ask. */
export const decidesQuietly = () => Boolean(globalThis.navigator?.vendor);
