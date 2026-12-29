import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { dayMenu, ensureDayView, openTripMenu } from './helpers/nav';
import { importTrip } from './helpers/trip';
import { pilotTrip } from '../fixtures/pilot';

/** U9: 장소 화면의 읽기 순서와, 일정에서 장소를 열고 돌아올 때의 날짜·위치·포커스. 가상 값만 쓴다. */
const capture = process.env.U9_CAPTURE;
const TRIP = '가상 U9 여행';
const REGION = '가상 항구 동네';
const PLACE = '가상 등대 전망대';
const SUMMARY = '가상 방문 요약: 해 질 무렵에 들르면 좋다';
const BODY = '가상 본문: 계단을 천천히 오른다';
const FIRST = '가상 활동 1';
const LAST = '가상 활동 8';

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
    expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

async function shot(page: Page, name: string) {
  if (!capture) {
    return;
  }
  const dir = resolve('docs/design/u9');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: resolve(dir, `${capture}-${name}-${test.info().project.name}.png`) });
}

const mainTab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name, exact: true });

const days = (page: Page) => page.getByRole('navigation', { name: '날짜별 일정' }).getByRole('button');

async function addActivity(page: Page, title: string, place?: string, time?: string) {
  await dayMenu(page, '활동 추가');
  if (place) {
    await page.getByLabel('연결할 장소').selectOption({ label: place });
  }
  await page.getByLabel('활동 제목').fill(title);
  if (time) {
    await page.getByLabel('시각 (선택)', { exact: true }).fill(time);
  }
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.timeline-stop').getByRole('heading', { name: title, exact: true })).toBeVisible();
}

/** 여행·장소를 만들고 둘째 날에 긴 일정을 채운다. 첫 활동과 마지막 활동이 같은 장소에 연결된다. */
async function start(page: Page, review: string, firstTime?: string) {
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

  await mainTab(page, '가이드').click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '지역 작성', exact: true }).click();
  await page.getByLabel('지역 이름').fill(REGION);
  await page.getByRole('button', { name: '지역 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: REGION, exact: true, level: 2 })).toBeVisible();
  await mainTab(page, '가이드').click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  await page.getByLabel('장소 이름').fill(PLACE);
  await page.getByLabel('한 줄 요약').fill(SUMMARY);
  await page.getByLabel(REGION, { exact: true }).check();
  await page.getByLabel('왜 가는가 (필수)').fill(`## 가상 오르는 길\n\n${BODY}`);
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: PLACE, exact: true, level: 2 })).toBeVisible();

  await ensureDayView(page);
  await days(page).nth(1).click();
  await addActivity(page, FIRST, PLACE, firstTime);
  for (let index = 2; index <= 7; index += 1) {
    await addActivity(page, `가상 활동 ${index}`);
  }
  await addActivity(page, LAST, PLACE);
}

const activity = (page: Page, title: string) =>
  page.locator('.timeline-stop').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

const placeButton = (page: Page, title: string) =>
  activity(page, title).getByRole('button', { name: `장소 안내 · ${PLACE}`, exact: true });

const topOf = (locator: Locator) => locator.evaluate((element) => element.getBoundingClientRect().top);

/** 주어진 순서대로 화면 위에서 아래로 보이는지 확인한다. */
async function expectTopDown(parts: Locator[]) {
  const tops: number[] = [];
  for (const part of parts) {
    await expect(part).toBeVisible();
    tops.push(await topOf(part));
  }
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
}

/** 수정 전후에 같은 조작으로 찍는다(`U9_CAPTURE=before|after`). */
test('U9 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await start(page, 'u9-capture');
  await placeButton(page, LAST).scrollIntoViewIfNeeded();
  await shot(page, 'today');
  await placeButton(page, LAST).click();
  await expect(page.getByRole('heading', { name: PLACE, exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText(BODY)).toBeVisible();
  await shot(page, 'place');
  await page.getByRole('button', { name: '‹ 일정', exact: true }).click();
  await expect(page.getByRole('heading', { name: LAST, exact: true })).toBeAttached();
  await shot(page, 'return');
});

test('장소 화면은 이름·요약·목차·본문 순이고 편집은 메뉴에 모인다', async ({ page }) => {
  await start(page, 'u9-order');
  await placeButton(page, FIRST).click();
  const guide = page.locator('.guide-detail');
  await expectTopDown([
    guide.getByRole('heading', { name: PLACE, exact: true, level: 2 }),
    guide.getByText(SUMMARY, { exact: true }),
    guide.getByRole('navigation', { name: '본문 목차' }),
    guide.getByText(BODY, { exact: true }),
  ]);
  await expect(guide.getByRole('button', { name: /편집|수정/ })).toHaveCount(1);
});

test('대표 사진이 있는 장소는 요약·회화·목차 뒤, 본문 앞에 사진을 둔다', async ({ page }) => {
  const dataset = await pilotTrip();
  for (const content of dataset.contents) {
    if (content.kind === 'place' && content.entityId === 'shared-source-slug') {
      content.payload.assetRefs = [{ assetId: 'asset-image', role: 'inline' }];
    }
    // 본문에 이미 든 사진은 대표 사진으로 다시 그리지 않으므로 본문에서 뺀다.
    if (content.kind === 'guide') {
      for (const section of content.payload.sections) {
        section.bodyMd = section.bodyMd.replace('![표본](asset://asset-image)', '');
        section.assetRefs = [];
      }
    }
  }
  await importTrip(page, { dataset });
  await mainTab(page, '가이드').click();
  await page.getByRole('button', { name: '가상 장소 1', exact: true }).click();

  const guide = page.locator('.guide-detail');
  await expect(guide.locator('.guide-hero img')).toBeVisible();
  await shot(page, 'place-photo');
  await expectTopDown([
    guide.getByRole('heading', { name: '가상 장소 1', exact: true, level: 2 }),
    guide.getByText('실제 장소가 아닌 가상 표본', { exact: true }),
    guide.getByText('이 장소에서 쓸 회화', { exact: true }),
    guide.getByRole('navigation', { name: '본문 목차' }),
    guide.locator('.guide-hero'),
    guide.getByText('가상 본문.', { exact: false }),
  ]);
});

test('긴 일정의 아래 활동에서 장소를 열고 돌아오면 같은 날짜·위치·포커스다', async ({ page }) => {
  await start(page, 'u9-return');
  // 아래 활동까지 스크롤이 생기는 낮은 화면에서 확인한다.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 600 });
  const button = placeButton(page, LAST);
  await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const before = await topOf(button);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await button.click();
  await expect(page.getByRole('heading', { name: PLACE, exact: true, level: 2 })).toBeVisible();
  await expect(mainTab(page, '일정')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '‹ 일정', exact: true }).click();
  await expect(days(page).nth(1)).toHaveAttribute('aria-current', 'date');
  await expect(button).toBeFocused();
  await expect(button).toBeInViewport();
  await expect.poll(async () => Math.abs((await topOf(button)) - before)).toBeLessThan(4);
});

test('지금·다음의 장소 안내도 원래 단추로 돌아오고, 가이드 탭 경로는 목록으로 간다', async ({ page }) => {
  // 지금·다음 카드는 여행 날짜 당일의 시각 있는 활동에만 나온다. 첫 활동은 09:00이다.
  await page.clock.setFixedTime(new Date('2031-05-02T08:00:00+09:00'));
  await start(page, 'u9-paths', '09:00');
  const next = page
    .getByRole('region', { name: '지금·다음 일정' })
    .getByRole('button', { name: '장소 안내', exact: true });
  await next.click();
  // 오늘에서 연 장소 화면은 오늘 탭에 머문 것으로 보이고, 뒤로 이름도 오늘이다.
  await expect(mainTab(page, '오늘')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '‹ 오늘', exact: true }).click();
  await expect(next).toBeFocused();
  await expect(days(page).nth(1)).toHaveAttribute('aria-current', 'date');

  await mainTab(page, '가이드').click();
  await page.getByRole('button', { name: PLACE, exact: true }).click();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  await expect(page.getByLabel('이름·지역 검색')).toBeVisible();
});
