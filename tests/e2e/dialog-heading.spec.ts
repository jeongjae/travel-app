import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { openAiBrief, openGuideSection, openMore, openNewAiPaste, openTripMenu, skipPlaceStage } from './helpers/nav';

/** T-E2 R3: 범위 선택 단추 크기, 창 제목 줄(제목 + 닫기)과 고르기 요약 줄의 위치. */
const GUIDE = readFileSync('tests/fixtures/guide-format/hakodate.md', 'utf8');
const T1 = readFileSync('tests/fixtures/plan-format/chatgpt-t1-run2.md', 'utf8');

const CAPTURE_DIR = process.env.R3_CAPTURE_DIR;

let browserErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on('pageerror', (e) => browserErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      browserErrors.push(m.text());
    }
  });
});
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) {
    expect(browserErrors).toEqual([]);
  }
});

async function box(locator: ReturnType<Page['locator']>) {
  const rect = await locator.boundingBox();
  if (!rect) {
    throw new Error('보이지 않는 요소');
  }
  return rect;
}

test('가이드 고르기: 끝까지 스크롤해도 제목·닫기가 보이고 요약 줄이 그 바로 아래에 붙으며 닫기가 동작한다', async ({
  page,
}) => {
  await page.goto('/?workspace=content');
  await openAiBrief(page);
  await openGuideSection(page);
  const dialog = page.getByRole('dialog');
  await page.getByLabel('붙여 넣은 가이드').fill(GUIDE);
  await page.getByRole('button', { name: '가이드 읽기', exact: true }).click();
  const sticky = dialog.locator('.guide-sticky');
  await expect(sticky).toBeVisible();
  // 목록 한가운데까지 스크롤한다(목록이 끝나면 요약 줄도 목록과 함께 올라가는 것이 정상이다).
  await dialog.evaluate((element) => {
    const panel = element.querySelector('.guide-panel')!.getBoundingClientRect();
    const frame = element.getBoundingClientRect();
    element.scrollTop += panel.top - frame.top + panel.height * 0.6;
  });
  const heading = dialog.locator('.dialog-heading');
  const close = heading.getByRole('button', { name: '닫기', exact: true });
  await expect(heading.getByRole('heading', { name: 'AI로 계획 만들기' })).toBeVisible();
  await expect(close).toBeVisible();
  const headingBox = await box(heading);
  const stickyBox = await box(sticky);
  const dialogBox = await box(dialog);
  expect(headingBox.y).toBeGreaterThanOrEqual(dialogBox.y - 1);
  expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
  expect(Math.abs(stickyBox.y - (headingBox.y + headingBox.height))).toBeLessThanOrEqual(1);
  const closeBox = await box(close);
  expect(closeBox.height).toBeLessThanOrEqual(30);
  const fixedHeight = Math.round(stickyBox.y + stickyBox.height - dialogBox.y);
  console.log(`고정 영역 높이 ${test.info().project.name}: ${fixedHeight}px`);
  if (CAPTURE_DIR) {
    await page.screenshot({ path: `${CAPTURE_DIR}/guide-select-scrolled-${test.info().project.name}.png` });
  }
  await close.click();
  await expect(dialog).not.toBeVisible();
});

test('"AI로 일정 고치기" 범위 선택 단추가 글자 줄 높이 이하이고 한 줄에 가운데 맞는다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await openAiBrief(page);
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await page
    .getByRole('button', { name: '고급: 여행 파일 가져오기', exact: true })
    .waitFor({ state: 'attached' })
    .catch(() => undefined);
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
  await page.getByLabel('여행 이름').fill('가상 범위 시험 여행');
  await page.getByLabel('시작 날짜').fill('2031-05-01');
  await page.getByLabel('종료 날짜').fill('2031-05-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Seoul');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 범위 시험 여행', exact: true, level: 1 })).toBeVisible();
  await openNewAiPaste(page);
  await page.getByLabel('붙여 넣은 글').fill(T1);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  // 저장이 끝나야만 뜨는 장소 단계 창을 기다려 넘긴다(h1은 저장 전부터 있어 기다림이 되지 않는다).
  await skipPlaceStage(page);
  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: '요청서 만들기', exact: true }).click();
  const dialog = page.getByRole('dialog');
  // 창의 마지막 요소(내보내기 글)가 보인 뒤, 한 번의 evaluate로 단추·글자 줄·닫기를 함께 잰다.
  await expect(dialog.getByTestId('export-counts')).toBeVisible();
  const measured = await dialog.evaluate((element) => {
    const radio = element.querySelector<HTMLInputElement>('input[name="export-scope"]')!;
    const label = radio.parentElement!.getBoundingClientRect();
    const radioRect = radio.getBoundingClientRect();
    const close = element.querySelector('.dialog-heading button')!.getBoundingClientRect();
    return {
      radioWidth: radioRect.width,
      radioHeight: radioRect.height,
      radioCenter: radioRect.y + radioRect.height / 2,
      labelHeight: label.height,
      labelCenter: label.y + label.height / 2,
      closeHeight: close.height,
    };
  });
  expect(measured.radioHeight).toBeLessThanOrEqual(20);
  expect(measured.radioWidth).toBeLessThanOrEqual(20);
  expect(measured.labelHeight).toBeGreaterThanOrEqual(44);
  expect(Math.abs(measured.radioCenter - measured.labelCenter)).toBeLessThanOrEqual(2);
  expect(measured.closeHeight).toBeLessThanOrEqual(30);
  if (CAPTURE_DIR) {
    await page.screenshot({ path: `${CAPTURE_DIR}/export-scope-${test.info().project.name}.png` });
  }
});
