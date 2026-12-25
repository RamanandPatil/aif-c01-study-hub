// First version. The EXTRAS-UI package builds this page.
import { comingSoon, h } from '../core/ui.js';

export function render(root, { page, query }) {
  comingSoon(root, page, query.q && h('p', {}, `You searched for "${query.q}".`));
}
