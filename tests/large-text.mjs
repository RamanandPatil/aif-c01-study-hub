// Part of the browser tests: a page must fit on a phone with very large text, in every state.
// The browser tests call this at each stop, so new screens and buttons are checked too.

const WIDTHS = [320, 380];
const SIZES = [150, 175, 200];

/** Adds a problem for each size where the page scrolls sideways or a control is cut off. Changes nothing on the page. */
export async function checkLargeText(page, name, problems) {
  const viewport = page.viewportSize();
  if (viewport.width > 600) return;
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: viewport.height });
    const found = await page.evaluate((sizes) => {
      const root = document.documentElement;
      const closed = [...document.querySelectorAll('main details:not([open])')];
      for (const details of closed) details.open = true;
      root.style.setProperty('--font', '"DejaVu Sans", Verdana, sans-serif'); // the widest letters: phones have different fonts
      const results = sizes.map((size) => {
        root.style.fontSize = `${size}%`;
        const cut = [...document.querySelectorAll('button, input, select, textarea, summary, a')]
          .filter((el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('.skip-link, .visually-hidden, .table-scroll, pre'))
          .find((el) => { const box = el.getBoundingClientRect(); return box.right > root.clientWidth + 1 || box.left < -1; });
        return { size, sideways: root.scrollWidth - root.clientWidth, cut: cut?.outerHTML.slice(0, 120) };
      });
      for (const details of closed) details.open = false;
      root.style.removeProperty('--font');
      root.style.removeProperty('font-size');
      return results.filter(({ sideways, cut }) => sideways > 0 || cut);
    }, SIZES);
    for (const { size, sideways, cut } of found) problems.push(`${name}, ${width} px, ${size}% text: ${sideways} px too wide${cut ? `, cut off: ${cut}` : ''}`);
  }
  await page.setViewportSize(viewport);
}
