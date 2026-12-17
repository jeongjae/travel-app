// G2 단계 A: 체험용 여행 A(여행 전)의 오늘->준비 진입, T4(할 일 체크·예약 확인), 회화·AI 준비 자료, 어두운 화면·PC·WebKit 측정.
import { launch, openSample, measure, out, MOBILE, DESKTOP, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g2');
const atPreTrip = '2026-10-19T03:00:00Z'; // 10/19 12:00 KST, 시작(10/31) 12일 전
const log = [];
const note = async (page, label) => {
  log.push(`===== ${label}\n${await page.locator('body').innerText()}`);
};

const browser = await launch('chromium');
try {
  // 1. 모바일 밝은 화면: 여행 전 오늘 화면 -> 할 일 n개 남음 -> 준비(할 일·예약·회화·AI 준비 자료)
  const { context, page } = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE });
  await page.getByRole('button', { name: '오늘', exact: true }).click();
  await page.waitForTimeout(500);
  await o.shot(page, 'a1-pretrip-today-m', false);
  await o.shot(page, 'a1-pretrip-today-m-full');
  await note(page, 'pretrip today');

  const m = { pretrip_today_m: await measure(page) };

  const todoJump = page.getByRole('button', { name: /할 일 \d+개 남음/ });
  log.push(`===== todoJump\nvisible=${await todoJump.isVisible()} text=${await todoJump.innerText()}`);
  await todoJump.click();
  await page.waitForTimeout(600);
  await o.shot(page, 'a2-prep-top-m', false);
  await o.shot(page, 'a2-prep-full-m');
  await note(page, 'prep top (after jump)');
  m.prep_m = await measure(page);

  // T4-1: 할 일 하나 체크
  const firstTask = page.locator('.task-check-btn').first();
  const taskTextBefore = await firstTask.innerText();
  await firstTask.click();
  await page.waitForTimeout(800);
  await o.shot(page, 'a3-after-task-check-m', false);
  await note(page, 'after task check');
  log.push(`===== task checked\nbefore=${taskTextBefore.replace(/\n/g, ' | ')}`);
  m.prep_after_task_m = await measure(page);

  // T4-2: 예약 섹션 및 자세히 펼치기·편집 열기
  const bookingSection = page.getByRole('region', { name: '예약' });
  await bookingSection.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await o.shot(page, 'a4-prep-booking-m', false);
  const bookingDetails = bookingSection.locator('details').first();
  if (await bookingDetails.count()) {
    await bookingDetails.locator('summary').click();
    await page.waitForTimeout(300);
    await o.shot(page, 'a4-prep-booking-open-m', false);
  }
  const bookingEditBtn = bookingSection.getByRole('button', { name: /상태 변경|상태 수정|수정/ }).first();
  if (await bookingEditBtn.count()) {
    await bookingEditBtn.click();
    await page.waitForTimeout(300);
    await o.shot(page, 'a4-prep-booking-edit-m', false);
    m.booking_edit_m = await measure(page);
    await page.getByRole('button', { name: '취소', exact: true }).click();
    await page.waitForTimeout(300);
  }

  // 회화 & AI 준비 자료 영역 스크롤 캡처 + 회화 링크/여행 가이드 작성
  const phraseSection = page.getByRole('region', { name: '회화' });
  await phraseSection.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await o.shot(page, 'a5-prep-phrases-m', false);

  const aiPrepSection = page.getByRole('region', { name: 'AI 준비 자료' });
  await aiPrepSection.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await o.shot(page, 'a6-prep-ai-records-m', false);

  // 여행 가이드 열었다가 ‹ 준비 뒤로 복귀 경로 확인
  const firstGuideLink = phraseSection.locator('nav.preparation-links button').first();
  if (await firstGuideLink.count()) {
    await firstGuideLink.click();
    await page.waitForTimeout(500);
    await o.shot(page, 'a6b-prep-guide-detail-m', false);
    m.prep_guide_detail_m = await measure(page);
    const backPrep = page.getByRole('button', { name: '‹ 준비', exact: true });
    const backCount = await backPrep.count();
    log.push(`===== prep guide back buttons\ncount=${backCount}`);
    if (backCount > 0) {
      await backPrep.first().click();
      await page.waitForTimeout(400);
    }
  }
  await context.close();

  // 2. 모바일 어두운 화면: 더보기 -> 준비 경로
  const darkCtx = await openSample(browser, { at: atPreTrip, which: 'A', device: MOBILE, dark: true });
  await darkCtx.page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await darkCtx.page.waitForTimeout(300);
  await o.shot(darkCtx.page, 'a7a-more-dark-m', false);
  await darkCtx.page.getByRole('button', { name: '준비', exact: true }).click();
  await darkCtx.page.waitForTimeout(600);
  await o.shot(darkCtx.page, 'a7-prep-dark-m', false);
  m.prep_dark_m = await measure(darkCtx.page);
  await darkCtx.context.close();

  // 3. PC 1440×900: 준비 화면 + 할 일 체크 + 예약
  const pc = await openSample(browser, { at: atPreTrip, which: 'A', device: DESKTOP });
  await pc.page.getByRole('button', { name: /할 일 \d+개 남음/ }).click();
  await pc.page.waitForTimeout(600);
  await o.shot(pc.page, 'a8-prep-pc', false);
  await o.shot(pc.page, 'a8-prep-pc-full');
  m.prep_pc = await measure(pc.page);
  await pc.context.close();

  o.write('_a-measure.json', m);
} finally {
  await browser.close();
}

// 4. WebKit 390×844 실행: 시작 화면·새 여행 모달 레이아웃 측정 및 IndexedDB 제약 확인
const wk = await launch('webkit');
try {
  const ctx = await wk.newContext({ ...MOBILE, locale: 'ko-KR' });
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.waitForTimeout(800);
  await o.shot(page, 'a9-webkit-start-m', false);
  const startBody = await page.locator('body').innerText();
  const startWk = await measure(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).first().click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a9b-webkit-newtrip-modal-m', false);
  const modalWk = await measure(page);
  o.write('_a-webkit-measure.json', { startBody, startWk, modalWk });
  await ctx.close();
} finally {
  await wk.close();
}

o.write('_a-log.txt', log.join('\n\n'));
