import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import {
  currentDate,
  dayMenu,
  legRow,
  openMore,
  openTripMenu,
  openUnplannedRecord,
  planVersionSelect,
  selectDayByDate,
  showPastItems,
  addFromDay,
} from './helpers/nav';

/** U6: 오늘 화면. 여행 중에는 오늘로 열고, 지금·다음 카드에서 바로 기록한다. 가상 여행만 쓴다. `UI_U6_SHOTS=1`이면 docs/design/u6에 화면을 남긴다. */
const space = (name: string) => `/?workspace=content&review=${name}-${test.info().project.name}`;
const FIRST = '2032-06-01';
const SECOND = '2032-06-02';
const THIRD = '2032-06-03';
/** 파리(UTC+2)의 둘째 날 10:00. */
const SECOND_10AM = new Date('2032-06-02T08:00:00Z');

async function shot(page: Page, name: string) {
  if (process.env.UI_U6_SHOTS !== '1' || test.info().project.name !== 'mobile') {
    return;
  }
  const directory = resolve('docs/design/u6');
  await mkdir(directory, { recursive: true });
  // 날짜 단추의 색 전환이 끝난 화면을 남긴다.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  await page.screenshot({ path: resolve(directory, `${name}-m.png`) });
}

/** 다른 앱에 갔다가 돌아온 것처럼 시계를 옮기고 화면이 다시 보였음을 알린다. */
async function resumeAt(page: Page, time: string) {
  await page.clock.setFixedTime(new Date(time));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

type Activity = { title: string; start: string; end?: string; summary?: string; reservation?: string };

async function createTrip(page: Page, name: string) {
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
  await page.getByLabel('여행 이름').fill(name);
  await page.getByLabel('시작 날짜').fill(FIRST);
  await page.getByLabel('종료 날짜').fill(THIRD);
  await page.getByLabel('현지 시간대', { exact: true }).selectOption('Europe/Paris');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}

async function addActivity(page: Page, activity: Activity) {
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill(activity.title);
  await dialog.getByLabel('시각 (선택)', { exact: true }).fill(activity.start);
  if (activity.end) {
    await dialog.getByLabel('종료 시각 (선택)').fill(activity.end);
  }
  await dialog.getByLabel('설명 (선택)').fill(activity.summary ?? '');
  await dialog.getByLabel('예약 안내 (선택)').fill(activity.reservation ?? '');
  await dialog.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  // 새 계획이 화면에 닿은 뒤에 다음 편집을 연다(낡은 계획 위의 저장은 앱이 거부한다).
  await expect(stop(page, activity.title)).toBeVisible();
}

async function addLeg(page: Page, from: string, to: string, mode: string, duration: string) {
  await addFromDay(page, '이동');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('출발 활동').selectOption({ label: from });
  await dialog.getByLabel('도착 활동').selectOption({ label: to });
  await dialog.getByLabel('이동 수단').fill(mode);
  await dialog.getByLabel('소요 시간 (선택)').fill(duration);
  await dialog.getByRole('button', { name: '이동 저장', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await showPastItems(page);
  await expect(legRow(page, from, to)).toBeVisible();
}

const nextCard = (page: Page) => page.getByRole('region', { name: '지금·다음 일정' });
const stop = (page: Page, title: string) =>
  page.locator('article.timeline-stop').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

test('여행 중에 열면 오늘이 선택되고, 지금·다음 카드에서 방문을 기록한다', async ({ page }) => {
  await page.clock.setFixedTime(SECOND_10AM);
  await page.goto(space('u6-today'));
  await createTrip(page, '가상 파리 여행');
  await expect.poll(() => currentDate(page)).toBe(SECOND);
  await addActivity(page, { title: '가상 아침 산책', start: '09:00', end: '09:40' });
  await addActivity(page, {
    title: '가상 미술관',
    start: '10:00',
    end: '11:30',
    summary: '가상 전시를 본다\n둘째 줄은 카드에 없다',
    reservation: '가상 예약 10시',
  });
  await addActivity(page, { title: '가상 점심', start: '12:00', end: '13:00' });
  await addActivity(page, { title: '가상 강변', start: '15:00' });
  await addLeg(page, '가상 아침 산책', '가상 미술관', 'walk', '10분');
  await addLeg(page, '가상 미술관', '가상 강변', 'bus', '20분');

  await page.reload();
  await expect.poll(() => currentDate(page)).toBe(SECOND);
  const card = nextCard(page);
  await expect(card.locator('.action-line')).toHaveText('10:00 ~ 11:30가상 미술관');
  await expect(card.locator('.action-detail')).toHaveText(['도보 · 10분', '가상 전시를 본다', '예약: 가상 예약 10시']);

  await showPastItems(page);
  // 이어지는 이동은 이름 없이 한 행, 이어지지 않는 이동은 양 끝 이름이 남는다.
  await expect(legRow(page, '가상 아침 산책', '가상 미술관').locator('.timeline-leg-edit > span').first()).toHaveText(
    '↓ 다음 활동까지 도보 · 10분',
  );
  await expect(legRow(page, '가상 미술관', '가상 강변').locator('.timeline-leg-edit > span').first()).toHaveText(
    '이동 가상 미술관 → 가상 강변 · 버스 · 20분',
  );

  await card.getByRole('button', { name: '방문 기록', exact: true }).click();
  // 기록한 활동은 카드에서 넘어가고(U19) 타임라인 행에 배지가 남는다.
  await expect(card.locator('.action-line')).toHaveText('12:00 ~ 13:00가상 점심');
  await expect(stop(page, '가상 미술관').locator('.record-badge-pill')).toHaveText('방문 10:00');
  await expect(stop(page, '가상 미술관').getByRole('button', { name: '방문 기록', exact: true })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // 기록에 종료 시각이 있으면 배지와 기록 카드에 함께 보인다.
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  await mainNav.getByRole('button', { name: '기록', exact: true }).click();
  await page
    .locator('article.content-row', { hasText: '가상 미술관' })
    .getByRole('button', { name: '고치기', exact: true })
    .click();
  await page.getByLabel('종료 시각 (선택)').fill('11:20');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await mainNav.getByRole('button', { name: '오늘', exact: true }).click();
  await expect(stop(page, '가상 미술관').locator('.record-badge-pill')).toHaveText('방문 10:00~11:20');
  await openUnplannedRecord(page);
  await page.getByLabel('활동 이름').fill('가상 카페');
  await page.getByLabel('시각 (선택)', { exact: true }).fill('11:30');
  await page.getByLabel('종료 시각 (선택)').fill('11:50');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('article.timeline-record .timeline-time')).toHaveText('예정 외 11:30~11:50');
});

test('고른 날짜와 켜 둔 화면은 바뀌지 않고, 과거 계획과 여행 밖에서는 첫째 날로 연다', async ({ page }) => {
  await page.clock.setFixedTime(SECOND_10AM);
  await page.goto(space('u6-day'));
  await createTrip(page, '가상 날짜 여행');
  await addActivity(page, { title: '가상 산책', start: '09:00' });
  await expect.poll(() => currentDate(page)).toBe(SECOND);

  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  const today = mainNav.getByRole('button', { name: '오늘', exact: true });
  // 하단 `오늘`은 켜 둔 채 자정이 지났어도 새 날짜로 연다.
  await page.clock.setFixedTime(new Date('2032-06-03T08:00:00Z'));
  await openMore(page, '지도');
  await today.click();
  await expect.poll(() => currentDate(page)).toBe(THIRD);
  await page.reload();
  await expect.poll(() => currentDate(page)).toBe(THIRD);

  // 다른 날을 골라 본 뒤에도 `오늘`은 오늘 날짜다.
  await selectDayByDate(page, FIRST);
  await openMore(page, '지도');
  await today.click();
  await expect.poll(() => currentDate(page)).toBe(THIRD);

  await (await planVersionSelect(page)).selectOption({ index: 1 });
  await today.click();
  await expect(page.getByText('과거 계획 · 당시 콘텐츠를 고정해 조회합니다.')).toBeVisible();
  await expect.poll(() => currentDate(page)).toBe(FIRST);

  await page.clock.setFixedTime(new Date('2032-05-20T08:00:00Z'));
  await page.reload();
  await expect(page.getByText('D-12', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '첫째 날 보기', exact: true }).click();
  await expect.poll(() => currentDate(page)).toBe(FIRST);
  await expect(nextCard(page)).toHaveCount(0);
});

test('켜 둔 앱을 다음 날 다시 꺼내면 오늘로 바뀌고, 고른 날짜와 열린 창은 지킨다', async ({ page }) => {
  const thirdMorning = '2032-06-03T06:00:00Z';
  // 파리의 둘째 날 23:50. 같은 날 안에서 다시 꺼내면 그대로다.
  await page.clock.setFixedTime(new Date('2032-06-02T21:50:00Z'));
  await page.goto(space('u6-resume'));
  await createTrip(page, '가상 이어 쓰기 여행');
  await selectDayByDate(page, THIRD);
  await addActivity(page, { title: '가상 시장', start: '10:00', end: '11:00' });
  await page.reload();
  await expect.poll(() => currentDate(page)).toBe(SECOND);
  await resumeAt(page, '2032-06-02T21:55:00Z');
  await expect.poll(() => currentDate(page)).toBe(SECOND);

  // 창이 열려 있으면 바꾸지 않고, 닫은 뒤 다시 보일 때 바꾼다. 적던 글과 계획 날짜도 그대로다.
  await dayMenu(page, '활동 추가');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('활동 제목').fill('가상 적던 글');
  await resumeAt(page, thirdMorning);
  await expect(dialog.getByLabel('활동 제목')).toHaveValue('가상 적던 글');
  expect(await dialog.getByLabel('계획 날짜').locator('option:checked').textContent()).toBe(SECOND);
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => currentDate(page)).toBe(SECOND);
  await shot(page, 'r1-no-photo-day');
  await resumeAt(page, thirdMorning);
  await expect.poll(() => currentDate(page)).toBe(THIRD);
  await expect(nextCard(page).locator('.action-line')).toHaveText('10:00 ~ 11:00가상 시장');
  await shot(page, 'r1-next-day');

  // 날짜를 직접 골랐으면 다음 날 다시 꺼내도 그대로다.
  await page.clock.setFixedTime(new Date('2032-06-02T21:50:00Z'));
  await page.reload();
  await expect.poll(() => currentDate(page)).toBe(SECOND);
  await selectDayByDate(page, FIRST);
  await resumeAt(page, thirdMorning);
  await expect.poll(() => currentDate(page)).toBe(FIRST);
});
