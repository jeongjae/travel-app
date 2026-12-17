// G1 단계 A: 여행 중 첫 화면, 다시 열기, 측정
import { launch, openSample, measure, out, MOBILE, DESKTOP } from './lib.mjs';
const o = out('docs/design/diag-2026-12/g1');
const b = await launch();
const at = '2026-10-31T03:00:00Z'; // 10/31 12:00 KST, 1일차
const { context, page } = await openSample(b, { at });
o.write('_a-first-after-open.txt', await page.locator('body').innerText());
await o.shot(page, 'a1-after-sample-open', false);
await page.reload();
await page.waitForTimeout(1200);
o.write('_a-after-reload.txt', await page.locator('body').innerText());
await o.shot(page, 'a2-after-reload', false);
await page.getByRole('button', { name: '오늘', exact: true }).click();
await page.waitForTimeout(600);
await o.shot(page, 'a3-today-m', false);
await o.shot(page, 'a3-today-m-full');
const m = { today_m: await measure(page) };
// 어두운 화면
const d = await openSample(b, { at, dark: true });
await d.page.getByRole('button', { name: '오늘', exact: true }).click();
await d.page.waitForTimeout(600);
await o.shot(d.page, 'a4-today-m-dark', false);
m.today_m_dark = await measure(d.page);
// PC
const p = await openSample(b, { at, device: DESKTOP });
await p.page.getByRole('button', { name: '오늘', exact: true }).click();
await p.page.waitForTimeout(600);
await o.shot(p.page, 'a5-today-pc', false);
m.today_pc = await measure(p.page);
// 오프라인 다시 열기
await page.waitForTimeout(1500);
const sw = await page.evaluate(async () => !!(await navigator.serviceWorker?.getRegistration()));
await context.setOffline(true);
let offline = 'ok';
try {
  await page.reload({ timeout: 8000 });
  await page.waitForTimeout(1500);
  offline = (await page.locator('body').innerText()).slice(0, 300);
  await o.shot(page, 'a6-offline-reload', false);
} catch (e) {
  offline = 'FAIL ' + e.message.split('\n')[0];
}
m.offline = { serviceWorker: sw, result: offline };
o.write('_a-measure.json', m);
await b.close();
