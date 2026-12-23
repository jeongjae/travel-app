import { test, expect, type Page } from '@playwright/test';
import { openMore, openTripMenu } from './helpers/nav';

/** Q4: 아직 가지 않은 여행만 목록에서 골라 지운다. 가상 여행만 쓴다. */
async function createTrip(page: Page, name: string, start: string, end: string) {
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
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill(start);
  await page.getByLabel('종료 날짜').fill(end);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

test('여행 삭제: 지난 여행은 고를 수 없고 아직 가지 않은 여행만 지운다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2032-06-15T03:00:00Z'));
  await page.goto(`/?workspace=content&review=q4-delete-${test.info().project.name}`);
  await createTrip(page, '가상 지난 여행', '2032-05-01', '2032-05-03');
  await createTrip(page, '가상 다가오는 여행', '2032-08-01', '2032-08-03');

  await openMore(page, '여행 삭제');
  await expect(page.getByRole('heading', { name: '여행 삭제', exact: true })).toBeVisible();
  const past = page.locator('.trip-delete-row').filter({ hasText: '가상 지난 여행' });
  const upcoming = page.locator('.trip-delete-row').filter({ hasText: '가상 다가오는 여행' });
  await expect(past.getByRole('checkbox')).toBeDisabled();
  await expect(past).toContainText('다녀온 여행');
  const remove = page.locator('section.trip-delete').getByRole('button', { name: /삭제$/ });
  await expect(remove).toBeDisabled();

  await upcoming.getByRole('checkbox').check();
  await expect(remove).toHaveText('여행 1개 삭제');
  await remove.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('되돌릴 수 없습니다');
  await expect(dialog).toContainText('가상 다가오는 여행');
  await dialog.getByRole('button', { name: '삭제', exact: true }).click();

  await expect(page.getByText('여행 1개를 삭제했습니다.')).toBeVisible();
  await expect(page.getByRole('heading', { name: '가상 지난 여행', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('.trip-delete-row').filter({ hasText: '가상 다가오는 여행' })).toHaveCount(0);
  await expect(page.locator('.trip-delete-row')).toHaveCount(1);
});
