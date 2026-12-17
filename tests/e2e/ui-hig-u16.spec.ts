import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { dayMenu, openTripMenu } from './helpers/nav';

test.use({ timezoneId: 'Asia/Seoul' });

async function createTrip(page: Page, name: string, zone = 'Asia/Tokyo') {
  await openTripMenu(page);
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^직접 만들기/ })
    .click();
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('현지 시간대', { exact: true }).selectOption(zone);
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

async function addActivity(page: Page, title: string, clock?: string) {
  await dayMenu(page, '활동 추가');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByLabel('활동 제목').fill(title);
  if (clock) {
    await page.getByLabel('시각 (선택)', { exact: true }).fill(clock);
  }
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
}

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

test('U16 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.clock.setFixedTime(new Date('2026-11-01T05:30:00Z'));
  await page.goto(`/?workspace=content&review=u16-cap-${test.info().project.name}`);
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot(page, 'today-backup');

  await page.evaluate(() => window.scrollTo(0, 0));
  const stop = page.locator('article.timeline-stop').first();
  await stop.getByRole('button', { name: '방문 기록', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'visit-modal');
});

test('U16 방문 기록 한 번 저장·시각 기본값·여행 중 백업 알림', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  const review = `u16-verify-${test.info().project.name}`;
  await page.clock.setFixedTime(new Date('2026-11-01T05:30:00Z'));
  await page.goto(`/?workspace=content&review=${review}`);
  // 9일 전 백업 기록을 기기 설정값으로 넣는다.
  await page.evaluate((name) => {
    localStorage.setItem(`travel-app:last-backup:${name}`, '2026-10-23T05:30:00.000Z');
  }, review);

  // 시간대 미확인(체험용) 여행: 방문 기록 모달이 열리고 지금 시각이 기본값이며 한 번 누르면 저장된다.
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  // B2: 여행 기간 중 백업이 7일을 넘었으면 오늘 화면 아래에 한 줄 알림이 뜨고 백업·복원으로 이동한다.
  await expect(page.getByRole('button', { name: '백업한 지 9일 · 백업하기', exact: true })).toBeVisible();

  const stop = page.locator('article.timeline-stop').first();
  const title = await stop.locator('h3').innerText();
  await stop.getByRole('button', { name: '방문 기록', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: `방문 기록 · ${title}`, exact: true })).toBeVisible();
  await expect(dialog.getByLabel('실행 결과')).toHaveValue('visited');
  await expect(dialog.getByLabel('실행 결과').locator('option')).toHaveText(['방문', '건너뜀']);
  await expect(dialog.getByLabel('시각 (선택)', { exact: true })).toHaveValue('14:30');
  await expect(dialog.getByLabel('종료 시각 (선택)', { exact: true })).toHaveValue('');
  // T3: 시작 시각이 채워져 있으므로 안내 문구가 숨겨진다.
  await expect(dialog.getByText('종료 시각은 시각을 먼저 입력하면 정할 수 있습니다.')).toHaveCount(0);
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();

  // 시간대가 확인된 여행에서는 기존 U6 한 번 누르기 바로 저장도 그대로 동작한다.
  await page.goto(`/?workspace=content&review=${review}-confirmed`);
  await createTrip(page, '확인 여행');
  await addActivity(page, '아침 산책', '09:00');
  await page
    .locator('article.timeline-stop', { hasText: '아침 산책' })
    .getByRole('button', { name: '방문 기록', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: '아침 산책 방문을' })).toBeVisible();
});
