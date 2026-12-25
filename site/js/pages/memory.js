// First version. The EXTRAS-UI package builds this page.
import { loadMnemonics } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadMnemonics();
  comingSoon(root, page, h('p', {}, `Mnemonics ready: ${items.length}.`));
}
