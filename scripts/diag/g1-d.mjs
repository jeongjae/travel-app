// G1 단계 D: T9 장소 열고 돌아오기(체험용 여행 A, 1일차)
import { launch, openSample, measure, out } from './lib.mjs';
const o = out('docs/design/diag-2026-12/g1');
const b = await launch();
const { page } = await openSample(b, { at: '2026-10-31T03:00:00Z' });
await page.getByRole('button', { name: '오늘', exact: true }).click();
await page.waitForTimeout(400);
const btn = page.getByRole('button', { name: /장소 안내/ }).nth(1);
await btn.scrollIntoViewIfNeeded();
const before = await page.evaluate(() => window.scrollY);
await btn.click();
await page.waitForTimeout(700);
await o.shot(page, 'd1-place-page', false);
await o.shot(page, 'd1-place-page-full');
const placeText = await page.locator('body').innerText();
const m = await measure(page);
const backs = await page
  .locator('.back-link')
  .evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText).trim()));
await page.locator('.back-link').first().first().click();
await page.waitForTimeout(700);
const after = await page.evaluate(() => window.scrollY);
const focused = await page.evaluate(() =>
  (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || '').trim(),
);
await o.shot(page, 'd2-after-back', false);
// 브라우저 뒤로 가기도 시험
await btn.click();
await page.waitForTimeout(500);
await page.goBack().catch(() => {});
await page.waitForTimeout(700);
const afterBrowserBack = { url: page.url(), text: (await page.locator('body').innerText()).slice(0, 200) };
o.write('_d-log.json', {
  before,
  after,
  focused,
  backs,
  afterBrowserBack,
  placeText: placeText.slice(0, 1500),
  measure: m,
});
await b.close();
