// G3 단계 A: 공통 틀(하단 탭 5개, 뒤로 링크, 더보기·고급 메뉴, 어두운 화면, PC, 200% 확대), T11 백업 저장, T11b 새 빈 공간 복원.
import { resolve } from 'node:path';
import { launch, openSample, measure, out, MOBILE, DESKTOP, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g3');
const atPreTrip = '2026-10-19T03:00:00Z';
const atDuringTrip = '2026-10-31T03:00:00Z';
const backupFile = resolve('.cache/diag/g3-backup.zip');
const log = [];

const snapMeasure = async (page, label) => {
  const res = await measure(page);
  const currentTabs = await page
    .locator('nav.journey-bottomnav button')
    .evaluateAll((els) =>
      els.map((el) => ({
        text: el.textContent?.trim(),
        current: el.getAttribute('aria-current'),
        focused: el === document.activeElement,
      })),
    )
    .catch(() => []);
  log.push(`===== ${label}\ncurrentTabs=${JSON.stringify(currentTabs)}`);
  return res;
};

const browser = await launch('chromium');
try {
  // 1. 여행 전 체험용 여행 A (390×844 밝음): 하단 탭 5개·더보기·고급·하위 화면·T11 백업
  const { context, page } = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE });
  const m = {};

  for (const tabName of ['오늘', '일정', '가이드', '기록', '더보기']) {
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: tabName, exact: true })
      .click();
    await page.waitForTimeout(300);
    await snapMeasure(page, `tab-${tabName}`);
  }

  await o.shot(page, 'a1-more-m', false);
  await o.shot(page, 'a1-more-full-m');
  m.more_m = await snapMeasure(page, 'more-collapsed');

  // 고급 메뉴 펼치기
  const advDetails = page.locator('details.more-advanced');
  await advDetails.locator('summary').click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a2-more-advanced-m', false);
  m.more_advanced_m = await snapMeasure(page, 'more-advanced-open');
  log.push(`===== more menu text\n${await page.getByRole('navigation', { name: '더보기 메뉴' }).innerText()}`);

  // 더보기 하위 화면 점검: 지도, AI 도우미, 여행 정보
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '지도', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a3-more-map-m', false);
  m.more_map_m = await snapMeasure(page, 'more-map');
  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await page.waitForTimeout(300);

  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: 'AI 도우미', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a4-more-ai-m', false);
  m.more_ai_m = await snapMeasure(page, 'more-ai');
  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await page.waitForTimeout(300);

  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '여행 정보', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a5-more-tripinfo-m', false);
  m.more_tripinfo_m = await snapMeasure(page, 'more-tripinfo');
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  // T11: 더보기 > 백업·복원 -> 백업 파일 만들기 & 여행이 있을 때 복원 차단 + 새 빈 공간에서 복원하기 확인
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '백업·복원', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a6-backup-before-m', false);
  await o.shot(page, 'a6-backup-before-full-m');
  m.backup_before_m = await snapMeasure(page, 'backup-before');
  log.push(`===== backup page text before\n${await page.locator('main').innerText()}`);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '백업 파일 만들기', exact: true }).click();
  await page.getByText(/백업 파일을 만들었습니다/, { exact: false }).waitFor({ timeout: 15000 });
  const dl = await downloadPromise;
  await dl.saveAs(backupFile);
  await page.waitForTimeout(500);
  await o.shot(page, 'a7-backup-after-m', false);
  m.backup_after_m = await snapMeasure(page, 'backup-after');
  log.push(`===== backup page text after\n${await page.locator('main').innerText()}`);
  log.push(`===== downloaded filename\n${dl.suggestedFilename()}`);

  // 새 빈 공간에서 복원하기 버튼 동작 확인
  const newSpaceBtn = page.getByRole('button', { name: '새 빈 공간에서 복원하기', exact: true });
  log.push(`===== newSpaceBtn visible\n${await newSpaceBtn.isVisible()}`);
  if (await newSpaceBtn.isVisible()) {
    await newSpaceBtn.click();
    await page.waitForTimeout(600);
    await o.shot(page, 'a7b-new-space-restore-m', false);
    log.push(`===== newSpace url\n${page.url()}\n${(await page.locator('body').innerText()).slice(0, 400)}`);
  }
  await context.close();

  // T11b: 완전히 새로운 브라우저 컨텍스트(빈 저장소)에서 g3-backup.zip 복원
  const restoreCtx = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const restorePage = await restoreCtx.newPage();
  await restorePage.clock.setFixedTime(new Date(atPreTrip));
  await restorePage.goto(`${BASE}&review=g3-restore-clean`);
  await restorePage.getByRole('button', { name: '백업 파일로 복원', exact: true }).click();
  await restorePage.waitForTimeout(400);
  await o.shot(restorePage, 'a8-restore-empty-m', false);
  m.restore_empty_m = await snapMeasure(restorePage, 'restore-empty');
  await restorePage.getByLabel('백업 파일 고르기').setInputFiles(backupFile);
  await restorePage.getByText(/여행 1개 · 만든 날/, { exact: false }).waitFor({ timeout: 15000 });
  await restorePage.waitForTimeout(400);
  await o.shot(restorePage, 'a9-restore-preview-m', false);
  m.restore_preview_m = await snapMeasure(restorePage, 'restore-preview');
  await restorePage.getByRole('button', { name: '복원하기', exact: true }).click();
  await restorePage.getByText(/복원을 마쳤습니다/, { exact: false }).waitFor({ timeout: 15000 });
  await restorePage.waitForTimeout(500);
  await o.shot(restorePage, 'a10-restore-done-m', false);
  log.push(`===== restore done\n${(await restorePage.locator('body').innerText()).slice(0, 400)}`);
  await restoreCtx.close();

  // 2. 여행 중(10/31) 상태의 더보기·백업 화면
  const during = await openSample(browser, { at: atDuringTrip, which: 'A', device: MOBILE });
  await during.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await during.page.waitForTimeout(400);
  await o.shot(during.page, 'a11-during-more-m', false);
  m.during_more_m = await snapMeasure(during.page, 'during-more');
  await during.context.close();

  // 3. 어두운 화면: 더보기(고급 펼침) + 백업·복원
  const dark = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE, dark: true });
  await dark.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await dark.page.waitForTimeout(300);
  await dark.page.locator('details.more-advanced summary').click();
  await dark.page.waitForTimeout(300);
  await o.shot(dark.page, 'a12-more-dark-m', false);
  m.more_dark_m = await snapMeasure(dark.page, 'more-dark');
  await dark.page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '백업·복원', exact: true })
    .click();
  await dark.page.waitForTimeout(400);
  await o.shot(dark.page, 'a13-backup-dark-m', false);
  m.backup_dark_m = await snapMeasure(dark.page, 'backup-dark');
  await dark.context.close();

  // 4. PC 1440×900: 더보기 + 백업·복원
  const pc = await openSample(browser, { at: atPreTrip, which: 'A', device: DESKTOP });
  await pc.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await pc.page.waitForTimeout(300);
  await o.shot(pc.page, 'a14-more-pc', false);
  m.more_pc = await snapMeasure(pc.page);
  await pc.page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '백업·복원', exact: true })
    .click();
  await pc.page.waitForTimeout(300);
  await o.shot(pc.page, 'a15-backup-pc', false);
  m.backup_pc = await snapMeasure(pc.page);
  await pc.context.close();

  // 5. 브라우저 200% 확대 재배치 (1440/2 또는 390px 기준 CSS zoom 200% 검증 + 320px/195px check)
  const zoomCtx = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE });
  await zoomCtx.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await zoomCtx.page.waitForTimeout(300);
  await zoomCtx.page.evaluate(() => {
    document.documentElement.style.zoom = '2';
  });
  await zoomCtx.page.waitForTimeout(300);
  await o.shot(zoomCtx.page, 'a16-zoom200-more-m', false);
  m.zoom200_more_m = await zoomCtx.page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  // 200% 뷰포트 폭(390/2=195px 또는 PC 1440/2=720px, WCAG 2.2 B3 기준: 1280px 기준 400%=320px / 390px 200%는 195px)
  await zoomCtx.page.evaluate(() => {
    document.documentElement.style.zoom = '';
  });
  await zoomCtx.page.setViewportSize({ width: 320, height: 640 });
  await zoomCtx.page.waitForTimeout(300);
  m.reflow320_more = await measure(zoomCtx.page);
  await o.shot(zoomCtx.page, 'a16b-reflow320-more', false);
  await zoomCtx.page.setViewportSize({ width: 195, height: 422 });
  await zoomCtx.page.waitForTimeout(300);
  m.reflow195_more = await measure(zoomCtx.page);
  await o.shot(zoomCtx.page, 'a16c-reflow195-more', false);
  await zoomCtx.context.close();

  o.write('_a-measure.json', m);
  o.write('_a-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
