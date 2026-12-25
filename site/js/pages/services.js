// First version. The EXTRAS-UI package builds this page.
import { loadServices } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadServices();
  comingSoon(root, page, h('p', {}, `Services ready: ${items.length}.`));
}
