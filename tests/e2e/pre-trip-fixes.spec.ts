import { test, expect, type Page } from '@playwright/test';
import { openMore, openTripMenu } from './helpers/nav';

/**
 * 여행 전 개선(U18 뒤로 가기, U19 지금·다음 카드, U29 불편 메모). 가상 여행만 쓴다.
 * 시계는 page.clock으로 2032-06-02 여행 중에 고정한다(기기 시간대 Asia/Seoul).
 */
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
test.use({ timezoneId: 'Asia/Seoul' });

const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;
const nav = (page: Page) => page.getByRole('navigation', { name: '주요 메뉴' });

/** 시간대를 정하지 않은 여행(AI 붙여넣기로 시간대 없이 만든 여행과 같은 상태)에 둘째 날 활동 둘을 넣는다. */
async function tripWithoutZone(page: Page, name: string) {
  await page.clock.setFixedTime(new Date('2032-05-20T03:00:00Z'));
  await page.goto(space(name));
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
  await page.getByLabel('여행 이름').fill('가상 무시간대 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 무시간대 여행', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '첫째 날 보기', exact: true }).click();
  await page.getByRole('navigation', { name: '날짜별 일정' }).locator('button[data-date="2032-06-02"]').click();
  for (const [title, start, end] of [
    ['가상 아침 시장', '09:00', '11:00'],
    ['가상 전망대', '15:00', '16:00'],
  ]) {
    await page.getByRole('button', { name: '+ 활동', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('활동 제목').fill(title);
    await dialog.getByLabel('시각 (선택)', { exact: true }).fill(start);
    await dialog.getByLabel('종료 시각 (선택)').fill(end);
    await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    // 바로 이어 저장하면 저장 번호가 겹칠 수 있다(G1-14).
    await page.waitForTimeout(800);
  }
  // 둘째 날 10:00(서울·도쿄 같은 시각)으로 옮겨 다시 연다.
  await page.clock.setFixedTime(new Date('2032-06-02T01:00:00Z'));
  await page.reload();
}

test('U19: 시간대 없는 여행에도 지금·다음 카드가 뜨고, 방문을 기록하면 다음 활동으로 넘어간다', async ({ page }) => {
  await tripWithoutZone(page, 'pre-u19');
  const card = page.getByRole('region', { name: '지금·다음 일정' });
  await expect(card).toContainText('가상 아침 시장');
  await card.getByRole('button', { name: '방문 기록', exact: true }).click();
  // 8칸 기록 창 대신 기기 시각으로 바로 저장한다.
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByText('가상 아침 시장 방문을 기기 시각 10:00에 기록했습니다.', { exact: false })).toBeVisible();
  await expect(card).toContainText('가상 전망대');
  // 이미 기록한 활동의 타임라인 행에는 방문 기록 단추가 다시 나오지 않고, 현재 다음 일정은 지금·다음 카드에서 기록한다.
  await expect(
    page.locator('article.timeline-stop', { hasText: '가상 아침 시장' }).getByRole('button', {
      name: '방문 기록',
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(card.getByRole('button', { name: '방문 기록', exact: true })).toHaveCount(1);
});

test('U18: 브라우저 뒤로 가기는 앱 안에서 한 단계씩 돌아가고, 맨 처음 화면에서는 앱 밖으로 나간다', async ({
  page,
}) => {
  await page.goto('/?workspace=content&review=blank-start');
  const appUrl = space('pre-u18');
  await page.goto(appUrl);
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
  await page.getByLabel('여행 이름').fill('가상 뒤로 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 뒤로 여행', level: 1 })).toBeVisible();

  // 더보기 → 백업·복원 → (뒤로) 더보기 → (뒤로) 오늘
  await openMore(page, '백업·복원');
  await expect(page.getByRole('heading', { name: '백업·복원' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('navigation', { name: '더보기 메뉴' })).toBeVisible();
  expect(page.url()).toContain('review=pre-u18');
  await page.goBack();
  await expect(nav(page).getByRole('button', { name: '오늘', exact: true })).toHaveAttribute('aria-current', 'page');
  expect(page.url()).toContain('review=pre-u18');

  // 창이 열려 있으면 뒤로 가기는 창만 닫는다.
  await openMore(page, '앱 불편 메모');
  await expect(page.getByRole('dialog').filter({ hasText: '불편했던 점' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('navigation', { name: '더보기 메뉴' })).toBeVisible();

  // 더보기 → (뒤로) 오늘 → (뒤로) 앱에 들어오기 전 주소
  await page.goBack();
  await expect(nav(page).getByRole('button', { name: '오늘', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect.poll(() => page.url()).toContain('review=blank-start');
});

test('U29: 더보기에서 불편 메모를 남기고, 다시 열어도 남아 있으며 확인 뒤에만 지운다', async ({ page }) => {
  await page.goto(space('pre-u29'));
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
  await page.getByLabel('여행 이름').fill('가상 메모 여행');
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 메모 여행', level: 1 })).toBeVisible();

  await openMore(page, '앱 불편 메모');
  const sheet = page.getByRole('dialog').filter({ hasText: '불편했던 점' });
  await sheet.getByLabel('불편했던 점').fill('지도 단추가 너무 작다');
  await sheet.getByRole('button', { name: '남기기', exact: true }).click();
  await expect(sheet.getByRole('region', { name: '남긴 불편 메모' })).toContainText(
    '가상 메모 여행 · 지도 단추가 너무 작다',
  );
  await sheet.getByRole('button', { name: '닫기', exact: true }).first().click();

  await page.reload();
  await openMore(page, '앱 불편 메모');
  await expect(sheet.getByRole('heading', { name: '남긴 메모 1개' })).toBeVisible();
  await sheet.getByRole('button', { name: '모두 지우기', exact: true }).click();
  await sheet.getByRole('group', { name: '불편 메모 지우기 확인' }).getByRole('button', { name: '취소' }).click();
  await expect(sheet.getByRole('heading', { name: '남긴 메모 1개' })).toBeVisible();
  await sheet.getByRole('button', { name: '모두 지우기', exact: true }).click();
  await sheet.getByRole('group', { name: '불편 메모 지우기 확인' }).getByRole('button', { name: '지우기' }).click();
  await expect(sheet.getByRole('region', { name: '남긴 불편 메모' })).not.toBeVisible();
});
