import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, ensureDayView, menuAction, openTripMenu } from './helpers/nav';

/** 일정 ↔ 장소 연결과 장소의 자세한 정보 링크. 가상 값만 쓴다. */
const capture = process.env.PLACE_LINK_CAPTURE;
const PLACE = '가상 등대';
const TITLE = '가상 등대 산책';
const OTHER = '가상 아침 식사';
const SHOW = '가상 변검 공연';
const DINNER = '가상 저녁 식사';

async function shot(page: Page, name: string) {
  if (capture) {
    await mkdir(resolve(capture), { recursive: true });
    await page.screenshot({ path: resolve(capture, `${name}-${test.info().project.name}.png`), fullPage: true });
  }
}

async function addActivity(page: Page, title: string, summary = '') {
  await dayMenu(page, '활동 추가');
  await page.getByLabel('활동 제목').fill(title);
  if (summary) {
    await page.getByLabel('설명 (선택)').fill(summary);
  }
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

  // 장소가 아직 없으면 카드에 단추를 늘리지 않고 ⋯ 메뉴에서 만든다.
  await expect(card(page, OTHER).locator('.place-chip')).toHaveCount(0);
  await menuAction(card(page, TITLE), '장소 연결');
  await page.getByLabel('새 장소 이름').fill(PLACE);
  await shot(page, '1-dialog');
  await page.getByRole('dialog').getByRole('button', { name: '장소 연결', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const chip = card(page, TITLE).getByRole('button', { name: `장소 안내 · ${PLACE}`, exact: true });
  await expect(chip).toBeVisible();

  // 설명에 장소 이름이 적힌 일정은 누르지 않아도 이어진다.
  await addActivity(page, SHOW, `${PLACE}에서 진행한다`);
  const auto = card(page, SHOW).getByRole('button', { name: `장소 안내 · ${PLACE}`, exact: true });
  await expect(auto).toBeVisible();

  // 그곳이 아닐 수 있으면 묻는다.
  await addActivity(page, DINNER, `${PLACE} 근처 식당`);
  await expect(card(page, DINNER).getByRole('button', { name: `${DINNER} 장소 확인` })).toContainText(PLACE);
  await shot(page, '2-schedule');

  // 자동 연결을 지우면 다시 잇지 않는다.
  await menuAction(card(page, SHOW), '일정 수정');
  await page.getByLabel('연결할 장소').selectOption('');
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await ensureDayView(page);
  await expect(card(page, SHOW).getByRole('button', { name: `${SHOW} 장소 확인` })).toHaveCount(0);
  await expect(auto).toHaveCount(0);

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
  await expect(rows).toHaveCount(1);
  await shot(page, '3-place');
  expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
  await rows.first().click();
  await expect(card(page, TITLE)).toBeVisible();
  expect(errors).toEqual([]);
});
