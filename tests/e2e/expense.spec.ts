import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { openTripMenu, openUnplannedRecord } from './helpers/nav';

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

async function createTwoDayTrip(page: Page) {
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
  await page.getByLabel('여행 이름').fill('가상 경비 메모 여행');
  await page.getByLabel('시작 날짜').fill('2033-06-01');
  await page.getByLabel('종료 날짜').fill('2033-06-02');
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 경비 메모 여행', exact: true, level: 1 })).toBeVisible();
}

async function addUnplannedWithCost(
  page: Page,
  title: string,
  date: string,
  amount: string,
  currency: string,
  capture = false,
) {
  await openUnplannedRecord(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 이름').fill(title);
  await dialog.getByLabel('날짜', { exact: true }).fill(date);
  await dialog.getByLabel('금액 (선택)').fill(amount);
  await dialog.getByRole('combobox', { name: /통화/ }).selectOption(currency);
  if (capture && process.env.EXPENSE_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    mkdirSync('docs/design/next3-expense', { recursive: true });
    await dialog.screenshot({ path: 'docs/design/next3-expense/expense-editor-m.png' });
  }
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('경비 메모: 입력·혼합 통화 회고 합계·정정(최신만 반영)·삭제', async ({ page }) => {
  await createTwoDayTrip(page);
  await page.getByRole('button', { name: '기록', exact: true }).click();

  await addUnplannedWithCost(page, '점심 라멘', '2033-06-01', '1500', 'JPY', true);
  await addUnplannedWithCost(page, '공항 버스', '2033-06-01', '12000', 'KRW');
  await addUnplannedWithCost(page, '둘째 날 커피', '2033-06-02', '1000', 'JPY');

  await expect(page.getByText('경비: 1,500 JPY')).toBeVisible();
  await expect(page.getByText('경비: 12,000 KRW')).toBeVisible();

  // 회고에서 날짜별·통화별 합계와 전체 합계 확인
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  const expenseBox = page.getByRole('region', { name: '경비 합계' });
  await expect(expenseBox).toContainText('이 날 경비 합계: 12,000 KRW · 1,500 JPY');
  await expect(expenseBox).toContainText('여행 전체 경비 합계: 12,000 KRW · 2,500 JPY');
  if (process.env.EXPENSE_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    await page.screenshot({ path: 'docs/design/next3-expense/expense-retro-m.png', fullPage: false });
  }

  await page.getByLabel('회고 날짜').selectOption('2033-06-02');
  await expect(expenseBox).toContainText('이 날 경비 합계: 1,000 JPY');
  await expect(expenseBox).toContainText('여행 전체 경비 합계: 12,000 KRW · 2,500 JPY');

  // 기록 탭으로 돌아가 점심 라멘 금액 1500 → 2000 정정 (최신만 반영 확인)
  await page.getByRole('tab', { name: '기록', exact: true }).click();
  const ramenRow = page.locator('article.record-row', { hasText: '점심 라멘' });
  await ramenRow.getByRole('button', { name: '고치기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('금액 (선택)').fill('2000');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await page.getByLabel('회고 날짜').selectOption('2033-06-01');
  await expect(expenseBox).toContainText('이 날 경비 합계: 12,000 KRW · 2,000 JPY');
  await expect(expenseBox).toContainText('여행 전체 경비 합계: 12,000 KRW · 3,000 JPY');

  // 금액 비우고 저장해 경비 삭제 확인
  await page.getByRole('tab', { name: '기록', exact: true }).click();
  await ramenRow.getByRole('button', { name: '고치기', exact: true }).click();
  await dialog.getByLabel('금액 (선택)').fill('');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await page.getByLabel('회고 날짜').selectOption('2033-06-01');
  await expect(expenseBox).toContainText('이 날 경비 합계: 12,000 KRW');
  await expect(expenseBox).toContainText('여행 전체 경비 합계: 12,000 KRW · 1,000 JPY');
});
