import { test, expect, type Page } from '@playwright/test';
import { openMore, openNewAiPaste } from './helpers/nav';

/** 장소 사진 일괄 넣기: AI 결과 저장·장소 연결 뒤 열리는 창과 저장. 서버 응답은 가상이다. */
const PLAN = [
  '# 여행: 사진 시험 여행',
  '- 양식: travel-app-plan/1',
  '- 기간: 2027-03-01 ~ 2027-03-01',
  '- 시간대: Asia/Tokyo',
  '',
  '## 일정',
  '### 2027-03-01 첫날',
  '| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |',
  '|---|---|---|---|---|---|---|---|',
  '|  | 12:00 | 점심 | 식사 | 가상 라멘집 |  |  |  |',
  '|  | 15:00 | 산책 | 관광 | 가상 공원 |  |  |  |',
  '',
  '## 장소',
  '| ID | 이름 | 지역 | 설명 | 영업시간 | 링크 |',
  '|---|---|---|---|---|---|',
  '|  | 가상 라멘집 | 가상 구역 |  |  |  |',
  '|  | 가상 공원 | 가상 구역 |  |  |  |',
  '',
].join('\n');

// 1×1 PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function fakeSearch(page: Page) {
  const queries: string[] = [];
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'travel-app-ai-token',
      JSON.stringify({ token: 'fictional', expiresAt: '2099-01-01T00:00:00Z' }),
    );
  });
  await page.route('**/auth/state', (route) => route.fulfill({ json: { registered: true, photoSearch: true } }));
  await page.route('**/api/photos/find', (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    queries.push(query);
    const photo = query.startsWith('가상 공원') ? null : { mimeType: 'image/png', base64: PNG, pageUrl: '' };
    return route.fulfill({ json: { photo } });
  });
  return queries;
}

test('장소를 만든 뒤 일괄 넣기 창이 열리고, 찾은 사진만 저장한다', async ({ page }) => {
  const queries = await fakeSearch(page);
  await page.goto('/?workspace=content');
  await openNewAiPaste(page);
  await page.getByLabel('붙여 넣은 글').fill(PLAN);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await page.getByRole('button', { name: /^장소 2개 만들기/ }).click();
  await page.getByRole('button', { name: /^활동 \d+개에 연결/ }).click();

  const dialog = page.getByRole('dialog').filter({ hasText: '장소 사진 일괄 넣기' });
  await dialog.getByRole('button', { name: '사진 2곳 찾기' }).click();
  await expect(dialog.getByRole('img', { name: '가상 라멘집 미리보기' })).toBeVisible();
  await expect(dialog).toContainText('가져올 사진 없음');
  expect(queries.sort()).toEqual(['가상 공원 가상 구역', '가상 라멘집 가상 구역']);
  expect(await page.locator('body').evaluate((e) => e.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/photo-batch-${test.info().project.name}.png` });
  await dialog.getByRole('button', { name: '사진 1장 저장' }).click();
  await expect(page.getByText('장소 사진 1장을 넣었습니다.')).toBeVisible();

  // 다시 열면 사진이 없는 장소만 남는다.
  await openMore(page, '장소 사진 일괄 넣기');
  await expect(dialog).toContainText('사진이 없는 장소 1곳');
});
