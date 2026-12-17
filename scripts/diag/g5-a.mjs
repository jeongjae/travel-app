// G5 단계 A: 맞춤 시간대 여행(2032-06-01~02, Asia/Tokyo) 여행 중 기록 4종+메모 후 여행 완료(2032-06-04) 회고(T10)·기록 정정(T14).
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g5');
const browser = await launch('chromium');
const log = [];

try {
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await page.goto(`${BASE}&review=g5-custom`);
  await page.locator('section.empty-start').waitFor();

  // 1. 여행 만들기 (계획 버전 2개 이상이 되도록 활동 추가 후 1건 수정)
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('회고 진단 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name: '회고 진단 여행', level: 1 }).waitFor();
  await page.waitForTimeout(1100);

  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.locator('.journey-card-trigger').first().click();
  await page.waitForTimeout(300);

  for (const [title, start] of [
    ['아침 산책', '09:00'],
    ['점심 식사', '12:00'],
    ['오후 전시', '15:00'],
  ]) {
    await page.getByRole('button', { name: '+ 활동', exact: true }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('활동 제목').fill(title);
    await dlg.getByLabel('시각 (선택)', { exact: true }).fill(start);
    await dlg.getByRole('button', { name: '계획 저장', exact: true }).click();
    await dlg.waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(1100);
  }

  // 계획 버전 2 만들기: 오후 전시 15:00 -> 15:30
  await page.getByRole('button', { name: '오후 전시 더보기 메뉴', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '일정 수정', exact: true }).click();
  await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('15:30');
  await page.getByRole('dialog').getByRole('button', { name: '계획 저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1100);

  // 2. 여행 중 시계로 이동(2032-06-01 11:00 JST) 후 방문 2·건너뜀 1·예정 외 1·메모 1 기록
  await page.clock.setFixedTime(new Date('2032-06-01T02:00:00Z'));
  await page.reload();
  await page.getByRole('heading', { name: '회고 진단 여행', level: 1 }).waitFor();
  await page.waitForTimeout(400);

  const day1TextDuring = await page.locator('main').innerText();
  log.push(`===== during trip today\n${day1TextDuring.slice(0, 400)}`);

  // 방문 2건(한 번 눌러 즉시 저장)
  await page
    .locator('.timeline-stop')
    .filter({ hasText: '아침 산책' })
    .getByRole('button', { name: '방문 기록', exact: true })
    .click();
  await page.waitForTimeout(1100);
  await page
    .locator('.timeline-stop')
    .filter({ hasText: '점심 식사' })
    .getByRole('button', { name: '방문 기록', exact: true })
    .click();
  await page.waitForTimeout(1100);

  // 건너뜀 1건(더보기 -> 건너뜀 기록 -> 저장)
  await page.getByRole('button', { name: '오후 전시 더보기 메뉴', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '건너뜀 기록', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1100);

  // 예정 외 1건(+ 기록 -> 저장)
  await page.getByRole('button', { name: '+ 기록', exact: true }).click();
  await page.getByRole('dialog').getByLabel('활동 이름').fill('예정 외 카페');
  await page.getByRole('dialog').getByLabel('기록 메모').fill('예정 없이 들른 동네 카페');
  await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1100);

  // 기록 탭 -> 여행 메모 1건 작성
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '기록 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '여행 메모 쓰기', exact: true }).click();
  await page.getByRole('dialog').getByLabel('메모 본문').fill('여행 첫날 저녁 바람이 선선했다.');
  await page.getByRole('dialog').getByRole('button', { name: '메모 저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1100);

  // 3. 여행 완료 뒤 시계(2032-06-04)
  await page.clock.setFixedTime(new Date('2032-06-04T03:00:00Z'));
  await page.reload();
  await page.getByRole('heading', { name: '회고 진단 여행', level: 1 }).waitFor();
  await page.waitForTimeout(500);
  await o.shot(page, 'a1-today-after-m', false);
  const m = { today_after_m: await measure(page) };
  log.push(`===== after trip today\n${await page.locator('main').innerText()}`);

  // T10: 오늘 -> 회고 이동, 날짜 변경·계획 버전 변경 비교
  await page.locator('main').getByRole('button', { name: '회고', exact: true }).click();
  await page.waitForTimeout(500);
  await o.shot(page, 'a2-retro-after-m', false);
  await o.shot(page, 'a2-retro-after-full-m');
  m.retro_after_m = await measure(page);

  await page.locator('details.retro-count-details summary').click();
  await page.waitForTimeout(200);
  log.push(`===== retro day1 (current plan)\n${await page.locator('main').innerText()}`);

  // 2일차로 바꾸기
  const dateSelect = page.getByLabel('회고 날짜');
  const dayOptions = await dateSelect.locator('option').evaluateAll((opts) => opts.map((el) => el.value));
  log.push(`===== retro date options: ${JSON.stringify(dayOptions)}`);
  if (dayOptions.length > 1) {
    await dateSelect.selectOption(dayOptions[1]);
    await page.waitForTimeout(300);
    await o.shot(page, 'a2b-retro-day2-m', false);
    m.retro_day2_m = await measure(page);
    await dateSelect.selectOption(dayOptions[0]);
    await page.waitForTimeout(300);
  }

  // 비교할 계획 버전: 이전 계획 1 선택
  const verSelect = page.getByLabel('회고 계획 버전');
  const verOptions = await verSelect
    .locator('option')
    .evaluateAll((opts) => opts.map((el) => ({ value: el.value, label: el.textContent })));
  log.push(`===== retro plan version options: ${JSON.stringify(verOptions)}`);
  if (verOptions.length > 1) {
    await verSelect.selectOption(verOptions[1].value);
    await page.waitForTimeout(300);
    await o.shot(page, 'a2c-retro-plan1-m', false);
    m.retro_plan1_m = await measure(page);
    log.push(`===== retro day1 (plan 1)\n${await page.locator('main').innerText()}`);
    await verSelect.selectOption(verOptions[0].value);
    await page.waitForTimeout(200);
  }

  // 기록 목록 + T14: 지난 기록 하나 시각 고치기
  await page.getByRole('tab', { name: '기록', exact: true }).click();
  await page.waitForTimeout(400);
  await o.shot(page, 'a3-records-list-m', false);
  await o.shot(page, 'a3-records-list-full-m');
  m.records_list_m = await measure(page);
  log.push(`===== records before correct\n${await page.locator('main').innerText()}`);

  await page.getByRole('button', { name: '고치기', exact: true }).last().click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a4-record-correct-m', false);
  m.record_correct_m = await measure(page);
  await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('09:30');
  await page.getByRole('dialog').getByLabel('기록 메모').fill('시각을 09:30으로 바로잡음');
  await page.waitForTimeout(1100);
  await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(600);

  // 정정 1회 원문 보기 + 기록 더 보기(⋯) 열기
  await page.locator('details.correction-fold summary').first().click();
  await page.waitForTimeout(200);
  await page.locator('details.row-more summary').first().click();
  await page.waitForTimeout(200);
  await o.shot(page, 'a5-records-corrected-m', false);
  await o.shot(page, 'a5-records-corrected-full-m');
  m.records_corrected_m = await measure(page);
  log.push(`===== records after correct\n${await page.locator('main').innerText()}`);

  o.write('_a-measure.json', m);
  o.write('_a-log.txt', log.join('\n\n'));
  await context.close();
} finally {
  await browser.close();
}
