// G3 단계 B: 새 여행 만든 직후 하단 탭 상태, 여행 정보(이름 바꾸기), T13 아직 가지 않은 여행 삭제(및 여행 중 차단 상태).
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g3');
const browser = await launch('chromium');
const log = [];

const createCustomTrip = async (page, name, start, end) => {
  await page.locator('section.empty-start, .trip-switch').first().waitFor();
  const startBtn = page.locator('section.empty-start').getByRole('button', { name: '새 여행', exact: true });
  if (await startBtn.isVisible()) {
    await startBtn.click();
  } else {
    await page.locator('.trip-switch').click();
    await page.locator('.journey-library').waitFor();
    await page.locator('.journey-library').getByRole('button', { name: '새 여행', exact: true }).click();
  }
  await page.waitForTimeout(200);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill(start);
  await page.getByLabel('종료 날짜').fill(end);
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name, level: 1 }).waitFor();
  await page.waitForTimeout(1100);
};

try {
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-06-02T03:00:00Z')); // 6/2: 하나는 여행 중(차단 확인용), 둘은 아직 가지 않음
  await page.goto(`${BASE}&review=g3-delete`);

  // 1. 여행 중 1개 + 아직 가지 않은 여행 2개 만들고 직후 하단 탭 상태 점검(G1 캡처 오늘·일정 겹쳐 보임 원인 확인)
  await createCustomTrip(page, '지금 여행 중', '2032-06-01', '2032-06-03');
  await createCustomTrip(page, '남길 미래 여행', '2032-08-01', '2032-08-03');
  await o.shot(page, 'b1-after-create-tabs-m', false);
  const tabAudit = await page.locator('nav.journey-bottomnav button').evaluateAll((els) =>
    els.map((el) => {
      const cs = getComputedStyle(el);
      return {
        text: el.textContent?.trim(),
        ariaCurrent: el.getAttribute('aria-current'),
        isFocus: el === document.activeElement,
        color: cs.color,
        bg: cs.backgroundColor,
        borderTop: cs.borderTopColor,
      };
    }),
  );
  log.push(`===== after create tab audit\n${JSON.stringify(tabAudit, null, 2)}`);

  await createCustomTrip(page, '지울 미래 여행', '2032-07-01', '2032-07-02');
  const m = {};

  // 2. 더보기 > 여행 정보: 이름 바꾸기(직접 만든 여행 vs 체험용 여행 차이 확인)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await page.waitForTimeout(300);
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '여행 정보', exact: true })
    .click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b2-trip-info-edit-m', false);
  m.trip_info_m = await measure(page);

  await page.getByRole('dialog').getByLabel('여행 이름').fill('지울 여행 2');
  await page.waitForTimeout(1100);
  await page.getByRole('dialog').getByRole('button', { name: '이름 저장', exact: true }).click();
  await page.waitForTimeout(1100);
  log.push(`===== after rename\nheading=${await page.getByRole('heading', { level: 1 }).innerText()}`);

  // 3. T13: 더보기 > 여행 삭제 화면(미래 2 + 여행 중 1 차단 상태) -> 하나 골라 삭제
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '여행 삭제', exact: true })
    .click();
  await page.waitForTimeout(400);
  await o.shot(page, 'b3-delete-list-m', false);
  m.delete_list_m = await measure(page);
  log.push(`===== delete list text\n${await page.locator('main').innerText()}`);

  const deleteCheck = page.locator('li.trip-delete-row', { hasText: '지울 여행 2' }).locator('input[type="checkbox"]');
  await deleteCheck.check();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: '여행 1개 삭제', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'b4-delete-confirm-m', false);
  m.delete_confirm_m = await measure(page);

  const focusBefore = await page.evaluate(() => document.activeElement?.textContent?.trim());
  log.push(`===== delete confirm focus\nfocus=${focusBefore}`);

  await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();
  await page.waitForTimeout(1200);
  await o.shot(page, 'b5-after-delete-m', false);
  log.push(
    `===== after delete\nheading=${await page.getByRole('heading', { level: 1 }).innerText()}\nmain=${await page.locator('main').innerText()}\ntoast=${await page.locator('.toast-notice').allInnerTexts()}`,
  );

  // 상단 여행 목록(▾) 모양 캡처
  await page.locator('.trip-switch').click();
  await page.locator('.journey-library').waitFor();
  await o.shot(page, 'b6-trip-list-sheet-m', false);
  m.trip_list_m = await measure(page);

  o.write('_b-measure.json', m);
  o.write('_b-log.txt', log.join('\n\n'));
  await context.close();
} finally {
  await browser.close();
}
