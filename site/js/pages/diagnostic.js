// First version. The ENGINE package builds this page.
import { loadDiagnostic } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const { items } = await loadDiagnostic();
  comingSoon(root, page, h('p', {}, `Questions ready: ${items.length}.`));
}
