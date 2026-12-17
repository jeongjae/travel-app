// G6 단계 A: 첫 화면(빈 저장소), T1 첫 여행 만들기 + 검증, 여행 전 오늘 화면, T12 여행 전환(▾) 및 되돌아오기, 다크·PC.
import { launch, measure, openSample, out, MOBILE, DESKTOP, BASE } from './lib.mjs';

const o = out('docs/design/diag-2026-12/g6');
const browser = await launch('chromium');
const log = [];

try {
  // 1. 모바일 라이트: 빈 저장소 -> T1 -> 여행 전 오늘 -> 2번째 여행 -> T12 전환
  const context = await browser.newContext({ ...MOBILE, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await page.goto(`${BASE}&review=g6-a`);
  await page.locator('section.empty-start').waitFor();
  await page.waitForTimeout(300);
  await o.shot(page, 'a1-empty-start-m', false);
  await o.shot(page, 'a1-empty-start-full-m');
  const m = { empty_start_m: await measure(page) };
  log.push(`===== empty start text\n${await page.locator('main').innerText()}`);

  // 새 여행 -> 선택 창 -> 직접 만들기
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a2-new-trip-choice-m', false);
  m.new_trip_choice_m = await measure(page);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a3-trip-creator-m', false);
  m.trip_creator_m = await measure(page);

  // 날짜 역전 오류 확인
  await page.getByLabel('여행 이름').fill('도쿄 첫 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-05');
  await page.getByLabel('종료 날짜').fill('2032-06-01');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a3b-trip-creator-error-m', false);
  log.push(`===== creator date error\n${await page.getByRole('dialog').innerText()}`);

  // T1: 올바른 날짜 + 시간대
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name: '도쿄 첫 여행', level: 1 }).waitFor();
  await page.waitForTimeout(600);
  await o.shot(page, 'a4-pretrip-today-m', false);
  m.pretrip_today_m = await measure(page);
  log.push(`===== pretrip today\n${await page.locator('main').innerText()}`);

  // 두 번째 여행 추가(지난 여행 그룹도 함께 보이도록 2026-03-01~02)
  await page.getByRole('button', { name: /도쿄 첫 여행/ }).click();
  await page.waitForTimeout(200);
  await page.locator('#trip-library').getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('봄 산책 기록');
  await page.getByLabel('시작 날짜').fill('2026-03-01');
  await page.getByLabel('종료 날짜').fill('2026-03-02');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await page.getByRole('heading', { name: '봄 산책 기록', level: 1 }).waitFor();
  await page.waitForTimeout(600);

  // T12: ▾ 여행 목록 열기 -> 도쿄 첫 여행 전환 -> 다시 봄 산책 기록으로 복귀
  await page.getByRole('button', { name: /봄 산책 기록/ }).click();
  await page.waitForTimeout(300);
  await o.shot(page, 'a5-trip-switcher-m', false);
  m.trip_switcher_m = await measure(page);
  log.push(`===== trip switcher\n${await page.locator('#trip-library').innerText()}`);

  await page.locator('#trip-library button.trip-item').filter({ hasText: '도쿄 첫 여행' }).click();
  await page.getByRole('heading', { name: '도쿄 첫 여행', level: 1 }).waitFor();
  await page.waitForTimeout(400);
  await o.shot(page, 'a6-switched-trip-m', false);

  await page.getByRole('button', { name: /도쿄 첫 여행/ }).click();
  await page.waitForTimeout(200);
  await page.locator('#trip-library button.trip-item').filter({ hasText: '봄 산책 기록' }).click();
  await page.getByRole('heading', { name: '봄 산책 기록', level: 1 }).waitFor();
  await page.waitForTimeout(400);
  await o.shot(page, 'a7-switched-back-m', false);
  await context.close();

  // 2. 다크 모드(390×844): 빈 첫 화면 & 여행 전환 목록
  const darkEmpty = await browser.newContext({
    ...MOBILE,
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
    colorScheme: 'dark',
  });
  const dPage = await darkEmpty.newPage();
  await dPage.goto(`${BASE}&review=g6-dark-empty`);
  await dPage.locator('section.empty-start').waitFor();
  await o.shot(dPage, 'a8-empty-dark-m', false);
  m.empty_dark_m = await measure(dPage);
  await darkEmpty.close();

  const darkSample = await openSample(browser, { which: 'A', at: '2026-10-19T03:00:00Z', device: MOBILE, dark: true });
  await darkSample.page.getByRole('button', { name: /가상 산책 여행 A/ }).click();
  await darkSample.page.waitForTimeout(300);
  await o.shot(darkSample.page, 'a9-switcher-dark-m', false);
  m.switcher_dark_m = await measure(darkSample.page);
  await darkSample.context.close();

  // 3. PC 1440×900: 빈 첫 화면 & 여행 전환 목록
  const pcEmpty = await browser.newContext({ ...DESKTOP, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  const pPage = await pcEmpty.newPage();
  await pPage.goto(`${BASE}&review=g6-pc-empty`);
  await pPage.locator('section.empty-start').waitFor();
  await o.shot(pPage, 'a10-empty-pc', false);
  m.empty_pc = await measure(pPage);
  await pcEmpty.close();

  const pcSample = await openSample(browser, { which: 'A', at: '2026-10-19T03:00:00Z', device: DESKTOP });
  await pcSample.page.getByRole('button', { name: /가상 산책 여행 A/ }).click();
  await pcSample.page.waitForTimeout(300);
  await o.shot(pcSample.page, 'a11-switcher-pc', false);
  m.switcher_pc = await measure(pcSample.page);
  await pcSample.context.close();

  o.write('_a-measure.json', m);
  o.write('_a-log.txt', log.join('\n\n'));
} finally {
  await browser.close();
}
