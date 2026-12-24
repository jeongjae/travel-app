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
  await expect(dialog).toContainText('사진 없는 장소 1곳');

  // 사진 있는 장소는 직접 고른 것만, 고친 검색어로 다시 찾아 바꾼다.
  await dialog.getByLabel('가상 공원', { exact: true }).uncheck();
  await expect(dialog.getByRole('button', { name: /곳 찾기/ })).toHaveCount(0);
  await dialog.getByText('사진 있는 장소 1곳 바꾸기').click();
  await dialog.getByLabel('가상 라멘집', { exact: true }).check();
  await dialog.getByLabel('가상 라멘집 검색어').fill('가상 라멘집 외관');
  await dialog.getByRole('button', { name: '사진 1곳 찾기' }).click();
  expect(queries.at(-1)).toBe('가상 라멘집 외관');
  await dialog.getByRole('button', { name: '사진 1장 저장' }).click();
  await expect(page.getByText('장소 사진 1장을 넣었습니다.')).toBeVisible();
});

const NO_PLACE_PLAN = PLAN.slice(0, PLAN.indexOf('## 장소'))
  .replace('가상 라멘집 |', ' |')
  .replace('가상 공원 |', ' |');

test('장소가 없는 여행: 일괄 넣기 → AI로 장소 만들기 → 결과 적용 → 사진 창이 다시 열린다', async ({ page }) => {
  await fakeSearch(page);
  await page.goto('/?workspace=content');
  await openNewAiPaste(page);
  await page.getByLabel('붙여 넣은 글').fill(NO_PLACE_PLAN);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '사진 시험 여행', exact: true, level: 1 })).toBeVisible();

  await openMore(page, '장소 사진 일괄 넣기');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('아직 장소가 없습니다');
  await dialog.getByRole('button', { name: 'AI로 장소 만들기' }).click();
  await expect(dialog.getByLabel('요청 종류')).toHaveValue('places');
  const full = await dialog.getByLabel('나가는 글').inputValue();
  expect(full).toContain('[요청] 일정의 시간·제목·순서·메모는 바꾸지 말고');

  // 챗봇 답: 받은 ID 줄의 장소 칸만 채우고 장소 표를 더한다.
  const lines = full.slice(full.indexOf('\n# 여행:') + 1).split('\n');
  const header = lines.slice(0, lines.indexOf('## 일정'));
  const row = lines.find((line) => line.includes('| 점심 |'))!;
  const id = row.split('|')[1].trim();
  const reply = [
    ...header,
    '## 일정',
    '### 2027-03-01 첫날',
    '| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |',
    '|---|---|---|---|---|---|---|---|',
    `| ${id} |  |  |  | 가상 라멘집 |  |  |  |`,
    '',
    '## 장소',
    '| ID | 이름 | 지역 | 설명 | 영업시간 | 링크 |',
    '|---|---|---|---|---|---|',
    '|  | 가상 라멘집 | 가상 구역 | 작은 가게 |  |  |',
    '',
  ].join('\n');
  await dialog.getByRole('button', { name: 'AI 결과 붙여넣기' }).click();
  await page.getByLabel('붙여 넣은 글').fill(reply);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: /^장소 1개 만들기/ }).click();
  // 장소 저장이 끝나야 미리보기가 장소 연결을 포함해 다시 만들어진다. 그 전의 `적용` 단추도 눌리는 상태라 기다린다.
  await expect(page.getByTestId('place-stage-done')).toBeVisible();
  await page.getByRole('button', { name: /적용/ }).last().click();
  await expect(dialog.getByRole('button', { name: '사진 1곳 찾기' })).toBeVisible();
});
