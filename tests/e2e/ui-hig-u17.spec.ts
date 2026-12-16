import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openMore, openScheduleDay, openTripMenu } from './helpers/nav';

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

function relativeLuminance(rgb: [number, number, number]) {
  const channel = (value: number) => {
    const srgb = value / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

function parseRgb(color: string): [number, number, number] {
  const parts = color.match(/\d+/g)?.map(Number) ?? [0, 0, 0];
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

test('U17 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u17-cap-${test.info().project.name}`);
  await shot(page, 'start');

  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  await openScheduleDay(page, 0);
  await shot(page, 'day');

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '가이드', exact: true })
    .click();
  await shot(page, 'guide-list');

  await openMore(page, '준비');
  await shot(page, 'prep');

  if (capture !== 'u17-before') {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openScheduleDay(page, 0);
    await shot(page, 'dark-day');
  }
});

test('U17 G5·G6·G9 글꼴·13px 이상·다크 모드 대비·통일 날짜/24시 표기', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await page.clock.setFixedTime(new Date('2026-10-20T03:00:00Z'));
  await page.goto(`/?workspace=content&review=u17-verify-${test.info().project.name}`);

  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  // G9: 오늘(여행 전) D-N · 긴 날짜
  await expect(page.locator('.today-summary-card h2')).toContainText(/\d+월 \d+일 \(.\)/);

  // G9: 여행 목록 기간 `M월 D일 ~ M월 D일`
  await openTripMenu(page);
  await expect(page.locator('.journey-library .trip-item-dates').first()).toContainText(/\d+월 \d+일 ~ \d+월 \d+일/);
  await page.locator('.trip-switch').click();

  // G9: 일정 탭 칩 `M/D 요일` 및 하루 머리 `M월 D일 (요일) · N일차`
  await openScheduleDay(page, 0);
  await expect(page.locator('.day-strip button').first()).toHaveText(/^\d+\/\d+ .$/);
  await expect(page.locator('.day-intro h2')).toContainText(/\d+월 \d+일 \(.\) · 1일차/);

  // G5: 본문 17px(1.0625rem) 기준 및 보조 글 13px 이상, Apple 시스템 폰트 우선
  const typography = await page.evaluate(() => {
    const app = document.querySelector('.content-app')!;
    const appStyle = getComputedStyle(app);
    const smallSizes: number[] = [];
    for (const el of app.querySelectorAll('p, span, small, button, a, summary, label')) {
      const st = getComputedStyle(el);
      if (st.display === 'none' || el.getClientRects().length === 0) {
        continue;
      }
      if ((el.textContent ?? '').trim().length === 0) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) {
        continue;
      }
      smallSizes.push(parseFloat(st.fontSize));
    }
    return {
      fontFamily: appStyle.fontFamily,
      appFontSize: parseFloat(appStyle.fontSize),
      minFontSize: Math.min(...smallSizes),
    };
  });
  expect(typography.fontFamily).toMatch(/-apple-system|BlinkMacSystemFont|Apple SD Gothic Neo/i);
  expect(typography.appFontSize).toBeGreaterThanOrEqual(16.5);
  expect(typography.minFontSize).toBeGreaterThanOrEqual(13);

  // G6: 다크 모드 대비 4.5:1 이상 및 어두운 배경 적용
  await page.emulateMedia({ colorScheme: 'dark' });
  const darkColors = await page.evaluate(() => {
    const app = document.querySelector('.content-app')!;
    const st = getComputedStyle(app);
    const muted = app.querySelector('.muted');
    return {
      bg: st.backgroundColor,
      fg: st.color,
      mutedFg: muted ? getComputedStyle(muted).color : st.color,
    };
  });
  const bgLum = relativeLuminance(parseRgb(darkColors.bg));
  const fgLum = relativeLuminance(parseRgb(darkColors.fg));
  const mutedLum = relativeLuminance(parseRgb(darkColors.mutedFg));
  expect(bgLum).toBeLessThan(0.15);
  expect((Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05)).toBeGreaterThanOrEqual(4.5);
  expect((Math.max(mutedLum, bgLum) + 0.05) / (Math.min(mutedLum, bgLum) + 0.05)).toBeGreaterThanOrEqual(4.5);

  const dir = resolve('docs/design/u-hig');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `u17-after-dark-${test.info().project.name}.png`) });
});
