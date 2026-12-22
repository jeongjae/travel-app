import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, ensureDayView, openDayMenu, openMore, openTripMenu, planVersionSelect } from './helpers/nav';

/** U8 R1: "AI 결과 붙여넣기" 진입점(이 날 메뉴·수정 창·변경안)과 오늘 활동의 `⋯` 위치. 가상 값만 쓴다. */
const capture = process.env.U8_R1_CAPTURE;
const PASTE = 'AI 결과 붙여넣기';
const TRIP = '가상 U8 R1 여행';
const TITLE = '가상 아주 긴 활동 제목 항구 앞 오래된 창고 거리와 전망대까지 천천히 걸어 보는 저녁 산책 코스';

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

async function shot(page: Page, name: string) {
  if (!capture) {
    return;
  }
  const dir = resolve('docs/design/u8-r1');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${capture}-${name}-${test.info().project.name}.png`) });
}

async function start(page: Page, review: string) {
  await page.goto(`/?workspace=content&review=${review}-${test.info().project.name}`);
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
  await page.getByLabel('여행 이름').fill(TRIP);
  await page.getByLabel('시작 날짜').fill('2031-05-01');
  await page.getByLabel('종료 날짜').fill('2031-05-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Seoul');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: TRIP, exact: true, level: 1 })).toBeVisible();
  await ensureDayView(page);
  await dayMenu(page, '활동 추가');
  await page.getByLabel('활동 제목').fill(TITLE);
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const toggleOf = (page: Page) => page.getByRole('button', { name: `${TITLE} 더보기 메뉴`, exact: true });

/** 붙여넣기 창이 하나만 열려 있는지 보고 저장 없이 닫는다. */
async function expectPasteThenClose(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole('heading', { name: PASTE, exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** 수정 전후에 같은 조작으로 찍는다(`U8_R1_CAPTURE=before|after`). */
test('U8 R1 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await start(page, 'u8r1-capture');
  await shot(page, 'today');
  await toggleOf(page).click();
  await shot(page, 'activity-menu');
  await page.keyboard.press('Escape');
  await openDayMenu(page, '활동 추가');
  await shot(page, 'day-menu');
  await page.keyboard.press('Escape');
  await dayMenu(page, 'AI로 일정 고치기');
  await expect(page.getByTestId('export-counts')).toBeVisible();
  await shot(page, 'update');
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await openMore(page, 'AI 도우미');
  await expect(page.getByRole('button', { name: '‹ 더보기', exact: true })).toBeVisible();
  await shot(page, 'proposals');
});

test('U8 R1 이 날 메뉴·수정 창·변경안에서 붙여넣기를 열고 취소한다', async ({ page }) => {
  await start(page, 'u8r1-entry');

  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: PASTE, exact: true }).click();
  await expectPasteThenClose(page);

  // 복사 전: 수정 창에서 바로 넘어간다.
  await dayMenu(page, 'AI로 일정 고치기');
  await page.getByRole('dialog').getByRole('button', { name: PASTE, exact: true }).click();
  await expectPasteThenClose(page);

  // 복사 후에도 같은 단추로 넘어간다.
  await dayMenu(page, 'AI로 일정 고치기');
  const update = page.getByRole('dialog');
  await update.getByRole('button', { name: '복사', exact: true }).click();
  await expect(update.getByRole('status').filter({ hasText: '복사했습니다' })).toBeVisible();
  await update.getByRole('button', { name: PASTE, exact: true }).click();
  await expectPasteThenClose(page);

  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: PASTE, exact: true }).click();
  await expectPasteThenClose(page);
});

test('U8 R1 수정 결과는 미리보기만 하고 취소하면 계획이 그대로다', async ({ page }) => {
  await start(page, 'u8r1-preview');
  await dayMenu(page, 'AI로 일정 고치기');
  const full = await page.getByRole('dialog').getByLabel('나가는 글').inputValue();
  const lines = full.split('\n');
  const body = lines.slice(lines.findIndex((line) => line.startsWith('```') || line.startsWith('# '))).join('\n');
  expect(body).toContain(TITLE);

  await page.getByRole('dialog').getByRole('button', { name: PASTE, exact: true }).click();
  const paste = page.getByRole('dialog');
  await paste.getByLabel('붙여 넣은 글').fill(body.replace(TITLE, '가상 바뀐 제목'));
  await paste.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(paste.getByText('가상 바뀐 제목').first()).toBeVisible();
  await paste.getByRole('button', { name: '닫기', exact: true }).click();

  await expect(page.getByRole('heading', { name: TITLE, exact: true, level: 3 })).toBeVisible();
  await expect(page.getByText('가상 바뀐 제목')).toHaveCount(0);
});

test('U8 R1 과거 계획 버전에서는 이 날 메뉴와 변경안의 붙여넣기가 꺼진다', async ({ page }) => {
  await start(page, 'u8r1-old');
  const versions = await planVersionSelect(page);
  const values = await versions
    .locator('option')
    .evaluateAll((nodes) => nodes.map((node) => (node as HTMLOptionElement).value).filter((value) => value !== ''));
  await versions.selectOption(values[values.length - 1]);
  await openMore(page, 'AI 도우미');
  await expect(page.getByRole('button', { name: PASTE, exact: true })).toBeDisabled();
});

test('U8 R1 활동 ⋯ 단추는 카드 안 오른쪽에 있고 메뉴가 화면 안에 열린다', async ({ page }) => {
  await start(page, 'u8r1-menu');
  const card = page.locator('article.timeline-stop');
  const toggle = toggleOf(page);
  const cardBox = (await card.boundingBox())!;
  const toggleBox = (await toggle.boundingBox())!;
  const gap = cardBox.x + cardBox.width - (toggleBox.x + toggleBox.width);
  expect(gap).toBeGreaterThanOrEqual(4);
  expect(gap).toBeLessThanOrEqual(16);
  expect(toggleBox.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox.height).toBeGreaterThanOrEqual(44);
  expect(await card.locator('h3').evaluate((title) => title.scrollWidth <= title.clientWidth)).toBe(true);

  await toggle.click();
  const panel = card.locator('.action-menu-panel');
  await expect(panel).toBeVisible();
  const panelBox = (await panel.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(panelBox.x).toBeGreaterThanOrEqual(0);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(toggle).toBeFocused();
});
