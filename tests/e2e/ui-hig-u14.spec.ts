import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openMore } from './helpers/nav';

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

test('U14 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u14-cap-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await shot(page, 'more');

  await openMore(page, capture === 'u14-before' ? '예약·할 일' : '준비');
  await shot(page, 'prep');
});

test('U14 준비 화면 통합·체크박스·완료 아래로·지도 제외·오늘 연결', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u14-verify-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  // 더보기 > 여행 준비: 준비·지도 2개만 노출
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  const prepGroup = page.locator('.more-list').first();
  await expect(prepGroup.getByRole('button')).toHaveText(['준비', '지도']);

  // 오늘 탭(여행 전)의 `할 일 N개 남음`에서 준비 화면으로 연결
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '오늘', exact: true }).click();
  await page.getByRole('button', { name: /할 일 \d+개 남음/ }).click();

  await expect(page.getByRole('heading', { name: '준비', exact: true, level: 2 })).toBeVisible();
  // 섹션 순서: 할 일 -> 예약 -> 회화 -> 가이드 -> AI 준비 자료, 지도·동선 링크 없음
  await expect(page.locator('.prep-page h3.prep-group-heading')).toHaveText([
    '할 일',
    '예약',
    '회화',
    '가이드',
    'AI 준비 자료',
  ]);
  await expect(page.getByRole('heading', { name: '지도·동선 링크' })).toHaveCount(0);

  // 체크박스 44px 이상 및 완료 토글 시 완료 상태 유지
  const firstCheck = page.locator('.task-check-btn').first();
  const box = (await firstCheck.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await firstCheck.click();
  await expect(page.locator('.task-check-btn[aria-checked="true"]')).toHaveCount(1);
});
