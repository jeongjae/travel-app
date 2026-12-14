import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { openTripMenu } from './helpers/nav';

/** U8: AI 요청서는 입력부터, 여행 시작 화면은 새 여행이 주 단추, 여행 메뉴는 세 묶음. */
const capture = Boolean(process.env.U8_CAPTURE);

async function shot(page: Page, name: string) {
  if (!capture) {
    return;
  }
  const dir = resolve('docs/design/u8');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `after-${name}-${test.info().project.name}.png`) });
}

async function createTrip(page: Page) {
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page.getByLabel('여행 이름').fill('가상 U8 여행');
  await page.getByLabel('시작 날짜').fill('2031-05-01');
  await page.getByLabel('종료 날짜').fill('2031-05-03');
  await page.getByLabel('시간대', { exact: false }).fill('Asia/Seoul');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 U8 여행', exact: true })).toBeVisible();
}

/** 창을 스크롤하지 않은 상태에서 요소 전체가 창과 화면 안에 있고 다른 것에 가려지지 않는다. */
async function expectUncovered(target: Locator) {
  await expect(target).toBeVisible();
  const uncovered = await target.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const inside = rect.top >= 0 && rect.bottom <= window.innerHeight;
    const hits = [rect.top + 2, rect.bottom - 2].map((y) => document.elementFromPoint(rect.left + rect.width / 2, y));
    return inside && hits.every((hit) => hit === element || element.contains(hit));
  });
  expect(uncovered).toBe(true);
}

const scrollToEnd = (dialog: Locator) =>
  dialog.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(errors).toEqual([]);
    expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('U8 시작 화면: 새 여행이 주 단추이고 가져오기·복원은 따로 있으며 열고 취소할 수 있다', async ({ page }) => {
  await page.goto(`/?workspace=content&review=u8-start-${test.info().project.name}`);
  const start = page.locator('section.empty-start');
  const library = page.locator('.journey-library');
  const newTrip = page.getByRole('button', { name: '새 여행', exact: true });
  const sample = page.getByRole('button', { name: '가상 여행 둘러보기', exact: true });
  await expect(start.getByRole('button', { name: '새 여행', exact: true })).toHaveClass(/primary/);
  await expect(start.getByRole('button', { name: '가상 여행 둘러보기', exact: true })).not.toHaveClass(/primary/);
  await expect(newTrip).toHaveCount(1);
  await expect(sample).toHaveCount(1);
  await expect(start.locator('.start-row')).toHaveCount(2);
  await expect(start.locator('.start-row').first().getByLabel('원천 패키지 가져오기 (pilot.zip)')).toBeEnabled();
  await expect(library.getByRole('heading', { name: 'AI와 함께', exact: true })).toBeVisible();
  await expect(library.getByRole('button', { name: 'AI로 수정하기', exact: true })).toBeDisabled();
  await expect(library.getByRole('button', { name: '메모의 장소 표시 정리', exact: true })).toBeDisabled();
  await shot(page, 'start');

  await newTrip.click();
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(start).toBeVisible();

  await sample.click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: '가상 여행 선택' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

  await start.getByRole('button', { name: '백업·복원', exact: true }).click();
  await expect(page.getByLabel('백업 파일 고르기')).toBeVisible();
});

test('U8 여행 목록: 세 묶음(여행·AI와 함께·파일)과 가져오기·복원 행', async ({ page }) => {
  await page.goto(`/?workspace=content&review=u8-list-${test.info().project.name}`);
  await createTrip(page);
  await openTripMenu(page);
  const library = page.locator('.journey-library');
  await expect(library.locator('.menu-group-title')).toHaveText(['여행', 'AI와 함께', '파일']);

  const tripGroup = library.locator('.menu-group').nth(0);
  await expect(tripGroup.getByRole('button', { name: '새 여행', exact: true })).toHaveClass(/primary/);
  await expect(tripGroup.getByRole('button', { name: '가상 여행 둘러보기', exact: true })).toBeVisible();

  const aiGroup = library.locator('.menu-group').nth(1);
  await expect(aiGroup.getByRole('button')).toHaveText([
    'AI로 계획 만들기',
    'AI로 수정하기',
    'AI 결과 붙여넣기',
    '메모의 장소 표시 정리',
  ]);

  const fileGroup = library.locator('.menu-group').nth(2);
  await expect(fileGroup.locator('.start-row')).toHaveCount(2);
  await expect(fileGroup.getByLabel('원천 패키지 가져오기 (pilot.zip)')).toBeEnabled();
  await shot(page, 'list');

  await fileGroup.getByRole('button', { name: '백업·복원', exact: true }).click();
  await expect(library).toBeHidden();
  await expect(page.getByRole('heading', { name: '백업·복원', exact: true, level: 2 })).toBeVisible();
  // 여행이 있는 공간의 복원 제한은 그대로다.
  await expect(page.getByLabel('백업 파일 고르기')).toHaveCount(0);
});

test('U8 AI로 계획 만들기: 여행지 칸이 먼저, 빠른 설정은 아래 한 줄, 바닥에 고정한 복사', async ({ page }) => {
  await page.goto(`/?workspace=content&review=u8-create-${test.info().project.name}`);
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const destination = dialog.getByLabel('여행지 (여러 곳은 쉼표로)');
  const strip = dialog.locator('.preset-strip');
  const startDate = dialog.getByLabel('시작 날짜');
  const copy = dialog.getByRole('button', { name: '요청서 복사', exact: true });

  await expectUncovered(destination);
  await expectUncovered(copy);
  await expect(dialog.getByTestId('draft-notice')).toContainText('서버로 보내지 않습니다');
  await expect(dialog.getByTestId('draft-notice')).toContainText('이 기기에만 저장됩니다');
  await expect(dialog.getByTestId('draft-notice')).toContainText('외부 전달');

  // 빠른 설정 한 줄이 여행지 칸 바로 아래, 날짜 칸 위에 자리한다.
  const [destBox, stripBox, dateBox] = await Promise.all([
    destination.boundingBox(),
    strip.boundingBox(),
    startDate.boundingBox(),
  ]);
  expect(stripBox!.y).toBeGreaterThanOrEqual(destBox!.y + destBox!.height - 1);
  expect(dateBox!.y).toBeGreaterThanOrEqual(stripBox!.y + stripBox!.height - 1);
  const presetYs = await strip
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().y)));
  expect(new Set(presetYs).size).toBe(1);

  const help = dialog.getByText('답하지 않은 것은 요청서에 넣지 않습니다', { exact: false });
  await expect(help).toBeHidden();
  await dialog.locator('.brief-notice').getByText('자세히', { exact: true }).click();
  await expect(help).toBeVisible();
  await dialog.locator('.brief-notice').getByText('자세히', { exact: true }).click();
  await shot(page, 'create');

  await scrollToEnd(dialog);
  await expectUncovered(copy);
  await expectUncovered(dialog.getByRole('button', { name: '준비 초안 지우기', exact: true }));
  await shot(page, 'create-end');

  // 낮은 화면에서도 포커스한 칸이 고정 단추에 가려지지 않는다.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 520 });
  await dialog.evaluate((element) => {
    element.scrollTop = 0;
  });
  await expectUncovered(copy);
  const budget = dialog.getByLabel('예산', { exact: true });
  await budget.focus();
  await expectUncovered(budget);
  await budget.fill('가상 50만원');
  await copy.click();
  await expect(dialog.getByRole('status').filter({ hasText: '요청서를 복사했습니다' })).toBeVisible();
  await expectUncovered(copy);

  // 지난번 답 단추가 생겨도 빠른 설정 줄은 한 줄을 유지한다.
  await expect(strip.getByRole('button', { name: '지난번 답 불러오기', exact: true })).toBeVisible();
  const allStripYs = await strip
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().y)));
  expect(new Set(allStripYs).size).toBe(1);
});

test('U8 AI로 수정하기: 범위 선택이 먼저 보이고 복사는 바닥에 고정된다', async ({ page }) => {
  await page.goto(`/?workspace=content&review=u8-update-${test.info().project.name}`);
  await createTrip(page);
  await openTripMenu(page);
  await page.getByRole('button', { name: 'AI로 수정하기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('export-counts')).toBeVisible();
  const copy = dialog.getByRole('button', { name: '복사', exact: true });
  await expectUncovered(dialog.getByRole('radio', { name: '전체' }));
  await expectUncovered(dialog.getByRole('radio', { name: '날짜 범위' }));
  await expectUncovered(copy);
  const help = dialog.getByText('돌아온 코드 블록을', { exact: false });
  await expect(help).toBeHidden();
  await dialog.locator('.brief-notice').getByText('자세히', { exact: true }).click();
  await expect(help).toBeVisible();
  await dialog.locator('.brief-notice').getByText('자세히', { exact: true }).click();
  await shot(page, 'update');

  await dialog.getByText('나가는 글 전체 보기', { exact: true }).click();
  await scrollToEnd(dialog);
  await expectUncovered(copy);
  await expectUncovered(dialog.getByLabel('나가는 글'));
  await copy.click();
  await expect(dialog.getByRole('status').filter({ hasText: '복사했습니다' })).toBeVisible();
  await expectUncovered(copy);
});
