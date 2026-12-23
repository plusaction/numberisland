import { expect, type Page, type TestInfo } from '@playwright/test';

/** Append `renderer=webgl` for the webgl project. */
export function url(info: TestInfo, path: string): string {
  if (info.project.name !== 'webgl') return path;
  return `${path + (path.includes('?') ? '&' : '?')}renderer=webgl`;
}

export async function collectErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/** True when the world canvas shows real content (many distinct colours, not a flat clear colour). */
export async function nonBlank(page: Page): Promise<boolean> {
  const png = await page.locator('canvas').first().screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 40;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 64, 40);
    const d = ctx.getImageData(0, 0, 64, 40).data;
    const colours = new Set<number>();
    for (let i = 0; i < d.length; i += 4)
      colours.add(
        ((d[i] as number) >> 4) * 256 + ((d[i + 1] as number) >> 4) * 16 + ((d[i + 2] as number) >> 4),
      );
    return colours.size > 40;
  }, png.toString('base64'));
}

export async function startFresh(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    await Promise.all(
      dbs.map(
        (d) =>
          new Promise((r) => {
            const req = indexedDB.deleteDatabase(d.name ?? '');
            req.onsuccess = req.onerror = req.onblocked = () => r(null);
          }),
      ),
    );
  });
  await page.reload();
}

export async function throughPlacement(page: Page) {
  await page.getByText('모험 시작!').click();
  // the placement loads on its own (V3 3.3): wait for whichever screen comes, then answer until the island
  await expect(page.getByTestId('placement').or(page.getByTestId('hub')).first()).toBeVisible({
    timeout: 30_000,
  });
  for (let i = 0; i < 12; i++) {
    if (await page.getByTestId('hub').isVisible()) break;
    const btn = page.locator('[data-testid=choices] button').first();
    if (await btn.isVisible()) await btn.click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByTestId('hub')).toBeVisible({ timeout: 30_000 });
}

/** Open ⚙, hold the grown-up door for its 3 seconds and answer its product (V2 6.1, SPEC §13). */
export async function openGrownUp(page: Page) {
  if (!(await page.getByTestId('settings').isVisible())) await page.getByTestId('open-settings').click();
  const gate = page.getByTestId('parent-gate');
  await gate.scrollIntoViewIfNeeded();
  const box = await gate.boundingBox();
  if (!box) throw new Error('grown-up door not on screen');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const check = page.getByTestId('parent-check');
  await check.waitFor({ timeout: 10_000 });
  await page.mouse.up();
  const a = Number(await check.getAttribute('data-a'));
  const b = Number(await check.getAttribute('data-b'));
  await page.getByTestId('parent-answer').fill(String(a * b));
  await page.getByTestId('parent-ok').click();
  await page.getByTestId('parent').waitFor({ timeout: 10_000 });
}

/** Open 🎁 내 보물 on the island (the tree, the dex and the bag live there, D102). */
export async function openTreasure(page: Page) {
  await page.getByTestId('open-treasure').click();
  await page.getByTestId('treasure').waitFor({ timeout: 30_000 });
}

/** Skip the boat trip, unless the boat has already arrived by itself (a few seconds; slow machines click late). */
export async function skipTrip(page: Page) {
  await page
    .getByTestId('boat-skip')
    .click({ timeout: 10_000 })
    .catch(() => {});
  await page.getByTestId('boat-trip').waitFor({ state: 'detached', timeout: 30_000 });
}
