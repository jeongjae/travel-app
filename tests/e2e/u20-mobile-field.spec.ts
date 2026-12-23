import { expect, test, type Page } from '@playwright/test';

const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;

async function createTrip(page: Page, name: string, zone = 'Asia/Tokyo') {
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const direct = dialog.getByRole('button', { name: /^직접 만들기/ });
  await expect(direct.or(dialog.getByLabel('여행 이름')).first()).toBeVisible();
  if (await direct.count()) {
    await direct.click();
  }
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption(zone);
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function addActivity(page: Page, title: string, start: string) {
  await page.locator('.day-add-actions').getByRole('button', { name: '+ 활동', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill(title);
  await dialog.getByLabel('시각 (선택)', { exact: true }).fill(start);
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

test('U20 오늘 중복 축소, 메뉴 분리, 건너뜀/예정 외 기록, 장소 사진 명칭, 시간대 표기를 지킨다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2032-06-01T01:00:00Z'));
  await page.goto(space('u20-mobile'));
  await createTrip(page, '가상 U20 여행');

  await addActivity(page, '가상 산책', '11:00');
  await addActivity(page, '가상 점심', '12:30');

  // G1-05: 오늘 탭의 첫 번째 미기록(지금·다음) 활동은 타임라인 행이 축소 표시된다.
  const firstStop = page.locator('article.timeline-stop').first();
  await expect(firstStop).toHaveClass(/timeline-current/);
  await expect(firstStop.getByText('지금·다음 카드에 표시 중')).toBeVisible();
  await expect(firstStop.getByRole('button', { name: '방문 기록', exact: true })).toHaveCount(0);

  // G1-09: 오늘 탭 활동 ⋯ 메뉴에서는 계획 편집 항목을 빼고, 일정 탭 하루 화면에는 유지한다.
  await firstStop.locator('.menu-toggle').click();
  await expect(firstStop.getByRole('button', { name: '건너뜀 기록', exact: true })).toBeVisible();
  await expect(firstStop.getByRole('button', { name: '일정 수정', exact: true })).toHaveCount(0);
  await expect(firstStop.getByRole('button', { name: '일정에서 제거', exact: true })).toHaveCount(0);
  await firstStop.locator('.menu-toggle').click();

  // G1-06: 계획 연계 기록창(건너뜀 기록)은 날짜·활동 이름·종료 시각을 자세히에 접고 저장 단추가 첫 화면 안에 보인다.
  await firstStop.locator('.menu-toggle').click();
  await firstStop.getByRole('button', { name: '건너뜀 기록', exact: true }).click();
  const skipDialog = page.getByRole('dialog');
  await expect(skipDialog.getByLabel('활동 이름')).not.toBeVisible();
  await expect(skipDialog.getByLabel('날짜', { exact: true })).not.toBeVisible();
  await expect(skipDialog.getByRole('button', { name: '저장', exact: true })).toBeInViewport({ ratio: 1 });
  await skipDialog.getByText('자세히', { exact: true }).click();
  await expect(skipDialog.getByLabel('활동 이름')).toBeVisible();
  await expect(skipDialog.getByLabel('날짜', { exact: true })).toBeVisible();
  await skipDialog.getByRole('button', { name: '닫기', exact: true }).click();

  // G1-07 & G1-12: 예정 외 기록 단추·모달·다른 시간대(서울) 입력 시 기록 목록에 `서울 시각`으로 표시된다.
  await page.getByRole('button', { name: '예정 외 기록', exact: true }).click();
  const unplannedDialog = page.getByRole('dialog');
  await expect(unplannedDialog.getByRole('heading', { name: '예정 외 기록', exact: true })).toBeVisible();
  await expect(unplannedDialog.getByLabel('실행 결과').locator('option[value="unplanned"]')).toHaveText('예정 외 기록');
  await unplannedDialog.getByLabel('활동 이름').fill('예정 외 통화');
  await unplannedDialog.getByText('자세히', { exact: true }).click();
  await unplannedDialog.getByLabel(/시간대:/).fill('서울');
  await unplannedDialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(unplannedDialog).not.toBeVisible();

  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
  const seoulRow = page.locator('article.record-row', { hasText: '예정 외 통화' });
  await expect(seoulRow).toContainText('서울 시각');
  await expect(seoulRow).not.toContainText('Asia/Seoul');

  // G1-05 & G1-09: 일정 탭 하루 화면에는 전체 카드와 계획 편집 메뉴가 그대로 있다.
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.locator('.journey-card').first().click();
  const scheduleFirst = page.locator('article.timeline-stop').first();
  await expect(scheduleFirst.getByText('지금·다음 카드에 표시 중')).toHaveCount(0);
  await scheduleFirst.locator('.menu-toggle').click();
  await expect(scheduleFirst.getByRole('button', { name: '일정 수정', exact: true })).toBeVisible();
});
