// First version. The MONITOR package builds this page.
import { loadMonitorStatus } from '../core/data.js';
import { comingSoon, h } from '../core/ui.js';

export async function render(root, { page }) {
  const status = await loadMonitorStatus();
  comingSoon(root, page,
    h('p', {}, `This site follows exam guide version ${status.guideVersion}, published ${status.guidePublished}.`),
    h('p', {}, status.lastSuccess ? `Last AWS check: ${status.lastSuccess}.` : 'The automatic AWS check has not run yet.'));
}
