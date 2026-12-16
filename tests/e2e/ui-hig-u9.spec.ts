import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openScheduleDay } from './helpers/nav';

const capture = process.env.HIG_CAPTURE;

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
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function shot(page: Page, name: string) {
  if (!capture) {
    return;
  }
  const dir = resolve('docs/design/u-hig');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${capture}-${name}-${test.info().project.name}.png`) });
}

test('U9 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u9-cap-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await expect(page.locator('.guide-regions')).toBeVisible();
  await shot(page, 'guide-list');

  await page.locator('.guide-place-row button').first().click();
  await expect(page.locator('.guide-detail')).toBeVisible();
  await shot(page, 'guide-detail');
});

test('U9 GD1·GD2·GD3 가이드 검색·+ 메뉴·방문/일정 부제·현재 내용 제거', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await page.clock.setFixedTime(new Date('2026-10-31T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u9-verify-${test.info().project.name}`);

  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill('가상 U9 가이드 여행');
  await page.getByLabel('시작 날짜').fill('2026-10-31');
  await page.getByLabel('종료 날짜').fill('2026-11-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Tokyo');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();

  // GD2: 지역 작성·장소 작성은 직접 노출하지 않고 + 메뉴에 모은다. 검색이 맨 위
  await expect(page.getByRole('button', { name: '지역 작성', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '장소 작성', exact: true })).toHaveCount(0);
  const searchBox = (await page.getByLabel('이름·지역 검색').boundingBox())!;
  const addToggle = page.getByRole('button', { name: '가이드 추가', exact: true });
  await expect(addToggle).toBeVisible();

  await addToggle.click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '지역 작성', exact: true }).click();
  await page.getByLabel('지역 이름').fill('가상 동네');
  await page.getByRole('button', { name: '지역 저장', exact: true }).click();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();

  await addToggle.click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  await page.getByLabel('장소 이름').fill('가상 찻집');
  await page.getByLabel('한 줄 요약').fill('조용한 오후 차 시간');
  await page.getByLabel('가상 동네', { exact: true }).check();
  await page.getByLabel('왜 가는가 (필수)').fill('차 한 잔 쉬기');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();

  await addToggle.click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  await page.getByLabel('장소 이름').fill('가상 서점');
  await page.getByLabel('한 줄 요약').fill('아침에 들르는 곳');
  await page.getByLabel('가상 동네', { exact: true }).check();
  await page.getByLabel('왜 가는가 (필수)').fill('책 둘러보기');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();

  const regionsBox = (await page.locator('.guide-regions').boundingBox())!;
  expect(searchBox.y).toBeLessThan(regionsBox.y);

  // 일정에 추가 후 '일정 1일차' 부제 우선
  await openScheduleDay(page, 0);
  await page.getByRole('button', { name: '+ 활동', exact: true }).click();
  await page.getByLabel('연결할 장소').selectOption({ label: '가상 찻집' });
  await page.getByLabel('활동 제목').fill('찻집 들르기');
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  const teaRow = page.locator('.guide-place-row').filter({ hasText: '가상 찻집' });
  await expect(teaRow).toContainText('일정 1일차');
  await expect(teaRow).toContainText('조용한 오후 차 시간');

  // 방문 기록(1-tap 저장) 후 '방문함' 우선
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '오늘', exact: true }).click();
  await page.getByRole('button', { name: '방문 기록', exact: true }).click();
  await expect(page.getByText('방문 12:00')).toBeVisible();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await expect(teaRow).toContainText('방문함');
  const bookRow = page.locator('.guide-place-row').filter({ hasText: '가상 서점' });
  await expect(bookRow).toContainText('아침에 들르는 곳');

  // GD1: 현재 내용 라벨 제거
  await teaRow.getByRole('button', { name: '가상 찻집', exact: true }).click();
  await expect(page.locator('.guide-detail')).toBeVisible();
  await expect(page.getByText('현재 내용', { exact: true })).toHaveCount(0);
});
