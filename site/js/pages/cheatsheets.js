// First version. The EXTRAS-UI package builds this page.
import { loadCheatsheets } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadCheatsheets();
  comingSoon(root, page, h('p', {}, `Cheat sheets ready: ${items.length}.`));
}
