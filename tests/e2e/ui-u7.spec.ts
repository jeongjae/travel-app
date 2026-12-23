import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, menuAction, openTripMenu, openUnplannedRecord } from './helpers/nav';

const before = process.env.UI_U7_BEFORE === '1';
const first = '2031-12-31';
const stop = (page: Page, title: string) =>
  page.locator('article.timeline-stop').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
async function shot(page: Page, name: string) {
  if (process.env.UI_U7_SHOTS !== '1') {
    return;
  }
  const dir = resolve('docs/design/u7');
  await mkdir(dir, { recursive: true });
  await page.screenshot({
    path: resolve(dir, `${before ? 'before' : 'after'}-${name}-${test.info().project.name}.png`),
  });
}
async function saveRecord(page: Page) {
  const dateField = page.getByLabel('날짜', { exact: true });
  if (!(await dateField.isVisible())) {
    await page.getByRole('dialog').getByText('자세히', { exact: true }).click();
  }
  await dateField.fill(first);
  await page.getByLabel('시각 (선택)', { exact: true }).fill('10:00');
  await page.getByLabel('종료 시각 (선택)').fill('11:20');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}

test('U7 종료한 여행: 요약, 활동별 실제·기록 없음·복수 기록, 계획 밖과 과거 비교', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.clock.setFixedTime(new Date('2031-12-31T01:00:00Z'));
  await page.goto(`/?workspace=content&review=u7-${test.info().project.name}`);
  await expect(page).toHaveTitle(/travel|여행/i);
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
  await page.getByLabel('여행 이름').fill('가상 U7 회고 여행');
  await page.getByLabel('시작 날짜').fill(first);
  await page.getByLabel('종료 날짜').fill('2032-01-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Seoul');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 U7 회고 여행', exact: true })).toBeVisible();
  for (const title of ['가상 미술관', '가상 강변', '가상 재방문']) {
    await dayMenu(page, '활동 추가');
    await page.getByLabel('활동 제목').fill(title);
    await page.getByLabel('시각 (선택)', { exact: true }).fill('09:00');
    await page.getByLabel('종료 시각 (선택)').fill('10:00');
    await page.getByLabel('설명 (선택)').fill('가상 여행의 첫 줄 설명\n둘째 줄');
    await page.getByRole('button', { name: '계획 저장', exact: true }).click();
    await expect(stop(page, title)).toBeVisible();
  }
  for (const title of ['가상 미술관', '가상 재방문']) {
    await stop(page, title).getByRole('button', { name: '방문 기록', exact: true }).click();
    await expect(stop(page, title).locator('.record-badge-pill')).toBeVisible();
  }
  await menuAction(stop(page, '가상 재방문'), '건너뜀 기록');
  await saveRecord(page);
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
  const museum = page
    .locator('article.record-row')
    .filter({ has: page.getByRole('heading', { name: '가상 미술관', exact: true }) });
  await museum.getByRole('button', { name: '고치기', exact: true }).click();
  await saveRecord(page);
  await openUnplannedRecord(page);
  await page.getByLabel('활동 이름').fill('가상 골목 카페');
  await saveRecord(page);
  await shot(page, 'records');
  if (!before) {
    await expect(museum).toContainText('10:00~11:20');
    await museum.locator('.correction-fold summary').click();
    await expect(museum.locator('.correction-fold')).toContainText('10:00~11:20');
  }
  await page.clock.setFixedTime(new Date('2032-01-05T01:00:00Z'));
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  const retro = page.getByRole('region', { name: '날짜별 회고' });
  await retro.getByLabel('회고 날짜').selectOption(first);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'first');
  if (!before) {
    await expect(retro.getByLabel('회고 날짜').locator('option:checked')).toHaveText('12월 31일 (수) · 1일차');
    await expect(retro.locator('.retro-summary')).toHaveText('방문 2 · 건너뜀 1 · 예정 외 1 · 기록 없음 1');
    for (const locator of [retro.locator('.retro-summary'), retro.locator('.retro-activity').first()]) {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + Math.min(box!.height, 60)).toBeLessThan(page.viewportSize()!.height);
    }
    const row = (title: string) =>
      retro
        .locator('.retro-activity')
        .filter({ has: page.getByRole('heading', { name: title, exact: true, level: 3 }) });
    await expect(row('가상 미술관')).toContainText('방문 · 10:00~11:20');
    await expect(row('가상 강변')).toContainText('기록 없음');
    await expect(row('가상 재방문').locator('.retro-activity-actual article')).toHaveCount(2);
    await expect(retro.getByRole('heading', { name: '계획 밖 기록', exact: true })).toBeVisible();
    await expect(retro.locator('.retro-actual')).toContainText('가상 골목 카페');
    await expect(retro.locator('.retro-full-plan')).not.toHaveAttribute('open', '');
    await retro.locator('.retro-count-details summary').click();
    await expect(retro.locator('.retro-count-details')).toContainText('대표 기록 4건');
    await expect(retro.locator('.retro-count-details')).toContainText('정정됨 1');
    await retro.locator('.retro-count-details summary').click();
    expect(
      await retro
        .locator('.retro-activity')
        .first()
        .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length),
    ).toBe(test.info().project.name === 'mobile' ? 1 : 2);
  }
  await (before ? retro.locator('.retro-actual') : retro.locator('.retro-activities')).scrollIntoViewIfNeeded();
  await shot(page, 'activities');
  for (const [title, name] of [
    ['가상 미술관', 'visited'],
    ['가상 강변', 'missing'],
    ['가상 재방문', 'two-records'],
  ]) {
    const target = before
      ? title === '가상 강변'
        ? retro.locator('.retro-columns li').filter({ hasText: title }).first()
        : retro
            .locator('.retro-actual article')
            .filter({ has: page.getByRole('heading', { name: title, exact: true }) })
            .first()
      : retro
          .locator('.retro-activity')
          .filter({ has: page.getByRole('heading', { name: title, exact: true, level: 3 }) });
    await target.scrollIntoViewIfNeeded();
    await shot(page, name);
  }
  await retro.locator('.retro-actual').scrollIntoViewIfNeeded();
  await shot(page, 'outside');
  const versions = retro.getByLabel('회고 계획 버전');
  await versions.selectOption((await versions.locator('option').nth(1).getAttribute('value')) as string);
  if (!before) {
    await expect(retro.locator('.retro-full-plan')).toHaveAttribute('open', '');
  }
  await retro.getByRole('article', { name: /^과거 계획/ }).scrollIntoViewIfNeeded();
  await shot(page, 'past-plan');
  expect(await page.locator('body').evaluate((body) => body.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
