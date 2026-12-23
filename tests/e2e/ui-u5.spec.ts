import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { expectRestoreBlocked, openStorage, openTripMenu, openTroubleshooting, saveBackupFile } from './helpers/nav';

/** U5: 백업·복원 페이지와 더보기 묶음. 가상 여행만 쓴다. `UI_U5_SHOTS=1`이면 docs/design/u5에 화면을 남긴다. */
const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;
const NEVER = '아직 이 기기에서 백업한 적이 없습니다';

async function shot(page: Page, name: string) {
  if (process.env.UI_U5_SHOTS !== '1') {
    return;
  }
  const directory = resolve('docs/design/u5');
  await mkdir(directory, { recursive: true });
  const suffix = test.info().project.name === 'mobile' ? 'm' : 'pc';
  // 고정된 머리·하단 탭이 내용을 가리지 않도록 화면 높이를 내용에 맞춰 찍고 되돌린다.
  const original = page.viewportSize()!;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: original.width, height: Math.max(original.height, height) });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: resolve(directory, `${name}-${suffix}.png`) });
  await page.setViewportSize(original);
}

async function createTrip(page: Page, name: string) {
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
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

const todayText = (page: Page) =>
  page.evaluate(() => {
    const now = new Date();
    return `마지막 백업: ${now.getMonth() + 1}월 ${now.getDate()}일 (오늘)`;
  });

async function openMorePage(page: Page) {
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  return page.getByRole('navigation', { name: '더보기 메뉴' });
}

test('백업하면 더보기와 백업·복원에 오늘 날짜가 보이고 다른 검토 공간에는 보이지 않는다', async ({ page }) => {
  await page.goto(space('u5-a'));
  await createTrip(page, '가상 백업 여행');
  let more = await openMorePage(page);
  await expect(more.getByRole('heading', { level: 3 })).toHaveText(['여행 준비', '계획', '데이터', '앱 의견']);
  await expect(more.getByText(NEVER)).toBeVisible();

  await openStorage(page);
  await expect(page.locator('p.notice', { hasText: NEVER })).toBeVisible();
  const backupPath = test.info().outputPath('u5-backup.zip');
  await saveBackupFile(page, backupPath, 1);
  // 자동 저장이 막힌 기기를 위한 같은 파일의 링크.
  const again = page.waitForEvent('download');
  await page.getByRole('link', { name: '파일이 저장되지 않았으면 여기를 누르세요' }).click();
  expect((await again).suggestedFilename()).toMatch(/^travel-app-backup-.+\.zip$/);
  const today = await todayText(page);
  await expect(page.getByText(today, { exact: true })).toBeVisible();
  await expectRestoreBlocked(page);
  await shot(page, 'after-backup');

  await openTroubleshooting(page);
  await page.getByText('기기 상태', { exact: true }).click();
  await shot(page, 'troubleshooting');

  await page.getByRole('button', { name: '‹ 더보기', exact: true }).click();
  await expect(more.getByText(today, { exact: true })).toBeVisible();
  await shot(page, 'more-groups');
  await page.reload();
  more = await openMorePage(page);
  await expect(more.getByText(today, { exact: true })).toBeVisible();

  // 다른 공간은 기록이 없고, 시작 화면에서 열어 파일을 고르면 미리보기만 보인다.
  await page.goto(space('u5-b'));
  await openStorage(page);
  await expect(page.getByText(NEVER)).toBeVisible();
  await page.getByLabel('백업 파일 고르기').setInputFiles(backupPath);
  await expect(page.getByText(/^여행 1개 · 만든 날 \d+월 \d+일 \d{2}:\d{2}$/)).toBeVisible();
  await shot(page, 'restore-preview');
  await page.getByRole('button', { name: '취소', exact: true }).click();
  await expect(page.getByLabel('백업 파일 고르기')).toBeVisible();
  await page.getByRole('button', { name: '‹ 돌아가기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '첫 여행을 만들어 보세요' })).toBeVisible();
});
