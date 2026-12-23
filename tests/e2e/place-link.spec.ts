import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, ensureDayView, openTripMenu } from './helpers/nav';

/** 일정 ↔ 장소 연결과 장소의 자세한 정보 링크. 가상 값만 쓴다. */
const capture = process.env.PLACE_LINK_CAPTURE;
const PLACE = '가상 등대';
const TITLE = '가상 등대 산책';
const OTHER = '가상 아침 식사';

async function shot(page: Page, name: string) {
  if (capture) {
    await mkdir(resolve(capture), { recursive: true });
    await page.screenshot({ path: resolve(capture, `${name}-${test.info().project.name}.png`), fullPage: true });
  }
}

async function addActivity(page: Page, title: string) {
  await dayMenu(page, '활동 추가');
  await page.getByLabel('활동 제목').fill(title);
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const card = (page: Page, title: string) =>
  page.locator('.timeline-stop').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('일정에서 장소를 연결해 열고, 장소 화면에서 AI 검색·저장 링크·일정으로 이동한다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/?workspace=content&review=place-link-${test.info().project.name}`);
  await openTripMenu(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const manual = dialog.getByRole('button', { name: /^직접 만들기/ });
  await expect(manual.or(dialog.getByLabel('여행 이름')).first()).toBeVisible();
  if (await manual.count()) {
    await manual.click();
  }
  await page.getByLabel('여행 이름').fill('가상 연결 여행');
  await page.getByLabel('시작 날짜').fill('2031-05-01');
  await page.getByLabel('종료 날짜').fill('2031-05-02');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Asia/Seoul');
  await page.getByLabel('기본 지역').fill('가상 항구');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();

  await ensureDayView(page);
  await addActivity(page, TITLE);
  await addActivity(page, OTHER);

  // 새 장소를 만들면서 연결한다.
  await card(page, TITLE)
    .getByRole('button', { name: `${TITLE} 장소 연결`, exact: true })
    .click();
  await page.getByLabel('새 장소 이름').fill(PLACE);
  await shot(page, '1-dialog');
  await page.getByRole('dialog').getByRole('button', { name: '장소 연결', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const chip = card(page, TITLE).getByRole('button', { name: `장소 안내 · ${PLACE}`, exact: true });
  await expect(chip).toBeVisible();

  // 제목에 장소 이름이 있으면 그 장소를 먼저 고른다.
  await addActivity(page, `${PLACE} 야경`);
  await expect(card(page, `${PLACE} 야경`).getByText(`+ ‘${PLACE}’ 장소 연결`)).toBeVisible();
  await card(page, `${PLACE} 야경`)
    .getByRole('button', { name: `${PLACE} 야경 장소 연결` })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: '장소 연결', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot(page, '2-schedule');

  await chip.click();
  const search = page.getByRole('link', { name: 'AI 검색으로 자세히 보기' });
  const url = new URL((await search.getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe('https://www.google.com/search');
  expect(url.searchParams.get('udm')).toBe('50');
  expect(url.searchParams.get('q')).toBe(`${PLACE} 가상 항구`);

  await page.getByRole('button', { name: '링크 저장', exact: true }).click();
  await page.getByLabel('참고 링크 (선택)').fill('https://example.com/lighthouse');
  await page.getByRole('button', { name: '기본정보 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '저장한 링크 보기' })).toHaveAttribute(
    'href',
    'https://example.com/lighthouse',
  );
  const rows = page.getByRole('region', { name: '이 장소의 일정' }).getByRole('button');
  await expect(rows).toHaveCount(2);
  await shot(page, '3-place');
  expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
  await rows.first().click();
  await expect(card(page, TITLE)).toBeVisible();
  expect(errors).toEqual([]);
});
