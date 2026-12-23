import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, openMore, openTripMenu } from './helpers/nav';

const capture = process.env.HIG_CAPTURE;
const TRIP = '가상 U11 흔들림 여행';
const LONG_NAME = '아주긴가상활동장소이름_'.repeat(5) + '전망대';
const LONG_URL = 'https://example.com/' + 'long-path-segment-'.repeat(8);
const WIDE_TABLE = [
  '| 항목1 | 항목2 | 항목3 | 항목4 | 항목5 | 항목6 |',
  '| --- | --- | --- | --- | --- | --- |',
  '| 매우긴셀내용가나다라마바사 | 10:00-12:00 | https://example.com/a/b/c | 비고1 | 비고2 | 비고3 |',
].join('\n');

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
    if (!capture?.endsWith('-before')) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(overflow).toBe(true);
    }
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

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    sizes.scrollWidth,
    `${label}: scrollWidth(${sizes.scrollWidth}) <= innerWidth(${sizes.innerWidth})`,
  ).toBeLessThanOrEqual(sizes.innerWidth);
}

async function seedLongTrip(page: Page, review: string) {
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

  await dayMenu(page, '활동 추가');
  await page.getByLabel('활동 제목').fill(LONG_NAME);
  await page.getByLabel('설명 (선택)').fill(`${LONG_URL}\n\n${WIDE_TABLE}`);
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  await mainNav.getByRole('button', { name: '가이드', exact: true }).click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('장소 이름').fill(LONG_NAME);
  await dialog.getByLabel('왜 가는가 (필수)').fill(`${LONG_URL}\n\n${WIDE_TABLE}`);
  await dialog.getByRole('button', { name: '장소 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('U11 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await seedLongTrip(page, 'u11-cap');
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  await mainNav.getByRole('button', { name: '오늘', exact: true }).click();
  await shot(page, 'today');
  await mainNav.getByRole('button', { name: '가이드', exact: true }).click();
  await page.getByRole('button', { name: LONG_NAME, exact: false }).first().click();
  await shot(page, 'guide');
  await mainNav.getByRole('button', { name: '오늘', exact: true }).click();
  await dayMenu(page, '활동 추가');
  await shot(page, 'field-dialog');
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
});

test('U11 모든 탭과 더보기 하위 화면에서 가로 넘침이 없고 입력칸 글자가 16px 이상이다', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await seedLongTrip(page, 'u11-check');
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });

  for (const tab of ['오늘', '일정', '가이드', '기록', '더보기']) {
    await mainNav.getByRole('button', { name: tab, exact: true }).click();
    await expectNoHorizontalOverflow(page, `탭 ${tab}`);
  }

  // 가이드 장소 상세(긴 URL + 넓은 표)
  await mainNav.getByRole('button', { name: '가이드', exact: true }).click();
  await page.getByRole('button', { name: LONG_NAME, exact: false }).first().click();
  await expectNoHorizontalOverflow(page, '가이드 장소 상세');

  // 더보기 하위 화면
  for (const sub of ['준비', '지도', 'AI 도우미', '가져오기 기록', '계획 버전', '백업·복원']) {
    await openMore(page, sub);
    await expectNoHorizontalOverflow(page, `더보기 ${sub}`);
    await page.getByRole('button', { name: /^(‹ 더보기|‹ 돌아가기|더보기로|돌아가기)$/ }).click();
  }

  // 입력칸 계산된 font-size >= 16px (방문 기록 모달 + 활동 추가 모달)
  await mainNav.getByRole('button', { name: '오늘', exact: true }).click();
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  const sizes = await dialog.evaluate((el) =>
    Array.from(el.querySelectorAll('input, select, textarea')).map((node) => ({
      tag: node.tagName,
      fontSize: parseFloat(getComputedStyle(node).fontSize),
    })),
  );
  expect(sizes.length).toBeGreaterThan(0);
  for (const item of sizes) {
    expect(item.fontSize, `${item.tag} fontSize >= 16`).toBeGreaterThanOrEqual(16);
  }
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
});
