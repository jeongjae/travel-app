import { test, expect, type Page } from '@playwright/test';
import { buildNewTrip } from '../../src/content/trip-factory';
import { buildPackage } from '../../src/transfer/package';
import { dayMenu, openTripMenu, selectDayByDate } from './helpers/nav';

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

async function importSyntheticMenuTrip(
  page: Page,
  options: { withMenu?: boolean; withExecutionNote?: boolean; url?: string } = {},
) {
  const { withMenu = true, withExecutionNote = true, url = '/?workspace=content' } = options;
  const trip = buildNewTrip({ name: '가상 메뉴 회고 여행', start: '2033-06-01', end: '2033-06-03' });
  const day1 = trip.initialPlan.days[0];
  const now = '2033-05-01T00:00:00Z';
  const plan = {
    ...trip.initialPlan,
    createdAt: now,
    commitSeq: 1,
    items: [
      {
        tripId: trip.tripId,
        planVersionId: trip.initialPlan.planVersionId,
        activityId: crypto.randomUUID(),
        dayId: day1.dayId,
        order: 1,
        title: '가상 항구 점심',
        category: '식사',
        summary: '바닷가 식당에서 점심 식사',
        ...(withMenu
          ? { menuText: '시오 라멘, 가리비 구이, 오징어 덮밥(긴 메뉴 안내가 390px에서 가로로 넘치지 않는지 확인)' }
          : {}),
        reservationText: '현장 대기 15분',
        ...(withExecutionNote ? { executionNote: '현금만 가능 · 입구 왼쪽 발권기에서 먼저 주문하세요' } : {}),
        executionMarkers: [],
        sourceFlags: [],
        optional: false,
        time: {
          start: {
            precision: 'local' as const,
            date: '2033-06-01',
            localTime: '12:00',
            timeZone: 'Asia/Tokyo',
            timeZoneStatus: 'confirmed' as const,
          },
          end: {
            precision: 'local' as const,
            date: '2033-06-01',
            localTime: '13:30',
            timeZone: 'Asia/Tokyo',
            timeZoneStatus: 'confirmed' as const,
          },
        },
        placeLinks: [],
        bookingIds: [],
        taskRefs: [],
      },
    ],
  };
  const dataset = {
    domainSchemaVersion: 2 as const,
    header: { ...trip.header, domainRevision: 1 },
    heads: [],
    contents: [],
    plans: [plan],
    records: [],
    proposals: [],
  };
  const packaged = await buildPackage(dataset, new Map(), {
    sourceRepository: 'synthetic/d5b',
    sourceCommit: 'fictional-only',
    lineageId: 'synthetic-d5b',
    adapterVersion: '1',
    normalizationVersion: '2',
  });
  await page.clock.setFixedTime(new Date('2033-06-01T02:30:00Z'));
  await page.goto(url);
  await page.getByLabel('여행 파일 가져오기', { exact: false }).setInputFiles({
    name: 'synthetic-d5b.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(await packaged.blob.arrayBuffer()),
  });
  await page.getByRole('button', { name: '여행에 추가', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '가상 메뉴 회고 여행', exact: true })).toBeVisible();
}

async function createSimpleTrip(page: Page) {
  await page.goto('/?workspace=content');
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
  await page.getByLabel('여행 이름').fill('날짜 빼기 가상 여행');
  await page.getByLabel('시작 날짜').fill('2032-05-01');
  await page.getByLabel('종료 날짜').fill('2032-05-02');
  await page.getByLabel('기본 지역').fill('');
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '날짜 빼기 가상 여행', exact: true, level: 1 })).toBeVisible();
}

async function expectPeriod(page: Page, period: string) {
  await openTripMenu(page);
  await expect(page.locator('.journey-library').getByText(period, { exact: false }).first()).toBeVisible();
  await page.locator('.trip-switch').click();
}

test('A: 오늘 지금·다음 카드에 식사·메뉴와 실행 메모가, 회고 카드에 식사·메뉴가 보이고 값이 없으면 줄을 만들지 않는다', async ({
  page,
}) => {
  await importSyntheticMenuTrip(page, { withMenu: true, withExecutionNote: true });
  const nextCard = page.locator('section.next-action');
  await expect(nextCard).toBeVisible();
  await expect(nextCard).toContainText('식사·메뉴: 시오 라멘, 가리비 구이');
  await expect(nextCard).toContainText('현금만 가능 · 입구 왼쪽 발권기에서 먼저 주문하세요');

  await page.getByRole('button', { name: '기록', exact: true }).click();
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  const retroCard = page.locator('.retro-activity').first();
  await expect(retroCard).toContainText('식사·메뉴: 시오 라멘, 가리비 구이');

  // 값이 없는 여행에서는 식사·메뉴 줄 자체가 없다.
  await importSyntheticMenuTrip(page, {
    withMenu: false,
    withExecutionNote: false,
    url: '/?workspace=content&review=d5b-empty',
  });
  await expect(page.locator('section.next-action')).not.toContainText('식사·메뉴:');
  await page.getByRole('button', { name: '기록', exact: true }).click();
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await expect(page.locator('.retro-activity').first()).not.toContainText('식사·메뉴:');
});

test('B: 날짜 더하기 → 활동 추가 → 빼기 거부 → 활동 삭제 → 빼기 성공', async ({ page }) => {
  await createSimpleTrip(page);

  // 1. 뒤에 하루 더하기 (5/1~5/2 → 5/1~5/3)
  await dayMenu(page, '날짜 더하기');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '날짜 더하기 저장', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectPeriod(page, '5월 1일 ~ 5월 3일');

  // 2. 새 끝 날짜(5/3)에 활동 추가
  await selectDayByDate(page, '2032-05-03');
  await dayMenu(page, '활동 추가');
  await dialog.getByLabel('활동 제목').fill('임시 셋째 날 활동');
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '임시 셋째 날 활동', exact: true })).toBeVisible();

  // 3. 날짜 빼기 시도 → 활동이 남아 있어 거부
  await dayMenu(page, '날짜 더하기');
  await dialog.getByRole('tab', { name: '날짜 빼기', exact: true }).click();
  await expect(dialog.getByLabel('바뀌는 기간 확인')).toContainText('5월 1일 ~ 5월 3일 → 5월 1일 ~ 5월 2일');
  await dialog.getByRole('button', { name: '날짜 빼기 확인', exact: true }).click();
  await expect(dialog).toContainText('이 날짜에 활동이 남아 있어 뺄 수 없습니다.');
  await dialog.getByRole('button', { name: '취소', exact: true }).click();
  await expect(dialog).toBeHidden();

  // 4. 활동 삭제
  await page.getByRole('button', { name: '임시 셋째 날 활동 더보기 메뉴', exact: true }).click();
  await page.getByRole('button', { name: '일정에서 제거', exact: true }).click();
  await dialog.getByRole('button', { name: '제거 확인', exact: true }).click();
  await expect(page.getByRole('heading', { name: '임시 셋째 날 활동', exact: true })).toHaveCount(0);

  // 5. 날짜 빼기 성공 → 기간 5/1~5/2 복귀 및 새로고침 뒤 유지
  await dayMenu(page, '날짜 더하기');
  await dialog.getByRole('tab', { name: '날짜 빼기', exact: true }).click();
  await dialog.getByRole('button', { name: '날짜 빼기 확인', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expectPeriod(page, '5월 1일 ~ 5월 2일');
  await expect(page.getByRole('navigation', { name: '날짜별 일정' }).locator('button')).toHaveCount(2);

  await page.reload();
  await expectPeriod(page, '5월 1일 ~ 5월 2일');
});
