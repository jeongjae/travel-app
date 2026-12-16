import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { openMore } from './helpers/nav';

const capture = process.env.HIG_CAPTURE;

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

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

test('U15 화면 캡처', async ({ page }) => {
  test.skip(!capture, '캡처할 때만 돈다');
  await page.goto(`/?workspace=content&review=u15-cap-${test.info().project.name}`);
  await expect(page.getByRole('button', { name: '새 여행', exact: true })).toBeVisible();
  await shot(page, 'start');

  if (capture !== 'u15-before') {
    await page.getByRole('button', { name: '새 여행', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'start-sheet');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
  }

  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'ai-brief');
  await page.getByRole('button', { name: '닫기', exact: true }).click();

  if (capture === 'u15-before') {
    await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
    await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
    await openMore(page, 'AI로 일정 고치기');
    await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'ai-paste');
  } else {
    await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, 'ai-paste');
  }
});

test('U15 AI 1→3단계 재진입·새 여행 2선택·더보기 정리·칩 줄바꿈·고치기 통일', async ({ page }) => {
  test.skip(!!capture, '캡처 모드 제외');
  const workspace = `u15-verify-${test.info().project.name}`;
  await page.goto(`/?workspace=${workspace}`);

  // A5: 시작 화면·여행 목록에는 `AI로 일정 고치기`가 없다
  await expect(page.getByRole('button', { name: 'AI로 일정 고치기', exact: true })).toHaveCount(0);

  // S6: 새 여행 → 직접 만들기 / AI로 계획 만들기 2선택
  await page.getByRole('button', { name: '새 여행', exact: true }).click();
  const choiceDialog = page.getByRole('dialog');
  await expect(choiceDialog.getByRole('button', { name: /^직접 만들기/ })).toBeVisible();
  await expect(choiceDialog.getByRole('button', { name: /^AI로 계획 만들기/ })).toBeVisible();
  await choiceDialog.getByRole('button', { name: /^직접 만들기/ }).click();
  await expect(page.getByRole('heading', { name: '새 여행 만들기', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '닫기', exact: true }).click();

  // A1 · A2 · A4: AI로 계획 만들기 단계형 흐름
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  const aiDialog = page.getByRole('dialog');
  await expect(aiDialog.getByRole('button', { name: /1\s*요청서/ })).toHaveAttribute('aria-current', 'step');
  await expect(aiDialog.getByRole('button', { name: '요청서 복사', exact: true })).toBeVisible();

  // A2: 목적지 가이드는 접혀 있고, 양식 안내문/초안 지우기는 ⋯ 안에 있다
  await expect(aiDialog.getByText('선택: 목적지 가이드 받기')).toBeVisible();
  await expect(aiDialog.getByRole('button', { name: '양식 안내문만 복사', exact: true })).toHaveCount(0);
  await aiDialog.getByRole('button', { name: '요청서 추가 도구', exact: true }).click();
  await expect(
    aiDialog.locator('.action-menu-panel').getByRole('button', { name: '양식 안내문만 복사', exact: true }),
  ).toBeVisible();
  await expect(
    aiDialog.locator('.action-menu-panel').getByRole('button', { name: '준비 초안 지우기', exact: true }),
  ).toBeVisible();
  await aiDialog.getByRole('button', { name: '요청서 추가 도구', exact: true }).click();

  // A4: preset-strip flexWrap === 'wrap'
  const flexWrap = await aiDialog.locator('.preset-strip').evaluate((el) => getComputedStyle(el).flexWrap);
  expect(flexWrap).toBe('wrap');

  // 1단계 요청서 복사 → 2단계 챗봇 안내로 이동
  await aiDialog.getByLabel('여행지 (여러 곳은 쉼표로)').fill('도쿄');
  await aiDialog.getByLabel('시작 날짜').fill('2026-11-10');
  await aiDialog.getByLabel('종료 날짜').fill('2026-11-12');
  await aiDialog.getByRole('button', { name: '요청서 복사', exact: true }).click();
  await expect(aiDialog.getByRole('button', { name: /2\s*챗봇/ })).toHaveAttribute('aria-current', 'step');
  await expect(aiDialog.getByText(/챗봇에 붙여 넣고 답을 복사해 오세요/)).toBeVisible();

  // 창을 닫고 다시 열면 3단계(결과 붙여넣기)로 재진입
  await aiDialog.getByRole('button', { name: '닫기', exact: true }).click();
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /3\s*결과 붙여넣기/ })).toHaveAttribute(
    'aria-current',
    'step',
  );
  await expect(page.getByRole('dialog').getByLabel('붙여 넣은 글')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

  // 단독 AI 결과 붙여넣기 링크도 3단계로 바로 연다
  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /3\s*결과 붙여넣기/ })).toHaveAttribute(
    'aria-current',
    'step',
  );
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();

  // 샘플 여행에서 더보기 > AI로 일정 고치기 진입점 확인
  await page.getByRole('button', { name: '체험용 여행 둘러보기', exact: true }).click();
  await page.getByRole('button', { name: '가상 산책 여행 A · 3일', exact: true }).click();
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  await expect(
    page
      .getByRole('navigation', { name: '더보기 메뉴' })
      .getByRole('button', { name: 'AI로 일정 고치기', exact: true }),
  ).toBeVisible();
});
