// G6 단계 B: 첫 화면 체험용 여행 창, 첫 화면 복원, 첫 화면 AI 결과 붙여넣기, 320px 리플로우, 긴 이름 표시.
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g6');
const browser = await launch('chromium');
const log = [];

try {
  // 1. 첫 화면 보조 진입점들
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await page.goto(`${BASE}&review=g6-b`);
  await page.locator('section.empty-start').waitFor();

  // 체험용 여행 둘러보기 모달
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b1-sample-modal-m', false);
  const m = { sample_modal_m: await measure(page) };
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(200);

  // AI 결과 붙여넣기 단축 진입
  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b2-start-ai-paste-m', false);
  m.start_ai_paste_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(200);

  // 백업 파일로 복원 화면 진입 & 되돌아가기 버튼 유무 확인
  await page.getByRole('button', { name: '백업 파일로 복원', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'b3-start-restore-m', false);
  m.start_restore_m = await measure(page);
  log.push(`===== start restore view text\n${await page.locator('main').innerText()}`);

  // 빈 상태에서 긴 이름 여행(T12 말줄임 확인용)
  await page.goto(`${BASE}&review=g6-b-long`);
  await page.locator('section.empty-start').waitFor();
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('교토·나라·오사카 봄 벚꽃 가족 자유 여행 2032');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.waitForTimeout(500);
  await page.locator('button.trip-switch').click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b4-long-name-switcher-m', false);
  log.push(`===== long name switcher\n${await page.locator('header, #trip-library').allInnerTexts()}`);
  await context.close();

  // 2. 320px 좁은 화면 빈 첫 화면 리플로우
  const narrow = await browser.newContext({ viewport: { width: 320, height: 568 }, timezoneId: 'Asia/Seoul' });
  const nPage = await narrow.newPage();
  await nPage.goto(`${BASE}&review=g6-320`);
  await nPage.locator('section.empty-start').waitFor();
  await nPage.waitForTimeout(300);
  await o.shot(nPage, 'b5-empty-320', false);
  m.empty_320 = await measure(nPage);
  await narrow.close();

  o.write('_b-measure.json', m);
  o.write('_b-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
