import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openMore, openStorage, openTripMenu } from './helpers/nav';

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

test('U12 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.goto(`/?workspace=content&review=u12-cap-${test.info().project.name}`);
  await expect(page.getByRole('button', { name: '새 여행', exact: true })).toBeVisible();
  await shot(page, 'start');

  if (capture === 'u12-before') {
    await page.getByRole('button', { name: '가상 여행 둘러보기', exact: true }).click();
    await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
    await page.getByRole('button', { name: '여행에 추가', exact: true }).click();
  } else {
    await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
    await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();

  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await shot(page, 'more');

  await openMore(page, '예약·할 일');
  await shot(page, 'bookings');

  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
  await shot(page, 'records');
});

test('U12 문구 정리·고급 메뉴·체험용 여행 바로 열기·토스트', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  await page.goto(`/?workspace=content&review=u12-verify-${test.info().project.name}`);

  // S1·S2: 여행 없을 때 제목·단추 순서, 비활성 AI 버튼 숨김, 파일 입력 숨김
  const start = page.locator('section.empty-start');
  await expect(start.getByRole('heading', { name: '첫 여행을 만들어 보세요', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI로 수정하기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '메모의 장소 표시 정리' })).toHaveCount(0);
  await expect(start.getByRole('button', { name: '백업 파일로 복원', exact: true })).toBeVisible();
  await expect(start.getByLabel('고급: 여행 파일 가져오기')).toBeAttached();

  // S3: 체험용 여행 바로 추가 및 상단 '체험용' 배지
  await start.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 산책 여행 A', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('.journey-topbar').getByText('체험용', { exact: true })).toBeVisible();

  // 더보기 > 고급 접힘 확인 및 가져오기 기록·계획 버전·AI 시험 도구 열기
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  const advanced = page.locator('details.more-advanced');
  await expect(advanced).not.toHaveAttribute('open', '');
  await expect(advanced.locator('summary')).toHaveText('고급');

  await openMore(page, '가져오기 기록');
  await expect(page.getByRole('heading', { name: '가져오기 기록', exact: true })).toBeVisible();
  await openMore(page, '계획 버전');
  await expect(page.getByRole('heading', { name: '계획 버전', exact: true })).toBeVisible();
  await openMore(page, 'AI 시험 도구');
  await expect(page.getByRole('button', { name: '모의 변경안 만들기', exact: true })).toBeVisible();

  // R2: 예약 카드 한국어 배지와 자세히 접기
  await openMore(page, '예약·할 일');
  await expect(page.locator('.status-badge').first()).toHaveText('확인 필요');
  await expect(page.getByText('원천 표기:', { exact: false })).toBeHidden();

  // R4: 회화 언어 표시
  await openMore(page, '회화');
  await expect(page.getByRole('heading', { name: '회화', exact: true })).toBeVisible();

  // F2~F5: 기록/회고 문구 정리
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '기록', exact: true }).click();
  await expect(page.getByRole('heading', { name: '기록', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '회고', exact: true }).click();
  await expect(page.getByText('보기 전용', { exact: true })).toBeVisible();
  await expect(page.getByLabel('회고 계획 버전')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '변경 이유·근거' })).toHaveCount(0);

  // B1: 백업·복원 안내 문구
  await openStorage(page);
  await expect(
    page.getByText('이 기기에는 이미 여행이 있어 새 탭에서 따로 복원합니다(지금 여행은 그대로).'),
  ).toBeVisible();

  // 여행 메뉴에서 고급 항목이 빠졌는지 확인
  await openTripMenu(page);
  await expect(page.locator('.journey-library').getByRole('button', { name: '체험용 여행 둘러보기' })).toHaveCount(0);
});
