// First version. The EXAM-UI package builds this page.
import { loadMock, MOCK_NUMBERS } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const mocks = await Promise.all(MOCK_NUMBERS.map(loadMock));
  const ready = mocks.filter((mock) => mock.complete).length;
  comingSoon(root, page, h('p', {}, `Mocks ready: ${ready} of ${mocks.length}.`));
}
