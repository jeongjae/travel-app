// G1 단계 B: 방문 기록(T7), 활동·하루 메뉴, 다음 활동 강조
import { launch, openSample, measure, out } from './lib.mjs';
const o = out('docs/design/diag-2026-12/g1');
const b = await launch();
const log = [];
const { page } = await openSample(b, { at: '2026-11-02T00:30:00Z' }); // 11/2 09:30 KST, 3일차 10:00 활동 전
await page.getByRole('button', { name: '오늘', exact: true }).click();
await page.waitForTimeout(500);
await o.shot(page, 'b1-today-day3-0930', false);
log.push(['day3 0930', await page.locator('body').innerText()]);
// 활동 ⋯ 메뉴
await page.getByRole('button', { name: /가상 활동 4 더보기 메뉴/ }).click();
await page.waitForTimeout(300);
await o.shot(page, 'b2-activity-menu', false);
log.push(['activity menu', await page.locator('body').innerText()]);
const mMenu = await measure(page);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
// 하루 ⋯ 메뉴
await page.getByRole('button', { name: '이 날 메뉴' }).click();
await page.waitForTimeout(300);
await o.shot(page, 'b3-day-menu', false);
log.push(['day menu', await page.locator('body').innerText()]);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
// T7 방문 기록
await page.getByRole('button', { name: '방문 기록' }).first().click();
await page.waitForTimeout(500);
await o.shot(page, 'b4-visit-dialog', false);
await o.shot(page, 'b4-visit-dialog-full');
log.push(['visit dialog', await page.locator('body').innerText()]);
const fields = await page
  .locator(
    'dialog input, dialog select, dialog textarea, [role=dialog] input, [role=dialog] select, [role=dialog] textarea',
  )
  .evaluateAll((els) =>
    els.map((e) => ({ type: e.type, label: e.labels?.[0]?.innerText ?? e.getAttribute('aria-label'), value: e.value })),
  );
log.push(['visit fields', JSON.stringify(fields)]);
const mVisit = await measure(page);
o.write('_b-measure.json', { menu: mMenu, visit: mVisit });
o.write('_b-log.txt', log.map(([k, v]) => `===== ${k}\n${v}`).join('\n'));
await b.close();
