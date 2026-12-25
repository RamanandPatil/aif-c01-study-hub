// First version. The EXTRAS-UI package builds this page.
import { loadLabs } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadLabs();
  comingSoon(root, page, h('p', {}, `Labs ready: ${items.length}.`));
}
