// G5 단계 B: 체험용 여행 A/B 여행 완료 뒤 상태, 기록 당시 내용 열기, 다크(390×844), PC(1440×900).
import { launch, measure, openSample, out, MOBILE, DESKTOP } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g5');
const browser = await launch('chromium');
const log = [];

try {
  // 1. 모바일 라이트: 체험용 여행 A 여행 중 1건 기록 -> 완료 뒤(2026-11-05)
  const { context, page } = await openSample(browser, {
    which: 'A',
    at: '2026-10-31T03:00:00Z',
    device: MOBILE,
  });
  await page
    .locator('.timeline-stop')
    .filter({ hasText: '가상 활동 1' })
    .getByRole('button', { name: '방문 기록', exact: true })
    .click();
  await page.waitForTimeout(1100);
  await page.clock.setFixedTime(new Date('2026-11-05T03:00:00Z'));
  await page.reload();
  await page.getByRole('heading', { name: /가상 산책 여행 A/, level: 1 }).waitFor();
  await page.waitForTimeout(400);
  await o.shot(page, 'b1-sample-a-after-today-m', false);
  const m = { sample_a_today_after_m: await measure(page) };

  await page.locator('main').getByRole('button', { name: '회고', exact: true }).click();
  await page.waitForTimeout(500);
  await o.shot(page, 'b2-sample-a-retro-m', false);
  await o.shot(page, 'b2-sample-a-retro-full-m');
  m.sample_a_retro_m = await measure(page);
  log.push(`===== sample A retro\n${await page.locator('main').innerText()}`);

  await page.getByRole('tab', { name: '기록', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'b3-sample-a-records-m', false);
  await o.shot(page, 'b3-sample-a-records-full-m');
  m.sample_a_records_m = await measure(page);
  log.push(`===== sample A records\n${await page.locator('main').innerText()}`);

  // ⋯ 기록 더 보기 -> 기록 당시 내용 동작 확인
  const firstMore = page.locator('details.row-more summary').first();
  if (await firstMore.isVisible().catch(() => false)) {
    await firstMore.click();
    await page.waitForTimeout(200);
    await o.shot(page, 'b3b-record-more-open-m', false);
    const ctxBtn = page.locator('details.row-more[open]').getByRole('button', { name: '기록 당시 내용', exact: true });
    if (await ctxBtn.isVisible().catch(() => false)) {
      await ctxBtn.click();
      await page.waitForTimeout(400);
      await o.shot(page, 'b3c-record-context-after-m', false);
      m.record_context_m = await measure(page);
      log.push(`===== after clicking 기록 당시 내용\n${await page.locator('main').innerText()}`);
    }
  }
  await context.close();

  // 2. 모바일 다크: 체험용 여행 A 완료 뒤
  const dark = await openSample(browser, {
    which: 'A',
    at: '2026-11-05T03:00:00Z',
    device: MOBILE,
    dark: true,
  });
  await dark.page.locator('main').getByRole('button', { name: '회고', exact: true }).click();
  await dark.page.waitForTimeout(400);
  await o.shot(dark.page, 'b4-retro-dark-m', false);
  m.retro_dark_m = await measure(dark.page);
  await dark.page.getByRole('tab', { name: '기록', exact: true }).click();
  await dark.page.waitForTimeout(400);
  await o.shot(dark.page, 'b5-records-dark-m', false);
  m.records_dark_m = await measure(dark.page);
  await dark.context.close();

  // 3. PC 1440×900: 체험용 여행 A 완료 뒤
  const pc = await openSample(browser, {
    which: 'A',
    at: '2026-11-05T03:00:00Z',
    device: DESKTOP,
  });
  await pc.page.locator('main').getByRole('button', { name: '회고', exact: true }).click();
  await pc.page.waitForTimeout(400);
  await o.shot(pc.page, 'b6-retro-pc', false);
  m.retro_pc = await measure(pc.page);
  await pc.page.getByRole('tab', { name: '기록', exact: true }).click();
  await pc.page.waitForTimeout(400);
  await o.shot(pc.page, 'b7-records-pc', false);
  m.records_pc = await measure(pc.page);
  await pc.context.close();

  o.write('_b-measure.json', m);
  o.write('_b-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
