import { test, expect, type Page } from '@playwright/test';
import { openScheduleDay } from './helpers/nav';

const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;

async function createTrip(page: Page, name: string) {
  await page.goto(space('u27'));
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const direct = dialog.getByRole('button', { name: /^직접 만들기/ });
  await expect(direct.or(dialog.getByLabel('여행 이름')).first()).toBeVisible();
  if (await direct.count()) {
    await direct.click();
  }
  await dialog.getByLabel('여행 이름').fill(name);
  await dialog.getByLabel('시작 날짜').fill('2032-06-01');
  await dialog.getByLabel('종료 날짜').fill('2032-06-02');
  await dialog.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await dialog.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

async function addActivity(page: Page, title: string, clock?: string, url?: string) {
  await page.getByRole('button', { name: '+ 활동', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill(title);
  if (clock) {
    await dialog.getByLabel('시각 (선택)', { exact: true }).fill(clock);
  }
  if (url) {
    await dialog.getByLabel('공식 사이트 주소(선택)').fill(url);
  }
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

test('U27: 시간순 자리 옮김(G4-02), 전체 일정 제목 중복 제거(G4-05), 44px 터치(G4-07), 이동 자세히(G4-08), 연속 저장(G1-14)', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await createTrip(page, '가상 U27 여행');

  // G4-05: 전체 일정 카드에서 도시 텍스트 없을 때 제목(2032-06-01)이 두 번 나오지 않는다.
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  const firstCard = page.locator('.schedule-overview .journey-card').first();
  await expect(firstCard.locator('button.journey-card-trigger')).toHaveText('2032-06-01');
  await expect(firstCard.getByText('2032-06-01', { exact: true })).toHaveCount(1);

  await firstCard.locator('button.journey-card-trigger').click();

  // G4-07: 숙박 추가 (2일 걸쳐 1일차에 표시되게 함)
  await page.getByRole('button', { name: '+ 숙박', exact: true }).click();
  await page.getByRole('dialog').getByLabel('숙박 이름·거점').fill('가상 거점 호텔');
  await page.getByRole('dialog').getByLabel('퇴실 날짜').fill('2032-06-02');
  await page.getByRole('dialog').getByRole('button', { name: '숙박 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();

  // G1-14: 대기 없이 연속 저장해도 CONFLICT가 뜨지 않고 모두 저장된다.
  await addActivity(page, '아침 산책', '09:00', 'https://example.com/walk');
  await addActivity(page, '점심 식당', '12:00');
  await addActivity(page, '자유 시간');
  await addActivity(page, '오후 미술관', '15:00');

  // G4-02: 오후 미술관을 15:00 -> 11:00으로 고치면 아침 산책 다음, 점심 식당 앞으로 자동 이동한다.
  await page.getByRole('button', { name: '오후 미술관 더보기 메뉴', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '일정 수정', exact: true }).click();
  await page.getByRole('dialog').getByLabel('시각 (선택)', { exact: true }).fill('11:00');
  await page.getByRole('dialog').getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();

  const orderedTitles = await page.locator('article.timeline-stop h3').allInnerTexts();
  expect(orderedTitles).toEqual(['아침 산책', '오후 미술관', '점심 식당', '자유 시간']);

  // G4-07: 숙박 수정, 공식 안내, 편집 위/아래 단추 모두 44px 이상.
  const stayEditBox = (await page.locator('.day-stay .text-button').first().boundingBox())!;
  expect(stayEditBox.height).toBeGreaterThanOrEqual(44);
  expect(stayEditBox.width).toBeGreaterThanOrEqual(44);

  const officialBox = (await page.getByRole('link', { name: '공식 안내', exact: true }).first().boundingBox())!;
  expect(officialBox.height).toBeGreaterThanOrEqual(44);

  await page.getByRole('button', { name: '편집', exact: true }).click();
  const upBox = (await page.locator('.drag-step-buttons button').first().boundingBox())!;
  expect(upBox.width).toBeGreaterThanOrEqual(44);
  expect(upBox.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: '취소', exact: true }).click();

  // G4-08: + 이동 창에서 변경 이유는 자세히 접힘 안에 있다.
  await page.getByRole('button', { name: '+ 이동', exact: true }).click();
  const legDialog = page.getByRole('dialog');
  await expect(legDialog.getByLabel('변경 이유')).toBeHidden();
  await legDialog.getByText('자세히', { exact: true }).click();
  await expect(legDialog.getByLabel('변경 이유')).toBeVisible();
  await legDialog.getByRole('button', { name: '닫기', exact: true }).click();
  await openScheduleDay(page, 0);
});
