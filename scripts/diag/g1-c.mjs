// G1 단계 C: 시간대 있는 가상 여행을 직접 만들고(2032-06-01~03, Asia/Tokyo) 여행 중 둘째 날 10:00에 T6~T8을 해 본다.
import { launch, measure, out, MOBILE, BASE } from './lib.mjs';
const o = out('docs/design/diag-2026-12/g1');
const b = await launch();
const ctx = await b.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
const page = await ctx.newPage();
await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
const log = [];
const note = async (k) => log.push([k, await page.locator('body').innerText()]);
await page.goto(BASE);
await page.getByRole('button', { name: '새 여행', exact: true }).first().click();
await page
  .getByRole('dialog')
  .getByRole('button', { name: /^직접 만들기/ })
  .click();
await page.getByLabel('여행 이름').fill('가상 도시 여행');
await page.getByLabel('시작 날짜').fill('2032-06-01');
await page.getByLabel('종료 날짜').fill('2032-06-03');
await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
await page.getByLabel('기본 지역').fill('가상 시');
await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
await page.getByRole('heading', { name: '가상 도시 여행', level: 1 }).waitFor();
// 둘째 날로 가서 활동 셋 추가(여행 전에는 일정 탭이 열리므로 오늘 탭에서 날짜를 고른다)
await page.waitForTimeout(800);
await note('after create');
await o.shot(page, 'c00-after-create', false);
await page.getByRole('button', { name: '첫째 날 보기', exact: true }).click();
await page.waitForTimeout(500);
await page.getByRole('navigation', { name: '날짜별 일정' }).locator('button[data-date="2032-06-02"]').click();
const acts = [
  ['가상 시장 구경', '09:00', '10:30', '아침 시장'],
  ['가상 점심 식당', '12:00', '13:00', ''],
  ['가상 전망대', '15:00', '', ''],
];
const GAP = Number(process.env.GAP ?? 0);
for (const [title, start, end, summary] of acts) {
  await page.waitForTimeout(GAP);
  await page.getByRole('button', { name: '+ 활동', exact: true }).click();
  const d = page.getByRole('dialog');
  if (title === '가상 시장 구경') {
    await o.shot(page, 'c0-add-activity-dialog', false);
  }
  await d.getByLabel('활동 제목').fill(title);
  await d.getByLabel('시각 (선택)', { exact: true }).fill(start);
  if (end) {
    await d.getByLabel('종료 시각 (선택)').fill(end);
  }
  if (summary) {
    await d.getByLabel('설명 (선택)').fill(summary);
  }
  await page.waitForTimeout(300);
  await d.getByRole('button', { name: '계획 저장', exact: true }).click();
  if (
    !(await d.waitFor({ state: 'hidden', timeout: 8000 }).then(
      () => true,
      () => false,
    ))
  ) {
    console.log('retry save', title);
    await o.shot(page, 'zz-stuck-' + start.replace(':', ''), true);
    console.log(await page.locator('.error, [role=alert], .notice, .toast-notice').allInnerTexts());
    await d.getByRole('button', { name: '계획 저장', exact: true }).click();
    await d.waitFor({ state: 'hidden', timeout: 15000 });
  }
}
// 여행 중 둘째 날 10:00(도쿄)으로 시계를 옮기고 앱을 다시 연다
await page.clock.setFixedTime(new Date('2032-06-02T01:00:00Z'));
await page.reload();
await page.waitForTimeout(1200);
await note('reopen during trip 10:00');
await o.shot(page, 'c1-reopen-during', false);
await o.shot(page, 'c1-reopen-during-full');
const m = { today: await measure(page) };
// T7: 지금·다음 카드에서 방문 기록
const card = page.getByRole('region', { name: '지금·다음 일정' });
log.push(['card visible', String(await card.isVisible())]);
if (await card.isVisible()) {
  await card.getByRole('button', { name: '방문 기록' }).click();
  await page.waitForTimeout(700);
  await note('after card visit tap');
  await o.shot(page, 'c2-after-card-visit', false);
}
// T8: 예정 외 기록 + 사진
await page.getByRole('button', { name: '+ 기록', exact: true }).click();
await page.waitForTimeout(500);
await note('unplanned dialog');
await o.shot(page, 'c3-unplanned-dialog', false);
await o.shot(page, 'c3-unplanned-dialog-full');
m.unplanned = await measure(page);
const fields = await page
  .locator(
    '[role=dialog] input, [role=dialog] select, [role=dialog] textarea, dialog input, dialog select, dialog textarea',
  )
  .evaluateAll((els) =>
    els.map((e) => ({
      type: e.type,
      label: (e.labels?.[0]?.innerText ?? e.getAttribute('aria-label') ?? '').split('\n')[0],
      value: e.value,
    })),
  );
log.push(['unplanned fields', JSON.stringify(fields)]);
// 예정 외 기록 저장 후 사진 넣기 경로 찾기
await page.getByRole('dialog').getByLabel('활동 이름').fill('가상 골목 카페');
await page.getByRole('dialog').getByRole('button', { name: '저장', exact: true }).click();
await page.waitForTimeout(800);
await note('after unplanned save');
await o.shot(page, 'c4-after-unplanned-save-full');
const photoButtons = await page
  .getByRole('button', { name: /사진/ })
  .evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.innerText).trim()));
log.push(['photo buttons on today', JSON.stringify(photoButtons)]);
// 카페 기록의 메뉴 열기 시도
const cafeMenu = page.getByRole('button', { name: /가상 골목 카페.*메뉴/ });
log.push(['cafe menu count', String(await cafeMenu.count())]);
if (await cafeMenu.count()) {
  await cafeMenu.first().click();
  await page.waitForTimeout(300);
  await note('cafe menu');
  await o.shot(page, 'c5-cafe-menu', false);
  await page.keyboard.press('Escape');
}
// 기록 탭
await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
await page.waitForTimeout(600);
await note('records tab');
await o.shot(page, 'c6-records-tab', false);
log.push([
  'records buttons',
  JSON.stringify(
    await page
      .getByRole('button')
      .evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label'), e.innerText.trim()].join('|'))),
  ),
]);
const dots = page.locator('summary, button', { hasText: '⋯' });
log.push(['dots', String(await dots.count())]);
if ((await dots.count()) >= 2) {
  await dots.nth(1).click();
  await page.waitForTimeout(300);
  await note('cafe record menu (dots)');
  await o.shot(page, 'c7-record-menu', false);
}
const cafeRecMenu = page
  .getByRole('button', { name: /가상 골목 카페/ })
  .filter({ hasText: '⋯' })
  .or(page.getByRole('button', { name: /가상 골목 카페.*(메뉴|더보기)/ }));
if (await cafeRecMenu.count()) {
  await cafeRecMenu.first().click();
  await page.waitForTimeout(300);
  await note('cafe record menu');
  await o.shot(page, 'c7-record-menu', false);
}
m.records = await measure(page);
o.write('_c-measure.json', m);
o.write('_c-log.txt', log.map(([k, v]) => `===== ${k}\n${v}`).join('\n'));
await b.close();
