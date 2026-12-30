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

test('장소를 날짜의 활동에 연결하고, 활동이 없으면 새로 만들고, 분류로 거른다', async ({ page }) => {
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
  await page.getByRole('button', { name: '일정에 연결', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // 2027-03-01은 월요일이라 휴무 경고가 보인다.
  await expect(dialog.getByRole('alert')).toContainText('월요일');
  await dialog.getByLabel('날짜').selectOption({ index: 1 });
  await expect(dialog.getByRole('alert')).toBeHidden();
  // 활동이 없는 날은 새 활동 만들기가 골라져 있다.
  await expect(dialog.getByLabel('연결할 활동')).toHaveValue('__new__');
  await dialog.getByRole('button', { name: '연결', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('새 활동으로 넣었습니다.')).toBeVisible();

  await tabs.getByRole('button', { name: '일정', exact: true }).click();
  await ensureDayView(page);
  await page.getByRole('button', { name: /추가$/ }).first().click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '저장한 장소', exact: true }).click();
  await dialog.locator('select').first().selectOption({ label: '가상 식당 · 식당' });
  // 식당은 같은 분류의 점심 활동이 미리 골라진다.
  await expect(dialog.getByLabel('연결할 활동').locator('option:checked')).toContainText('점심');
  await dialog.getByRole('button', { name: '연결', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: '장소 안내 · 가상 식당' })).toBeVisible();
});

test('이름만 넣으면 AI가 채우고, 공연장은 예약 기록까지 잇는다', async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem('travel-app-ai-token', JSON.stringify({ token: 't', expiresAt: '2099-01-01T00:00:00Z' })),
  );
  await page.route('**/api/place-lookup', async (route) => {
    await route.fulfill({
      json: {
        found: true,
        name: '가상 극장',
        kind: 'performance',
        mapName: 'Théâtre fictif',
        description: '연극을 봅니다.',
        hours: '',
        closed: '월요일',
        booking: '온라인 예약 필수',
        url: 'https://example.com/theatre',
        intro: '가상 소개',
        highlights: '',
        practical: '',
        sources: ['https://example.com/theatre'],
      },
    });
  });
  await page.goto('/?workspace=content');
  await openNewAiPaste(page);
  await page.getByLabel('붙여 넣은 글').fill(PLAN);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await page.getByRole('button', { name: '장소 없이 닫기', exact: true }).click();

  const tabs = page.getByRole('navigation', { name: '주요 메뉴' });
  await tabs.getByRole('button', { name: '가이드', exact: true }).click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  await page.getByLabel('장소 이름').fill('가상 극장');
  await page.getByRole('button', { name: 'AI로 채우기', exact: true }).click();
  await expect(page.getByLabel('참고 링크 (선택)')).toHaveValue('https://example.com/theatre');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();

  await page.getByRole('button', { name: '일정에 연결', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('연결할 활동').selectOption('__new__');
  await dialog.getByRole('button', { name: '연결', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: '예약 기록 넣기', exact: true }).click();
  await expect(dialog.getByLabel('예약 이름')).toHaveValue('가상 극장');
  await expect(dialog.getByLabel('날짜')).toHaveValue('2027-03-01');
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).toBeHidden();

  await tabs.getByRole('button', { name: '일정', exact: true }).click();
  await ensureDayView(page);
  await expect(page.getByText('휴무일일 수 있습니다 (휴무: 월요일)')).toBeVisible();
});
