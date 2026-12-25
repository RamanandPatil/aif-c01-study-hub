// First version. The EXTRAS-UI package builds this page.
import { loadBeyond } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadBeyond();
  comingSoon(root, page, h('p', {}, `Topics ready: ${items.length}.`));
}
