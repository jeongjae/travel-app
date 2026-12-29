import { test, expect, type Page } from '@playwright/test';
import { importTrip } from './helpers/trip';
import { pilotTrip } from '../fixtures/pilot';

/** 오늘 화면: 지금·다음 구분, 지난 일정 접기, 확인번호, `오늘` 탭은 항상 오늘. 가상 여행만 쓴다. */
test.use({ timezoneId: 'Asia/Tokyo' });

const DATE = '2026-10-31';

async function todayTrip() {
  const dataset = await pilotTrip();
  const plan = dataset.plans[0];
  const base = plan.items[0];
  const at = (localTime: string) => ({
    precision: 'local' as const,
    date: DATE,
    localTime,
    timeZoneStatus: 'unknown' as const,
  });
  const activity = (order: number, title: string, start: string, end: string) => ({
    ...base,
    activityId: `activity-${order}`,
    order,
    title,
    time: { start: at(start), end: at(end) },
    placeLinks: [],
    bookingIds: [],
    taskRefs: [],
  });
  plan.items = [
    activity(1, '가상 아침 산책', '09:00', '10:30'),
    activity(2, '가상 미술관', '10:45', '11:45'),
    activity(3, '가상 점심', '12:00', '13:00'),
  ];
  plan.legs = [{ ...plan.legs[0], fromActivityId: 'activity-2', toActivityId: 'activity-3' }];
  for (const content of dataset.contents) {
    if (content.kind === 'booking') {
      content.payload.activityIds = ['activity-2'];
      content.payload.privateDetails = { confirmationCode: 'FAKE-1234' };
    }
  }
  return dataset;
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name, exact: true }).click();

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${DATE}T11:10:00+09:00`));
  await importTrip(page, { dataset: await todayTrip() });
  await tab(page, '오늘');
});

test('지금 카드는 진행 상태·확인번호·그다음 일정을 보이고, 지난 일정은 접는다', async ({ page }) => {
  const card = page.getByRole('region', { name: '지금·다음 일정' });
  await expect(card.locator('.journey-label')).toHaveText('지금 · 11:45까지');
  await expect(card.locator('.action-then')).toContainText('12:00 가상 점심');
  await expect(card.getByRole('button', { name: /확인번호 복사$/ })).toContainText('FAKE-1234');

  const past = page.getByRole('button', { name: /^지난 일정 1개 · 기록 안 함 1개/ });
  await expect(past).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.timeline-stop h3', { hasText: '가상 아침 산책' })).toHaveCount(0);
  await past.click();
  await expect(page.locator('.timeline-stop h3', { hasText: '가상 아침 산책' })).toBeVisible();
});

test('일정에서 다른 날을 본 뒤에도 `오늘`은 오늘 날짜로 연다', async ({ page }) => {
  await tab(page, '일정');
  await page.locator('article.journey-card').nth(2).click();
  await expect(page.locator('.day-intro h2')).toContainText('3일차');
  await tab(page, '오늘');
  await expect(page.locator('.day-intro h2')).toContainText('1일차');
});

test('일정 탭은 오늘을 표시하고, 하루 화면에는 지금·다음 카드가 없다', async ({ page }) => {
  await tab(page, '일정');
  const todayCard = page.locator('article.journey-card').first();
  await expect(todayCard.locator('.today-badge')).toHaveText('오늘');
  await expect(todayCard.locator('.day-summary')).toContainText('일정 3개');
  await expect(page.locator('article.journey-card').nth(2).locator('.day-summary')).toContainText('일정 없음');
  await todayCard.click();
  await expect(page.getByRole('region', { name: '지금·다음 일정' })).toHaveCount(0);
});

test('다른 날을 보면 `오늘로`가 나오고 누르면 오늘로 돌아온다', async ({ page }) => {
  const strip = page.getByRole('navigation', { name: '날짜별 일정' });
  await expect(strip.locator('button[data-today]')).toHaveAttribute('data-date', DATE);
  await strip.locator('button').nth(1).click();
  await page.getByRole('button', { name: '오늘로 ›' }).click();
  await expect(page.locator('.day-intro h2')).toContainText('1일차');
});
