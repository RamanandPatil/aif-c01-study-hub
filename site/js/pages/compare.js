// First version. The EXTRAS-UI package builds this page.
import { loadComparisons } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadComparisons();
  comingSoon(root, page, h('p', {}, `Comparisons ready: ${items.length}.`));
}
