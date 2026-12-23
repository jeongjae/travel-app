import { expect, test, type Page } from '@playwright/test';
import { dayMenu, openTripMenu } from './helpers/nav';

/** 순서·길이를 바꾸면 다른 일정의 새 시각을 미리 보여 주고 적용한다. 가상 여행만 쓴다. */
const space = () => `/?workspace=content&review=retime-${test.info().project.name}`;
const DATE = '2032-06-01';
const stop = (page: Page, title: string) => page.locator('.timeline-stop', { hasText: title });

async function createTrip(page: Page) {
  await page.goto(space());
  await openTripMenu(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const direct = dialog.getByRole('button', { name: /^직접 만들기/ });
  await expect(direct.or(dialog.getByLabel('여행 이름')).first()).toBeVisible();
  if (await direct.count()) {
    await direct.click();
  }
  await page.getByLabel('여행 이름').fill('시간 조정 여행');
  await page.getByLabel('시작 날짜').fill(DATE);
  await page.getByLabel('종료 날짜').fill(DATE);
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '시간 조정 여행', exact: true, level: 1 })).toBeVisible();
}

async function addActivity(page: Page, title: string, start: string, end: string, reservation = '') {
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill(title);
  await dialog.getByLabel('시각 (선택)', { exact: true }).fill(start);
  await dialog.getByLabel('종료 시각 (선택)').fill(end);
  await dialog.getByLabel('예약 안내 (선택)').fill(reservation);
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(stop(page, title)).toBeVisible();
}

const times = (page: Page) => page.locator('.timeline-stop .timeline-time');

test('순서 변경과 길이 변경은 새 시각을 확인받고 적용한다', async ({ page }) => {
  await createTrip(page);
  await addActivity(page, '가상 산책', '10:00', '10:30');
  await addActivity(page, '가상 카페', '10:30', '10:45');
  await addActivity(page, '가상 저녁', '18:00', '19:00', '18시 예약');

  await page.getByRole('button', { name: '편집', exact: true }).click();
  await page.getByRole('button', { name: '가상 카페 위로' }).click();
  await page.getByRole('button', { name: '완료', exact: true }).click();
  const dialog = page.getByRole('dialog').filter({ hasText: '시간 조정 확인' });
  await expect(dialog).toContainText('10:00 ~ 10:15');
  await expect(dialog).toContainText('10:15 ~ 10:45');
  if (process.env.RETIME_SHOTS) {
    await page.screenshot({ path: `${process.env.RETIME_SHOTS}/order-${test.info().project.name}.png` });
  }
  await dialog.getByRole('button', { name: '적용', exact: true }).click();
  await expect(times(page)).toHaveText(['10:00 ~ 10:15', '10:15 ~ 10:45', '18:00 ~ 19:00']);

  await stop(page, '가상 카페').getByRole('button', { name: '가상 카페 더보기 메뉴' }).click();
  await page.getByRole('button', { name: '일정 수정' }).click();
  const editor = page.getByRole('dialog').filter({ hasText: '종류' });
  await editor.getByLabel('종료 시각 (선택)').fill('10:30');
  await editor.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).toContainText('10:30 ~ 11:00');
  await expect(dialog).toContainText('고정이라 그대로 둠: 가상 저녁');
  if (process.env.RETIME_SHOTS) {
    await page.screenshot({ path: `${process.env.RETIME_SHOTS}/edit-${test.info().project.name}.png` });
  }
  await dialog.getByRole('button', { name: '적용', exact: true }).click();
  await expect(times(page)).toHaveText(['10:00 ~ 10:30', '10:30 ~ 11:00', '18:00 ~ 19:00']);
});
