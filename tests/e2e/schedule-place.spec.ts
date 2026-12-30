import { test, expect } from '@playwright/test';
import { ensureDayView, openNewAiPaste } from './helpers/nav';

/** 저장한 장소를 일정에 넣기(장소 화면·날짜 화면)와 가이드의 거르기 칩. 가상 자료만 쓴다. */
const PLAN = [
  '# 여행: 일정 넣기 시험',
  '- 양식: travel-app-plan/1',
  '- 기간: 2027-03-01 ~ 2027-03-02',
  '- 시간대: Asia/Tokyo',
  '',
  '## 일정',
  '### 2027-03-01 첫날',
  '| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |',
  '|---|---|---|---|---|---|---|---|',
  '|  | 12:00 | 점심 | 식사 |  |  |  |  |',
  '',
  '## 장소',
  '| ID | 이름 | 지도 검색어 | 지역 | 설명 | 영업시간 | 링크 | 종류 | 휴무일 | 예약 |',
  '|---|---|---|---|---|---|---|---|---|---|',
  '|  | 가상 식당 |  | 가상 구역 | 작은 가게 |  |  | 식당 |  |  |',
  '|  | 가상 미술관 |  | 가상 구역 | 그림 |  |  | 미술관 | 월요일 |  |',
  '',
].join('\n');

test('장소를 일정에 넣고, 잡아 둔 식사 자리를 채우고, 분류로 거른다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await openNewAiPaste(page);
  await page.getByLabel('붙여 넣은 글').fill(PLAN);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await page.getByRole('button', { name: /^장소 2개 만들기/ }).click();
  await page.getByRole('button', { name: '장소 없이 닫기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '일정 넣기 시험', exact: true, level: 1 })).toBeVisible();

  const tabs = page.getByRole('navigation', { name: '주요 메뉴' });
  await tabs.getByRole('button', { name: '가이드', exact: true }).click();
  const chips = page.getByRole('group', { name: '장소 거르기' });
  await chips.getByRole('button', { name: '미술관', exact: true }).click();
  await expect(page.getByRole('button', { name: '가상 식당', exact: true })).toBeHidden();

  await page.getByRole('button', { name: '가상 미술관', exact: true }).click();
  await page.getByRole('button', { name: '일정에 넣기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // 2027-03-01은 월요일이라 휴무 경고가 보인다.
  await expect(dialog.getByRole('alert')).toContainText('월요일');
  await dialog.getByLabel('날짜').selectOption({ index: 1 });
  await expect(dialog.getByRole('alert')).toBeHidden();
  await dialog.getByRole('button', { name: '일정에 넣기', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('에 넣었습니다.')).toBeVisible();

  await tabs.getByRole('button', { name: '일정', exact: true }).click();
  await ensureDayView(page);
  await page.getByRole('button', { name: /추가$/ }).first().click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '저장한 장소', exact: true }).click();
  await dialog.locator('select').first().selectOption({ label: '가상 식당 · 식당' });
  await dialog.getByLabel('넣는 방법').selectOption({ label: '‘점심’ 자리 채우기' });
  await dialog.getByRole('button', { name: '일정에 넣기', exact: true }).click();
  await expect(page.getByText('점심 · 가상 식당').first()).toBeVisible();
});
