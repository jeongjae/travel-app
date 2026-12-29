import { expect, test } from '@playwright/test';

const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;

test('U23 오늘에서 할 일로 연 준비는 ‹ 오늘과 오늘 탭을 유지하고, 회화와 가이드를 분리한다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-19T03:00:00Z'));
  await page.goto(space('u23-prep'));
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByText('체험용 여행을 열었습니다.')).toBeVisible();
  await expect(page.locator('.journey-topbar .trip-switch')).toBeVisible();

  // G2-03: 오늘 화면의 `할 일 1개 남음`으로 준비에 들어가면 하단 탭은 `오늘`, 뒤로 링크는 `‹ 오늘`이다.
  await page.getByRole('button', { name: '할 일 1개 남음', exact: true }).click();
  await expect(page.getByRole('heading', { name: '준비', exact: true, level: 2 })).toBeVisible();
  const nav = page.getByRole('navigation', { name: '주요 메뉴' });
  await expect(nav.getByRole('button', { name: '오늘', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: '‹ 오늘', exact: true })).toBeVisible();

  // G2-08: `회화`와 `가이드` 섹션이 나뉘고 가이드 접기 제목은 `참고 가이드`다.
  const headings = await page.locator('.prep-section-block h3').allInnerTexts();
  expect(headings).toContain('회화');
  expect(headings).toContain('가이드');
  const guideSection = page.locator('section.prep-section-block', {
    has: page.getByRole('heading', { name: '가이드', exact: true }),
  });
  await expect(guideSection.getByRole('button', { name: '여행 가이드 작성', exact: true })).toBeVisible();
  await expect(guideSection.locator('.source-inspection summary')).toHaveText('참고 가이드');

  // ‹ 오늘을 누르면 오늘 화면으로 돌아간다.
  await page.getByRole('button', { name: '‹ 오늘', exact: true }).click();
  await expect(page.getByRole('button', { name: '할 일 1개 남음', exact: true })).toBeVisible();

  // 더보기 > 준비로 열면 기존처럼 `‹ 더보기`와 더보기 탭을 유지한다.
  await nav.getByRole('button', { name: '더보기', exact: true }).click();
  await page
    .getByRole('navigation', { name: '더보기 메뉴' })
    .getByRole('button', { name: '준비', exact: true })
    .click();
  await expect(nav.getByRole('button', { name: '더보기', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: '‹ 더보기', exact: true })).toBeVisible();
});

test('U24 390px 배지 분리(G3-08), 195px 리플로우(G3-06), 44px 터치 영역(G1-13)을 지킨다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-10-31T03:00:00Z'));
  await page.goto(space('u24-layout'));
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByText('체험용 여행을 열었습니다.')).toBeVisible();
  await expect(page.locator('.journey-topbar .trip-switch')).toBeVisible();

  // G3-08: 390px에서 체험용·검토 공간 배지가 여행 이름 아래로 내려와 이름 칸이 넓고 넘침이 없다.
  const topMetrics = await page.evaluate(() => {
    const loc = document.querySelector('.journey-location')!.getBoundingClientRect();
    const swEl = document.querySelector('.journey-topbar .trip-switch')!;
    const sw = swEl.getBoundingClientRect();
    const badges = [...document.querySelectorAll('.journey-topbar .review-badge')].map((el) =>
      el.getBoundingClientRect(),
    );
    return {
      locW: loc.width,
      switchW: sw.width,
      switchClipped: swEl.scrollWidth > swEl.clientWidth + 1,
      switchBottom: sw.bottom,
      badgesTopMin: Math.min(...badges.map((b) => b.top)),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
  expect(topMetrics.overflow).toBe(false);
  expect(topMetrics.locW).toBeGreaterThanOrEqual(230);
  expect(topMetrics.switchClipped).toBe(false);
  // N1: 체험용 표시는 여행 이름과 같은 줄에 둔다.
  expect(topMetrics.badgesTopMin).toBeLessThan(topMetrics.switchBottom);

  // G1-13: travel-app 링크, 날짜 메뉴 단추 모두 44px 이상이다.
  const brandBox = (await page.locator('.journey-topbar .brand').boundingBox())!;
  expect(brandBox.height).toBeGreaterThanOrEqual(44);
  const dayMenuBox = (await page.getByRole('button', { name: '이 날 메뉴', exact: true }).boundingBox())!;
  expect(dayMenuBox.width).toBeGreaterThanOrEqual(44);
  expect(dayMenuBox.height).toBeGreaterThanOrEqual(44);

  // G3-06: 195px(200% 확대)에서 여행 이름 칸이 쪼그라들지 않고 하단 탭이 두 줄로 깨지지 않는다.
  await page.setViewportSize({ width: 195, height: 422 });
  const reflow = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    switchW: document.querySelector('.journey-topbar .trip-switch')!.getBoundingClientRect().width,
    tabs: [...document.querySelectorAll('.journey-bottomnav button')].map((b) => ({
      w: b.getBoundingClientRect().width,
      labelLines: b.querySelector('span')!.getClientRects().length,
    })),
  }));
  expect(reflow.overflow).toBe(false);
  expect(reflow.switchW).toBeGreaterThanOrEqual(140);
  for (const tab of reflow.tabs) {
    expect(tab.w).toBeGreaterThanOrEqual(44);
    expect(tab.labelLines).toBe(1);
  }
});
