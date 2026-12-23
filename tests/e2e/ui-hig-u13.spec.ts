import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openTripMenu, openAddMenu } from './helpers/nav';

const capture = process.env.HIG_CAPTURE;

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
});

test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function shot(page: Page, name: string) {
  if (!capture) {
    return;
  }
  const dir = resolve('docs/design/u-hig');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${capture}-${name}-${test.info().project.name}.png`) });
}

test('U13 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.clock.setFixedTime(new Date('2026-11-01T02:00:00Z'));
  await page.goto(`/?workspace=content&review=u13-cap-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();
  await shot(page, 'day');

  await openTripMenu(page);
  await shot(page, 'trip-menu');
  await page.locator('.trip-switch').click();

  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  await mainNav.getByRole('button', { name: '일정', exact: true }).click();
  await shot(page, 'schedule');

  await mainNav.getByRole('button', { name: '기록', exact: true }).click();
  await shot(page, 'records');
});

test('U13 ② 일정 탭에서 날짜→하루 화면이 일정 탭 안에서 열리고 ‹ 일정으로 돌아온다', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await page.clock.setFixedTime(new Date('2026-11-01T02:00:00Z'));
  await page.goto(`/?workspace=content&review=u13-sched-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  await mainNav.getByRole('button', { name: '일정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '전체 일정', exact: true })).toBeVisible();

  // 날짜 카드 전체를 누르면 일정 탭 안에서 하루 화면이 열리고 오늘 탭으로 넘어가지 않는다.
  await page.locator('article.journey-card').nth(1).click();
  await expect(page.getByRole('button', { name: '‹ 일정', exact: true })).toBeVisible();
  await expect(mainNav.getByRole('button', { name: '일정', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(mainNav.getByRole('button', { name: '오늘', exact: true })).not.toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.day-page')).toBeVisible();

  await page.getByRole('button', { name: '‹ 일정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '전체 일정', exact: true })).toBeVisible();
});

test('U13 ③ 여행 전·중·뒤 오늘 탭 내용이 상태에 맞게 바뀐다', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  const review = `u13-phase-${test.info().project.name}`;

  // 여행 전 (2026-10-20, 시작일 2026-10-31 -> D-11)
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=${review}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByText('D-11', { exact: false })).toBeVisible();
  await expect(page.getByRole('region', { name: '첫째 날 일정 미리보기' })).toBeVisible();
  await expect(page.getByRole('button', { name: '전체 일정 보기', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '할 일', exact: false })).toBeVisible();

  // 여행 중 (2026-11-01) -> 오늘 하루 화면 + '예정 외 기록' 노출
  await page.clock.setFixedTime(new Date('2026-11-01T03:00:00Z'));
  await page.reload();
  await expect(page.locator('.day-page')).toBeVisible();
  await expect(await openAddMenu(page, '예정 외 기록')).toBeVisible();
  await page.keyboard.press('Escape');

  // 여행 뒤 (2026-11-10) -> 회고 요약 + 회고 단추
  await page.clock.setFixedTime(new Date('2026-11-10T03:00:00Z'));
  await page.reload();
  await expect(page.locator('.today-after-summary')).toContainText('방문');
  await expect(page.getByRole('button', { name: '회고', exact: true })).toBeVisible();
});
