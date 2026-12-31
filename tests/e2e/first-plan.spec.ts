import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addFromDay, ensureDayView, openMore, openTripMenu } from './helpers/nav';

/**
 * 처음부터 만드는 여행계획: 세 진입 경로, 질문 초안, 형식 오류, 중복 여행 방지, 오래된 revision, 승인 전 무변경.
 * 가상 자료만 쓴다. `FIRST_PLAN_SHOTS`에 폴더를 주면 화면을 저장한다.
 */
const OTHER_TRIP = readFileSync('tests/fixtures/plan-format/chatgpt-t1-run2.md', 'utf8');
const TRIP = '가상 첫 일정 여행';
const SHOTS = process.env.FIRST_PLAN_SHOTS;

let browserErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      browserErrors.push(message.text());
    }
  });
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(browserErrors).toEqual([]);
    expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function shot(page: Page, name: string) {
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
  }
}

async function createEmptyTrip(page: Page) {
  await page.goto('/?workspace=content');
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('여행 이름').fill(TRIP);
  await dialog.getByLabel('시작 날짜').fill('2027-03-01');
  await dialog.getByLabel('종료 날짜').fill('2027-03-02');
  await dialog.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: TRIP, exact: true, level: 1 })).toBeVisible();
}

function startCard(page: Page) {
  return page.getByRole('region', { name: '첫 일정 만들기' });
}

async function openFirstPlan(page: Page) {
  await startCard(page).getByRole('button', { name: 'AI로 첫 일정 만들기' }).click();
  return page.getByRole('dialog');
}

async function requestText(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog.getByText('요청서 미리보기', { exact: true }).click();
  return dialog.getByLabel('요청서 미리보기').inputValue();
}

/** 챗봇 답 흉내: 요청서의 빈 일정에서 지정한 날짜의 표에 활동 한 줄을 넣는다. */
function replyFrom(request: string, dates: string[]) {
  const lines = request.slice(request.indexOf('# 여행:')).split('\n');
  let date = '';
  return lines
    .flatMap((line) => {
      date = /^### (\d{4}-\d{2}-\d{2})/.exec(line)?.[1] ?? date;
      if (line.startsWith('|---|') && dates.includes(date)) {
        const row = `|  | 10:00-11:00 | 가상 산책 ${date} | 관광 |  | 미확인 |  |  |`;
        date = '';
        return [line, row];
      }
      return [line];
    })
    .join('\n');
}

async function paste(page: Page, text: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '3 붙여넣기', exact: true }).click();
  const edit = dialog.getByRole('button', { name: '붙여넣은 글 고치기' });
  if (await edit.isVisible()) {
    await edit.click();
  }
  await dialog.getByLabel('붙여 넣은 글').fill(text);
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
}

async function apply(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: /적용/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function tripCount(page: Page) {
  await openTripMenu(page);
  return page.locator('.journey-library').getByText(TRIP).count();
}

test('직접 만든 여행: 질문 초안을 이어 쓰고, 잘못된 글을 막고, 승인한 뒤에만 같은 여행에 저장한다', async ({
  page,
}) => {
  await createEmptyTrip(page);
  const tripsBefore = await tripCount(page);
  await page.reload();
  await expect(startCard(page)).toBeVisible();
  await shot(page, '1-empty-trip');
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await expect(startCard(page)).toBeVisible();
  let dialog = await openFirstPlan(page);
  await dialog.getByText('가고 싶은 곳·음식', { exact: true }).click();
  await dialog.getByLabel('반드시 방문할 곳', { exact: true }).fill('가상 전망대');
  await dialog.getByRole('group', { name: '음식·식당 선호 빠른 답' }).getByRole('button', { name: '추천받기' }).click();
  await shot(page, '2-questions');
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();

  await page.reload();
  dialog = await openFirstPlan(page);
  const request = await requestText(page);
  expect(request).toContain('- 반드시 방문할 곳: 가상 전망대');
  expect(request).toContain('- 음식·식당 선호: 추천받기');
  expect(request).toContain('2027-03-01 ~ 2027-03-02');
  expect(request).toContain('- 기준revision:');
  expect(request).not.toContain('바뀐 부분만');
  expect(request).not.toContain('바뀐 줄만');

  await paste(page, '일정을 정리했습니다. 즐거운 여행 되세요.');
  await expect(dialog.getByRole('button', { name: /적용|새 여행으로 저장/ })).toHaveCount(0);
  await paste(page, OTHER_TRIP);
  await expect(dialog.getByRole('alert').filter({ hasText: '머리 줄' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '새 여행으로 저장' })).toHaveCount(0);

  await paste(page, replyFrom(request, ['2027-03-01', '2027-03-02']));
  await expect(dialog.getByText('가상 산책 2027-03-01').first()).toBeVisible();
  await shot(page, '3-preview');
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(startCard(page)).toBeVisible();

  dialog = await openFirstPlan(page);
  await paste(page, replyFrom(request, ['2027-03-01', '2027-03-02']));
  await apply(page);
  await expect(startCard(page)).toHaveCount(0);
  await ensureDayView(page);
  await expect(page.getByText('가상 산책 2027-03-01').first()).toBeVisible();
  await shot(page, '4-saved');
  expect(await tripCount(page)).toBe(tripsBefore);
});

test('일부 날짜에만 일정이 있으면 첫 일정 대신 기존 수정 기능을 쓴다', async ({ page }) => {
  await createEmptyTrip(page);
  await openMore(page, 'AI 도우미');
  await expect(startCard(page)).toBeVisible();
  await shot(page, '5-helper-empty');
  // 빈 계획의 기존 요청서에는 고치기 문구가 없다.
  await page.getByRole('button', { name: '요청서 만들기', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('나가는 글')).not.toHaveValue(/바뀐 부분만/);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await openFirstPlan(page);
  const request = await requestText(page);
  await paste(page, replyFrom(request, ['2027-03-01']));
  await apply(page);

  await openMore(page, 'AI 도우미');
  await expect(startCard(page)).toHaveCount(0);
  await page.getByRole('button', { name: '요청서 만들기', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'AI로 일정 고치기' })).toBeVisible();
});

test('요청서를 만든 뒤 일정이 바뀌면 오래된 답은 적용할 수 없다', async ({ page }) => {
  await createEmptyTrip(page);
  await openFirstPlan(page);
  const request = await requestText(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

  await ensureDayView(page);
  await addFromDay(page, '활동');
  const editor = page.getByRole('dialog');
  await editor.getByLabel('제목').fill('직접 넣은 활동');
  await editor.getByRole('button', { name: /저장/ }).click();
  await expect(editor).toHaveCount(0);

  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('붙여 넣은 글').fill(replyFrom(request, ['2027-03-01']));
  await dialog.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(dialog.getByRole('alert').first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: /적용/ })).toHaveCount(0);
});

test('새 여행의 AI로 계획 만들기 요청서에 추가 질문과 일정 작성 조건이 들어간다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('여행지').first().fill('가상 도시');
  await dialog.getByText('도착·출발과 확정 예약', { exact: true }).click();
  await dialog.getByLabel('출발지', { exact: true }).fill('가상 공항');
  const request = await dialog.getByLabel('요청서 미리보기').inputValue();
  expect(request).toContain('- 출발지: 가상 공항');
  expect(request).toContain('[일정 작성 조건]');
  expect(request).not.toContain('바뀐 부분만 돌려줘');
  await shot(page, '6-new-trip-questions');
});

test('장소와 장소 안내가 20개를 넘어도 모두 만들고 같은 글을 적용한다', async ({ page }) => {
  await createEmptyTrip(page);
  await openFirstPlan(page);
  const request = await requestText(page);
  const names = Array.from({ length: 12 }, (_, index) => `가상 장소 ${index + 1}`);
  const places = [
    '## 장소',
    '| ID | 이름 | 지도 검색어 | 지역 | 설명 | 영업시간 | 링크 | 종류 | 휴무일 | 예약 |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...names.map((name) => `|  | ${name} | ${name} | 가상 지역 | 시험 장소 | 확인 필요 |  | 명소 |  |  |`),
  ];
  const guides = names.flatMap((name) => [
    `### ${name}`,
    '- 소개: 시험용 소개',
    '- 볼거리: 시험용 볼거리',
    '- 이용 정보: 확인 필요',
    '- 확인일: 확인 필요',
    '- 출처: 확인 필요',
    '',
  ]);
  const reply = [replyFrom(request, ['2027-03-01', '2027-03-02']), '', ...places, '', '## 장소 안내', '', ...guides];
  await paste(page, reply.join('\n'));
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '장소 12개 만들기' }).click();
  await expect(dialog.getByRole('button', { name: /적용/ })).toBeVisible();
  await apply(page);
});
