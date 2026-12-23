import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import {
  expectRestoreBlocked,
  importPackageInput,
  leaveStorage,
  openStorage,
  openTripMenu,
  openTroubleshooting,
  pickSampleTrip,
  restoreBackupFile,
  saveBackupFile,
} from './helpers/nav';
import { removeOneStoredPhoto } from './helpers/space-dump';

/**
 * C-11〔REG-03〕 복원 경로 안내. 가상 여행·가상 백업만 쓴다(사용자 백업 파일은 쓰지 않는다).
 * 복원 로직(빈 공간 조건)은 바뀌지 않았고, 조건·입력 종류를 화면이 설명하는지만 확인한다.
 */
const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;

async function createTrip(page: Page, name: string, year = '2032') {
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
  await page.getByLabel('시작 날짜').fill(`${year}-06-01`);
  await page.getByLabel('종료 날짜').fill(`${year}-06-03`);
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

async function saveBackup(page: Page) {
  const path = test.info().outputPath('c11-virtual-backup.zip');
  await saveBackupFile(page, path, 1);
  return path;
}

test('여행이 있는 공간은 복원 파일을 고를 수 없고 이유와 새 빈 공간 단추가 보이며, 새 탭의 빈 공간에서 복원된다', async ({
  page,
  context,
}) => {
  await page.goto(space('c11-a'));
  await createTrip(page, '가상 복원 안내 여행');
  await openStorage(page);
  const backupPath = await saveBackup(page);

  await expectRestoreBlocked(page);
  await page.screenshot({ path: test.info().outputPath('c11-disabled-reason.png') });

  const popupPromise = context.waitForEvent('page');
  await page.getByRole('button', { name: '새 빈 공간에서 복원하기', exact: true }).click();
  const restored = await popupPromise;
  await restored.waitForLoadState();
  expect(new URL(restored.url()).searchParams.get('review')).toMatch(/^restore-\d{8}-\d+$/);
  // 현재 공간은 그대로다.
  await expectRestoreBlocked(page);

  await openStorage(restored);
  await expect(restored.getByText('이미 여행이 있어', { exact: false })).toHaveCount(0);
  await restored.screenshot({ path: test.info().outputPath('c11-new-empty-space.png') });
  await restoreBackupFile(restored, backupPath, 1);
  await expect(restored.getByText('복원된 여행이 열렸습니다.', { exact: false })).toBeVisible();
  await restored.getByText('자세히', { exact: true }).click();
  await expect(restored.getByText('복원한 공간: restore-', { exact: false })).toBeVisible();
  await restored.reload();
  await expect(restored.getByRole('heading', { level: 1, name: '가상 복원 안내 여행', exact: true })).toBeVisible();
});

test('백업 ZIP을 원천 패키지 입력에, 원천 패키지를 백업 복원 입력에 넣으면 안내 문구가 입력 아래에 보인다', async ({
  page,
}) => {
  await page.goto(space('c11-b'));
  await createTrip(page, '가상 입력 구분 여행');
  await openStorage(page);
  const backupPath = await saveBackup(page);
  await leaveStorage(page);

  await (await importPackageInput(page)).setInputFiles(backupPath);
  const wrongInput = page.getByRole('alert');
  await expect(wrongInput).toContainText('전체 백업 파일입니다.');
  await expect(wrongInput).toContainText('백업·복원 → 복원하기');
  await expect(wrongInput).not.toContainText('이행 패키지 v2');
  await page.screenshot({ path: test.info().outputPath('c11-wrong-file-package-input.png') });

  // 반대 방향은 여행이 없는 공간에서만 복원할 파일을 고를 수 있다.
  await page.goto(space('c11-c'));
  await openStorage(page);
  await page.getByLabel('백업 파일 고르기').setInputFiles(resolve('public/pilot/fixture-a.zip'));
  await expect(page.getByRole('alert')).toContainText('여행 파일은');
  await expect(page.getByRole('alert')).toContainText('여행 파일 가져오기');
  await page.screenshot({ path: test.info().outputPath('c11-wrong-file-restore-input.png') });
});

test('사진 복구는 여행 수를 바꾸지 않는다', async ({ page }) => {
  // 사진이 없는 다른 여행의 백업. 복구에 넣어도 그 여행이 들어오지 않아야 한다.
  await page.goto(space('c11-d'));
  await createTrip(page, '가상 첨부 복구 여행');
  await openStorage(page);
  const backupPath = await saveBackup(page);

  await page.goto(space('c11-d-photos'));
  await pickSampleTrip(page);
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();
  await removeOneStoredPhoto(page, `c11-d-photos-${test.info().project.name}`);
  await page.reload();
  await openStorage(page);
  await openTroubleshooting(page);
  await page.getByLabel('사진만 복구').setInputFiles(backupPath);
  await expect(page.getByRole('alert')).toContainText('일치하는 파일이 없습니다');
  await page.getByLabel('사진만 복구').setInputFiles(resolve('public/pilot/fixture-a.zip'));
  await expect(page.getByText('사진 2개 중 2개 준비됨', { exact: false })).toBeVisible();
  await leaveStorage(page);
  await openTripMenu(page);
  await expect(page.getByRole('navigation', { name: '여행 선택' }).locator('button.trip-item')).toHaveCount(1);
});

test('종료된 여행의 오늘 화면에서 회고 보기로 들어가고 기록 탭에서도 회고 탭이 열린다', async ({ page }) => {
  await page.goto(space('c11-e'));
  await createTrip(page, '가상 종료 여행', '2020');
  // 종료일(2020-06-03)이 지난 여행이다.
  await page.getByRole('button', { name: '회고', exact: true }).click();
  await expect(page.getByRole('heading', { name: '날짜별 회고', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: '주요 메뉴' });
  await nav.getByRole('button', { name: '오늘', exact: true }).click();
  await nav.getByRole('button', { name: '기록', exact: true }).click();
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await expect(page.getByRole('tab', { name: '회고', exact: true })).toHaveAttribute('aria-selected', 'true');
});
