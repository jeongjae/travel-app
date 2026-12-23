import { test, expect, type Page } from '@playwright/test';
import {
  menuAction,
  openMore,
  openTripMenu,
  planVersionSelect,
  selectDayByDate,
  dayMenu,
  openDayMenu,
} from './helpers/nav';
import { importTrip } from './helpers/trip';
import { pilotTrip } from '../fixtures/pilot';

/** T-D5-1: 여행 앞·끝에 날짜 하루 더하기. 가상 여행만 쓴다. */
const CAPTURE_DIR = process.env.D051_CAPTURE;

let browserErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on('pageerror', (e) => browserErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      browserErrors.push(m.text());
    }
  });
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(browserErrors).toEqual([]);
    expect(await page.locator('body').evaluate((e) => e.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function capture(page: Page, name: string, target = page.getByRole('dialog')) {
  if (!CAPTURE_DIR) {
    return;
  }
  const suffix = (page.viewportSize()?.width ?? 0) < 600 ? 'm' : 'pc';
  await target.screenshot({ path: `${CAPTURE_DIR}/${name}-${suffix}.png` });
}

async function newTrip(page: Page) {
  await page.goto('/?workspace=content');
  await openTripMenu(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .or(page.getByRole('dialog').getByLabel('여행 이름'))
      .first(),
  ).toBeVisible();
  if (
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .count()
  ) {
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^직접 만들기/ })
      .click();
  }
  await page.getByLabel('여행 이름').fill('날짜 더하기 가상 여행');
  await page.getByLabel('시작 날짜').fill('2032-05-01');
  await page.getByLabel('종료 날짜').fill('2032-05-02');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '날짜 더하기 가상 여행', exact: true, level: 1 })).toBeVisible();
}

async function expectPeriod(page: Page, period: string) {
  await openTripMenu(page);
  await expect(page.locator('.journey-library').getByText(period, { exact: false }).first()).toBeVisible();
  await page.locator('.trip-switch').click();
}

const strip = (page: Page) => page.getByRole('navigation', { name: '날짜별 일정' });

test('뒤에 하루 더하면 새 날짜로 옮겨 가고, 새 날짜에 넣은 활동은 다시 열어도 그대로다', async ({ page }) => {
  await newTrip(page);
  await dayMenu(page, '날짜 더하기');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('뒤에 하루 더하기 (새 종료일 5월 3일 (월))')).toBeChecked();
  await expect(dialog.getByLabel('앞에 하루 더하기 (새 시작일 4월 30일 (금))')).toBeEnabled();
  await capture(page, 'dialog');
  await dialog.getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectPeriod(page, '5월 1일 ~ 5월 3일');
  await expect(strip(page).locator('button')).toHaveCount(3);
  await expect(strip(page).locator('button[data-date="2032-05-03"]')).toHaveAttribute('aria-current', 'date');
  await expect(page.getByText('· 3일차', { exact: false })).toBeVisible();
  await capture(page, 'strip-after', strip(page));

  await dayMenu(page, '활동 추가');
  await dialog.getByLabel('활동 제목').fill('가상 새날 산책');
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 새날 산책', exact: true })).toBeVisible();

  await page.reload();
  await selectDayByDate(page, '2032-05-03');
  await expect(page.getByRole('heading', { name: '가상 새날 산책', exact: true })).toBeVisible();
  await selectDayByDate(page, '2032-05-01');
  await expect(page.getByRole('heading', { name: '가상 새날 산책', exact: true })).toBeHidden();
});

test('앞에 하루 더하면 기존 날짜가 2일차부터 보인다', async ({ page }) => {
  await newTrip(page);
  await dayMenu(page, '날짜 더하기');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('앞에 하루 더하기 (새 시작일 4월 30일 (금))').check();
  await dialog.getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectPeriod(page, '4월 30일 ~ 5월 2일');
  await expect(strip(page).locator('button')).toHaveCount(3);
  await expect(strip(page).locator('button').first()).toHaveAttribute('data-date', '2032-04-30');
  await expect(page.getByText('· 1일차', { exact: false })).toBeVisible();
  await selectDayByDate(page, '2032-05-01');
  await expect(page.getByText('· 2일차', { exact: false })).toBeVisible();
});

test('방문 기록을 남긴 여행은 앞에 더하기가 꺼져 있고 이유가 보인다', async ({ page }) => {
  await newTrip(page);
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill('가상 기록 활동');
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  const card = page.locator('article.timeline-stop').filter({ hasText: '가상 기록 활동' });
  await card.getByRole('button', { name: '방문 기록', exact: true }).click();
  // 시간대를 정하지 않은 여행도 기기 시각으로 바로 저장한다(U19).
  await expect(page.getByRole('status').filter({ hasText: '가상 기록 활동 방문을 기기 시각' })).toBeVisible();
  await expect(dialog).toBeHidden();

  await dayMenu(page, '날짜 더하기');
  await expect(dialog.getByLabel('앞에 하루 더하기 (새 시작일 4월 30일 (금))')).toBeDisabled();
  await expect(dialog.getByText('방문 기록이나 메모가 있는 여행은 앞에 날짜를 더할 수 없습니다.')).toBeVisible();
  await capture(page, 'start-disabled');
  await dialog.getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectPeriod(page, '5월 1일 ~ 5월 3일');
});

test('준비물만 체크한 여행은 앞에 하루 더할 수 있다', async ({ page }) => {
  const dataset = await pilotTrip();
  dataset.records = [];
  await importTrip(page, { dataset });
  await openMore(page, '준비');
  await page.locator('.task-check-btn').first().click();
  await expect(page.locator('.task-check-btn[aria-checked="true"]')).toHaveCount(1);
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.locator('.schedule-overview .journey-card').first().getByRole('button').click();

  await dayMenu(page, '날짜 더하기');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('앞에 하루 더하기 (새 시작일 10월 30일 (금))')).toBeEnabled();
  await capture(page, 'task-only');
  await dialog.getByLabel('앞에 하루 더하기 (새 시작일 10월 30일 (금))').check();
  await dialog.getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(strip(page).locator('button')).toHaveCount(4);
});

test('둘째 날을 보며 연 활동 추가는 둘째 날이 기본값이고, 기존 활동 수정은 그 활동의 날짜다', async ({ page }) => {
  await newTrip(page);
  await selectDayByDate(page, '2032-05-02');
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  const dayField = dialog.getByLabel('계획 날짜');
  await expect(dayField.locator('option:checked')).toHaveText('2032-05-02');
  await dialog.getByLabel('활동 제목').fill('가상 둘째 날 활동');
  await capture(page, 'activity-default-day');
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: '가상 둘째 날 활동', exact: true })).toBeVisible();

  await menuAction(page.locator('article.timeline-stop').filter({ hasText: '가상 둘째 날 활동' }), '일정 수정');
  await expect(dayField.locator('option:checked')).toHaveText('2032-05-02');
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();

  await selectDayByDate(page, '2032-05-01');
  await expect(page.getByRole('heading', { name: '가상 둘째 날 활동', exact: true })).toBeHidden();
});

test('지난 계획 버전을 보는 동안에는 날짜 더하기가 꺼져 있다', async ({ page }) => {
  await newTrip(page);
  await dayMenu(page, '날짜 더하기');
  await page.getByRole('dialog').getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  // 선택지: 현재 계획 · 계획 2 · 계획 1. 계획 1(더하기 전)을 고른다.
  await (await planVersionSelect(page)).selectOption({ index: 2 });
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.getByRole('button', { name: '2032-05-01', exact: true }).click();
  await expect(strip(page).locator('button')).toHaveCount(2);
  await expect(await openDayMenu(page, '날짜 더하기')).toBeDisabled();
});
