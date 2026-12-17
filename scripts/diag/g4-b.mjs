// G4 단계 B: T3(+ 활동 연속 추가 2.5초 간격 G1-14 재확인, 시각 수정, 순서 바꾸기), + 숙박, + 이동, 하루 ⋯ 메뉴(날짜 정보·더하기·AI).
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g4');
const browser = await launch('chromium');
const log = [];

try {
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await page.goto(`${BASE}&review=g4-t3`);
  await page.locator('section.empty-start').waitFor();

  // 시간대 있는 여행 생성(2032-06-01~02, Asia/Tokyo)
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('계획 진단 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name: '계획 진단 여행', level: 1 }).waitFor();
  await page.waitForTimeout(1100);

  // 일정 -> 1일차 진입
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.waitForTimeout(300);
  await page.locator('.journey-card-trigger').first().click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b1-empty-day-m', false);
  const m = { empty_day_m: await measure(page) };

  // G1-14 사람 속도 재현(저장 뒤 2.5초 대기하며 활동 3개 연속 추가)
  const acts = [
    ['아침 공원 산책', '09:00', '10:00'],
    ['점심 식당', '12:00', '13:00'],
    ['오후 미술관', '15:00', ''],
  ];
  const g14Results = [];
  for (let i = 0; i < acts.length; i++) {
    const [title, start, end] = acts[i];
    await page.getByRole('button', { name: '+ 활동', exact: true }).click();
    await page.waitForTimeout(250);
    const dialog = page.getByRole('dialog');
    if (i === 0) {
      await o.shot(page, 'b2-add-activity-m', false);
      m.add_activity_m = await measure(page);
    }
    await dialog.getByLabel('활동 제목').fill(title);
    await dialog.getByLabel('시각 (선택)', { exact: true }).fill(start);
    if (end) {
      await dialog.getByLabel('종료 시각 (선택)').fill(end);
    }
    await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
    const hidden = await dialog.waitFor({ state: 'hidden', timeout: 8000 }).then(
      () => true,
      () => false,
    );
    const errors = await dialog
      .locator('.error, [role=alert]')
      .allInnerTexts()
      .catch(() => []);
    g14Results.push({ title, hidden, errors });
    if (!hidden) {
      await o.shot(page, `b2-conflict-${i}`, false);
      await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 10000 });
    }
    await page.waitForTimeout(2500);
  }
  log.push(`===== G1-14 human pace (2.5s gap)\n${JSON.stringify(g14Results, null, 2)}`);

  // + 숙박 창 열기 및 저장
  await page.getByRole('button', { name: '+ 숙박', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b3-add-stay-m', false);
  m.add_stay_m = await measure(page);
  await page.getByRole('dialog').getByLabel('숙박 이름·거점').fill('가상 호텔');
  await page.waitForTimeout(1100);
  await page.getByRole('dialog').getByRole('button', { name: /저장/ }).click();
  await page.waitForTimeout(1100);

  // + 이동 창 열기 및 측정
  await page.getByRole('button', { name: '+ 이동', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b4-add-leg-m', false);
  m.add_leg_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  // T3-2: 활동 시각 고치기(오후 미술관 15:00 -> 11:00) 및 순서 확인
  await page.getByRole('button', { name: '오후 미술관 더보기 메뉴', exact: true }).click();
  await page.waitForTimeout(200);
  await o.shot(page, 'b5a-activity-menu-m', false);
  await page.locator('.action-menu-panel').getByRole('button', { name: '일정 수정', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b5b-edit-activity-m', false);
  await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('11:00');
  await page.waitForTimeout(1100);
  await page.getByRole('dialog').getByRole('button', { name: '계획 저장', exact: true }).click();
  await page.waitForTimeout(1100);
  const titlesAfterTimeEdit = await page.locator('.timeline-stop h3').allInnerTexts();
  log.push(`===== after time edit (15:00->11:00)\n${JSON.stringify(titlesAfterTimeEdit)}`);

  // T3-3: 순서 바꾸기(편집 드래그 모드 + ⋯ 위로/아래로)
  await page.getByRole('button', { name: '편집', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b6-reorder-mode-m', false);
  m.reorder_mode_m = await measure(page);
  await page.getByRole('button', { name: '취소', exact: true }).click();
  await page.waitForTimeout(300);

  await page.getByRole('button', { name: '오후 미술관 더보기 메뉴', exact: true }).click();
  await page.waitForTimeout(200);
  await page.locator('.action-menu-panel').getByRole('button', { name: '오후 미술관 위로', exact: true }).click();
  await page.waitForTimeout(1100);
  const titlesAfterMoveUp = await page.locator('.timeline-stop h3').allInnerTexts();
  log.push(`===== after move up\n${JSON.stringify(titlesAfterMoveUp)}`);
  await o.shot(page, 'b6b-after-move-up-m', false);

  // 하루 ⋯ 메뉴(이 날 메뉴): 날짜 정보 수정, 날짜 더하기, AI로 일정 고치기
  await page.getByRole('button', { name: '이 날 메뉴', exact: true }).click();
  await page.waitForTimeout(200);
  await o.shot(page, 'b7a-day-menu-m', false);
  await page.locator('.action-menu-panel').getByRole('button', { name: '날짜 정보 수정', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b7b-day-info-m', false);
  m.day_info_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  await page.getByRole('button', { name: '이 날 메뉴', exact: true }).click();
  await page.waitForTimeout(200);
  await page.locator('.action-menu-panel').getByRole('button', { name: '날짜 더하기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b8-add-day-m', false);
  m.add_day_m = await measure(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page.waitForTimeout(300);

  await page.getByRole('button', { name: '이 날 메뉴', exact: true }).click();
  await page.waitForTimeout(200);
  await page.locator('.action-menu-panel').getByRole('button', { name: 'AI로 일정 고치기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b9-day-ai-export-m', false);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

  o.write('_b-measure.json', m);
  o.write('_b-log.txt', log.join('\n\n'));
  await context.close();
} finally {
  await browser.close();
}
