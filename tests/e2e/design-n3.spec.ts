import { mkdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { ensureDayView, openMore } from './helpers/nav';
import { importTrip } from './helpers/trip';
import { pilotTrip } from '../fixtures/pilot';

const PHASE = process.env.DESIGN_N3_CAPTURE;
const DIR = 'docs/design/design-n3';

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
    expect(await page.locator('body').evaluate((e) => e.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('N6·N7·N10: 장소 화면(4버튼·낮은 빈 사진·구분 목차), 시트 취소·중복 닫기 제거, 하단 탭 아이콘', async ({
  page,
}) => {
  const isMobile = (page.viewportSize()?.width ?? 0) < 700;
  await importTrip(page, { dataset: await pilotTrip() });

  // N10: 하단 탭 5개 아이콘, 더보기 점 3개(<circle>), 선택 탭 위쪽 선 제거
  const nav = page.locator('.journey-bottomnav');
  await expect(nav.locator('button')).toHaveCount(5);
  await expect(nav.locator('button svg.journey-nav-icon')).toHaveCount(5);
  await expect(nav.getByRole('button', { name: '더보기', exact: true }).locator('svg circle')).toHaveCount(3);
  const activeTab = nav.locator('button[aria-current="page"]');
  await expect(activeTab).toHaveCount(1);
  expect(await activeTab.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');

  if (PHASE && isMobile) {
    mkdirSync(DIR, { recursive: true });
    await page.screenshot({ path: `${DIR}/n10-nav-${PHASE}-light.png`, fullPage: false });
  }

  // N7: 활동 ⋯ 시트 행 44px 이상, 삭제 분리, 모바일 취소 행 닫기·초점 복귀
  await ensureDayView(page);
  const toggle = page.locator('.timeline-stop .menu-toggle').first();
  await toggle.click();
  const panel = page.locator('.action-menu-panel');
  await expect(panel).toBeVisible();
  const actionRows = panel.locator('button:visible, a:visible');
  const rowCount = await actionRows.count();
  expect(rowCount).toBeGreaterThan(0);
  for (let i = 0; i < rowCount; i += 1) {
    const box = await actionRows.nth(i).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  const dangerItem = panel.locator('button.danger');
  if ((await dangerItem.count()) > 0) {
    await expect(dangerItem.first()).toHaveClass(/menu-(danger-group|divider)/);
  }
  if (PHASE && isMobile) {
    await page.screenshot({ path: `${DIR}/n7-sheet-${PHASE}-light.png`, fullPage: false });
  }
  if (isMobile) {
    const cancelBtn = panel.getByRole('button', { name: '취소', exact: true });
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
  } else {
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(toggle).toBeFocused();
  }

  // N6: 장소 화면 링크 4버튼(44px 이상·새 탭 유지), 빈 사진 칸 44~56px, 본문 목차 선택 상태
  await page.getByRole('button', { name: '가이드', exact: true }).click();
  await page.locator('.guide-place-row button').first().click();
  await expect(page.locator('.guide-detail')).toBeVisible();

  const placeLinks = page.locator('.guide-detail .place-links > a, .guide-detail .place-links > button');
  const linkCount = await placeLinks.count();
  expect(linkCount).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < linkCount; i += 1) {
    const box = await placeLinks.nth(i).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator('.guide-detail .place-links > a').first()).toHaveAttribute('target', '_blank');

  const emptyPhoto = page.locator('.place-photo-frame.place-photo-empty');
  if ((await emptyPhoto.count()) > 0) {
    const photoBox = await emptyPhoto.boundingBox();
    expect(photoBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(photoBox?.height ?? 0).toBeLessThanOrEqual(56);
  }

  const tocButtons = page.locator('.guide-toc button');
  if ((await tocButtons.count()) >= 2) {
    await expect(tocButtons.first()).toHaveAttribute('aria-current', 'location');
    const tocBox = await tocButtons.first().boundingBox();
    expect(tocBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await tocButtons.nth(1).click();
    await expect(tocButtons.nth(1)).toHaveAttribute('aria-current', 'location');
  }
  if (PHASE && isMobile) {
    await page.screenshot({ path: `${DIR}/n6-place-${PHASE}-light.png`, fullPage: false });
  }

  // N7: 앱 불편 메모 창에 중복 '닫기'가 없고 머리말 '닫기' 1개만 있음
  await openMore(page, '앱 불편 메모');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: '닫기', exact: true })).toHaveCount(1);
  if (PHASE && isMobile) {
    await page.screenshot({ path: `${DIR}/n7-feedback-${PHASE}-light.png`, fullPage: false });
  }
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(dialog).toBeHidden();

  // 어두운 모드 캡처(모바일 캡처 실행 시)
  if (PHASE && isMobile) {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.getByRole('button', { name: '오늘', exact: true }).click();
    await page.screenshot({ path: `${DIR}/n10-nav-${PHASE}-dark.png`, fullPage: false });

    await ensureDayView(page);
    await page.locator('.timeline-stop .menu-toggle').first().click();
    await expect(panel).toBeVisible();
    await page.screenshot({ path: `${DIR}/n7-sheet-${PHASE}-dark.png`, fullPage: false });
    await panel.getByRole('button', { name: '취소', exact: true }).click();

    await page.getByRole('button', { name: '가이드', exact: true }).click();
    await page.locator('.guide-place-row button').first().click();
    await expect(page.locator('.guide-detail')).toBeVisible();
    await page.screenshot({ path: `${DIR}/n6-place-${PHASE}-dark.png`, fullPage: false });

    await openMore(page, '앱 불편 메모');
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `${DIR}/n7-feedback-${PHASE}-dark.png`, fullPage: false });
  }
});
