import { expect, type Locator, type Page } from '@playwright/test';

/** 헤더의 여행 이름을 눌러 여행 전환·새 여행·가져오기 영역을 연다. 이미 열려 있으면 그대로 둔다. */
export async function openTripMenu(page: Page) {
  const panel = page.locator('.journey-library');
  const toggle = page.locator('.trip-switch');
  const start = page.locator('section.empty-start');
  // 여행이 없으면 시작 화면에 새 여행 단추가 보이고, 있으면 이름 단추가 보인다. 저장소를 읽는 동안은 셋 다 없다.
  await expect(panel.or(toggle).or(start).first()).toBeVisible();
  if ((await panel.isVisible()) || (await start.isVisible())) {
    return;
  }
  await toggle.click();
  await expect(panel).toBeVisible();
}

const ADVANCED_MORE_ITEMS = new Set([
  '여행 파일 가져오기',
  '체험용 여행 열기',
  '메모 속 장소 이름 정리',
  '장소 사진 일괄 넣기',
  '가져오기 기록',
  '계획 버전',
  '개발용: 모의 변경안',
]);

/** 하단 탭 `더보기`를 열고 목록에서 항목을 고른다. 어느 화면에서든 같은 두 번의 누름으로 닿는다. */
export async function openMore(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('button', { name: '더보기', exact: true })
    .click();
  const menu = page.getByRole('navigation', { name: '더보기 메뉴' });
  if (ADVANCED_MORE_ITEMS.has(name)) {
    const advanced = menu.locator('details.more-advanced');
    if (!(await advanced.evaluate((el) => (el as HTMLDetailsElement).open))) {
      await advanced.locator('summary').click();
    }
  }
  await menu.getByRole('button', { name, exact: true }).click();
}

/** 여행이 없을 때는 시작 화면, 있을 때는 `더보기 > 고급`의 여행 파일 입력을 연다. */
export async function importPackageInput(page: Page) {
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  const emptyStart = page.locator('section.empty-start');
  await expect(mainNav.or(emptyStart).first()).toBeVisible();
  if (await emptyStart.isVisible()) {
    return emptyStart.getByLabel('고급: 여행 파일 가져오기');
  }
  await mainNav.getByRole('button', { name: '더보기', exact: true }).click();
  const menu = page.getByRole('navigation', { name: '더보기 메뉴' });
  const advanced = menu.locator('details.more-advanced');
  if (!(await advanced.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await advanced.locator('summary').click();
  }
  return menu.getByLabel('여행 파일 가져오기', { exact: true });
}

/** 체험용 여행(`가상 산책 여행 A` 또는 `가상 미술 여행 B`)을 시작 화면 또는 `더보기 > 고급`에서 바로 연다. */
export async function pickSampleTrip(page: Page, short = false) {
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  const startButton = page
    .locator('section.empty-start')
    .getByRole('button', { name: '체험용 여행 둘러보기', exact: true });
  await expect(mainNav.or(startButton).first()).toBeVisible();
  if (await startButton.isVisible()) {
    await startButton.click();
  } else {
    await openMore(page, '체험용 여행 열기');
  }
  await page
    .getByRole('button', { name: short ? '가상 미술 여행 B · 1일' : '가상 산책 여행 A · 3일', exact: true })
    .click();
}

/** 더보기 > 백업·복원. 여행이 없으면 시작 화면의 단추로 연다. */
export async function openStorage(page: Page) {
  // 여행이 없으면 하단 탭이 없으므로 시작 화면의 단추를 쓴다. 저장소를 읽는 동안은 둘 다 없으므로 하나가 보일 때까지 기다린다.
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  const startButton = page.getByRole('button', { name: /^(백업·복원|백업 파일로 복원)$/ });
  await expect(mainNav.or(startButton).first()).toBeVisible();
  if (await mainNav.isVisible()) {
    await openMore(page, '백업·복원');
  } else {
    await startButton.click();
  }
  await expect(page.getByRole('heading', { name: '백업·복원', exact: true, level: 2 })).toBeVisible();
}

/** 일정 탭에서 날짜 카드를 눌러 일정 탭 안의 하루 화면을 연다. */
export async function openScheduleDay(page: Page, index = 0) {
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '일정', exact: true }).click();
  await page.locator('article.journey-card').nth(index).click();
  await expect(page.locator('.day-page')).toBeVisible();
}

/** 현재 화면이 하루 화면(.day-page)이 아니면(여행 전/뒤 오늘 화면 또는 다른 탭) 일정 탭의 첫째 날로 들어간다. */
export async function ensureDayView(page: Page) {
  if (await page.locator('.day-page:not(.today-phase-page)').isVisible()) {
    return;
  }
  await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('button', { name: '오늘', exact: true }).click();
  await expect(page.locator('.day-page')).toBeVisible();
  if (await page.locator('.day-page:not(.today-phase-page)').isVisible()) {
    return;
  }
  const firstDayBtn = page.getByRole('button', { name: '첫째 날 보기', exact: true });
  if (await firstDayBtn.isVisible()) {
    await firstDayBtn.click();
    await expect(page.locator('.day-page:not(.today-phase-page)')).toBeVisible();
    return;
  }
  await openScheduleDay(page, 0);
}

/** 백업·복원 페이지를 나간다. 여행이 있으면 `‹ 더보기`로 나간 뒤 `오늘`, 없으면 시작 화면으로 간다. */
export async function leaveStorage(page: Page) {
  await page.getByRole('button', { name: /^(‹ 더보기|‹ 돌아가기|더보기로|돌아가기)$/ }).click();
  await expect(page.getByRole('heading', { name: '백업·복원', exact: true, level: 2 })).toHaveCount(0);
  const mainNav = page.getByRole('navigation', { name: '주요 메뉴' });
  if (await mainNav.isVisible()) {
    await mainNav.getByRole('button', { name: '오늘', exact: true }).click();
  }
}

/** 열려 있는 백업·복원 페이지에서 백업을 만들고, 저절로 시작된 내려받기를 파일로 남긴다. */
export async function saveBackupFile(page: Page, path: string, trips?: number) {
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '백업 파일 만들기', exact: true }).click();
  const count = trips === undefined ? '' : ` · 여행 ${trips}개`;
  await expect(page.getByText(`백업 파일을 만들었습니다${count}`, { exact: false })).toBeVisible();
  await (await downloaded).saveAs(path);
}

/** 열려 있는 백업·복원 페이지에서 파일 고르기 → 미리보기 확인 → 복원까지 한다. */
export async function restoreBackupFile(page: Page, path: string, trips: number) {
  await page.getByLabel('백업 파일 고르기').setInputFiles(path);
  await expect(page.getByText(`여행 ${trips}개 · 만든 날`, { exact: false })).toBeVisible();
  await page.getByRole('button', { name: '복원하기', exact: true }).click();
  await expect(page.getByText(`복원을 마쳤습니다 · 여행 ${trips}개.`, { exact: false })).toBeVisible();
}

/** 여행이 있는 공간: 복원할 파일을 고를 수 없고, 이유와 새 빈 공간 단추가 보인다. */
export async function expectRestoreBlocked(page: Page) {
  await expect(
    page.getByText(
      '새 빈 공간에서 복원합니다. 이 기기에는 이미 여행이 있어 새 탭에서 따로 엽니다(지금 여행은 그대로).',
    ),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '새 빈 공간에서 복원하기', exact: true })).toBeVisible();
  await expect(page.getByLabel('백업 파일 고르기')).toHaveCount(0);
}

/** 백업·복원 페이지의 접힌 `문제 해결·저장 공간`을 편다. */
export async function openTroubleshooting(page: Page) {
  await page.getByText('문제 해결·저장 공간', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '저장 공간', exact: true })).toBeVisible();
}

/** 날짜 띠에서 ISO 날짜(YYYY-MM-DD)로 하루를 고른다. */
export async function selectDayByDate(page: Page, date: string) {
  await ensureDayView(page);
  const button = page.getByRole('navigation', { name: '날짜별 일정' }).locator(`button[data-date="${date}"]`);
  await expect(button, `날짜 ${date}`).toHaveCount(1);
  await button.click();
}

/** 현재 선택된 하루의 ISO 날짜. */
export async function currentDate(page: Page) {
  await ensureDayView(page);
  return page
    .getByRole('navigation', { name: '날짜별 일정' })
    .locator('[aria-current="date"]')
    .getAttribute('data-date');
}

/** 하루 화면 아래 `+ 추가`를 열고 항목(`활동`·`숙박`·`이동`·`예정 외 기록`) 단추를 돌려준다. */
export async function openAddMenu(page: Page, item: '활동' | '숙박' | '이동' | '예정 외 기록') {
  const actions = page.locator('.day-add-actions');
  const toggle = actions.getByRole('button', { name: '추가', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  // 이름 뒤에 `활동이 2개 이상일 때` 같은 설명이 붙을 수 있다.
  return actions.locator('.action-menu-panel').getByRole('button', { name: new RegExp(`^${item}`) });
}

/** `+ 추가`에서 항목을 누른다. */
export async function addFromDay(page: Page, item: '활동' | '숙박' | '이동' | '예정 외 기록') {
  await (await openAddMenu(page, item)).click();
}

/** 하루 머리의 `날짜 ⋯`(이 날 메뉴) 또는 `+ 추가`의 활동 단추를 돌려준다. */
export async function openDayMenu(page: Page, item: string) {
  await ensureDayView(page);
  if (item === '활동 추가' || item === '+ 활동') {
    return openAddMenu(page, '활동');
  }
  const head = page.locator('.day-intro');
  await head.getByRole('button', { name: '이 날 메뉴', exact: true }).click();
  return head.getByRole('button', { name: item, exact: true });
}

/** `이 날 메뉴` 또는 `+ 추가`에서 항목을 누른다. */
export async function dayMenu(page: Page, item: string) {
  await (await openDayMenu(page, item)).click();
}

/** 계획에 없던 활동의 기록 폼을 연다. */
export async function openUnplannedRecord(page: Page) {
  const add = page.locator('.day-add-actions');
  if (await add.isVisible()) {
    await addFromDay(page, '예정 외 기록');
    return;
  }
  const plusBtn = page.getByRole('button', { name: '기록 추가', exact: true });
  if (!(await plusBtn.isVisible())) {
    await page
      .getByRole('navigation', { name: '주요 메뉴' })
      .getByRole('button', { name: '기록', exact: true })
      .click();
  }
  await plusBtn.click();
  await page.getByRole('button', { name: /^(\+ 기록|예정 외( 활동)? 기록)$/ }).click();
}

/**
 * 타임라인의 이동 행. 이어지는 두 활동 사이에서는 화면에 이름이 없으므로 행의 단추 이름(`이동 A → B 수정`)으로 고른다.
 */
export function legRow(page: Page, from: string, to: string) {
  return page
    .locator('.timeline-leg')
    .filter({ has: page.getByRole('button', { name: `이동 ${from} → ${to} 수정`, exact: true }) });
}

/** 하루 지역도 숙박 지역도 없는 날: 날짜 머리는 보이고 지역 줄은 없다. */
export async function expectNoRegionLine(page: Page) {
  await expect(page.locator('.day-intro')).toBeVisible();
  await expect(page.locator('.day-intro h2')).toHaveText(/일차$/);
  await expect(page.locator('.day-regions')).toHaveCount(0);
}

/** 이동 줄을 눌러 수정 창을 연다. */
export async function editLeg(page: Page, from: string, to: string) {
  await legRow(page, from, to)
    .getByRole('button', { name: `이동 ${from} → ${to} 수정`, exact: true })
    .click();
}

/** 활동 카드(또는 페이지의 첫 활동 카드)의 `⋯` 메뉴를 열고 항목을 누른다. */
export async function menuAction(scope: Page | Locator, item: string) {
  await scope.locator('.activity-actions .menu-toggle').first().click();
  await scope.getByRole('button', { name: item, exact: true }).click();
}

/** 메뉴의 `일정에서 제거` → 확인 대화상자의 `제거 확인`. */
export async function removeActivity(scope: Page | Locator, page: Page) {
  await menuAction(scope, '일정에서 제거');
  await page.getByRole('dialog').getByRole('button', { name: '제거 확인', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}

/** 더보기 > 계획 버전 화면을 열고 계획 버전 선택 상자를 돌려준다. */
export async function planVersionSelect(page: Page) {
  await openMore(page, '계획 버전');
  return page.getByLabel('계획 버전');
}

/** 가이드·지역·장소 상세 머리의 `⋯ 편집` 메뉴를 열고 항목을 누른다. */
export async function guideMenu(scope: Page | Locator, item: string) {
  await scope.locator('.guide-head .menu-toggle').click();
  await scope.getByRole('button', { name: item, exact: true }).click();
}

/**
 * 새 여행을 저장한 뒤 장소 단계 창을 "장소 없이 닫기"로 넘긴다. 장소가 든 글(기본)은 저장이 끝나야만 뜨는
 * 창(`new-trip-created`)을 기다린다. 장소 후보가 없는 글이면 `places: false`로 결과 문구를 기다린다.
 * 저장 전부터 화면에 있는 요소(h1 등)는 기다림이 되지 않으므로 쓰지 않는다.
 */
export async function skipPlaceStage(page: Page, options: { places: boolean } = { places: true }) {
  if (!options.places) {
    await expect(page.getByText('여행을 만들었습니다.')).toBeVisible();
    return;
  }
  await expect(page.getByTestId('new-trip-created')).toBeVisible();
  await page.getByRole('button', { name: '장소 없이 닫기', exact: true }).click();
  await expect(page.getByTestId('new-trip-created')).toBeHidden();
}

/** AI로 계획 만들기(단계형) 창을 연다. 여행이 없으면 시작 화면에서, 있으면 여행 목록 `+` → `AI로 계획 만들기`로 연다. */
export async function openAiBrief(page: Page) {
  const panel = page.locator('.journey-library');
  const toggle = page.locator('.trip-switch');
  const start = page.locator('section.empty-start');
  await expect(panel.or(toggle).or(start).first()).toBeVisible();
  if (await start.isVisible()) {
    await start.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  } else {
    await openTripMenu(page);
    await page.locator('.trip-add-button').click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^AI로 계획 만들기/ })
      .click();
  }
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'AI로 계획 만들기', exact: true })).toBeVisible();
}

/** 새 여행용 `AI 결과 붙여넣기`(3단계)를 연다. */
export async function openNewAiPaste(page: Page) {
  const panel = page.locator('.journey-library');
  const toggle = page.locator('.trip-switch');
  const start = page.locator('section.empty-start');
  await expect(panel.or(toggle).or(start).first()).toBeVisible();
  if (await start.isVisible()) {
    await start.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  } else {
    await openTripMenu(page);
    await page.locator('.trip-add-button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  }
  await expect(page.getByRole('dialog').getByLabel('붙여 넣은 글')).toBeVisible();
}

/** 기존 여행 수정용 `더보기 > AI 도우미 > AI 결과 붙여넣기`를 연다. */
export async function openUpdateAiPaste(page: Page) {
  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('붙여 넣은 글')).toBeVisible();
}

/** 기존 여행 `더보기 > AI 도우미`를 열고 접힌 `앱에서 바로 조사`를 펼친다(AI 서버가 있는 시험용). */
export async function openAiPlanner(page: Page) {
  await openMore(page, 'AI 도우미');
  const section = page.locator('details.ai-live-section');
  await expect(section).toBeVisible();
  if (!(await section.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await section.locator('summary').first().click();
  }
}

/** 1단계의 접힌 `선택: 목적지 가이드 받기` 패널을 펼친다. */
export async function openGuideSection(page: Page) {
  const details = page.getByRole('dialog').locator('details.guide-panel');
  await expect(details).toBeVisible();
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await details.locator('summary').first().click();
  }
}

/** 1단계 `⋯`(요청서 추가 도구) 메뉴에서 항목을 실행한다. */
export async function openBriefTool(page: Page, name: '양식 안내문만 복사' | '준비 초안 지우기') {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '요청서 추가 도구', exact: true }).click();
  await dialog.locator('.action-menu-panel').getByRole('button', { name, exact: true }).click();
}

/** 가이드 탭 오른쪽 위 `+`(가이드 추가) 메뉴에서 `지역 작성` 또는 `장소 작성`을 연다. */
export async function openGuideAdd(page: Page, name: '지역 작성' | '장소 작성') {
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name, exact: true }).click();
}

/** 오늘 화면에서 접힌 `지난 일정 N개`를 편다. 접힌 것이 없으면 그대로 둔다. */
export async function showPastItems(page: Page) {
  const toggle = page.locator('.past-toggle[aria-expanded="false"]');
  if (await toggle.isVisible()) {
    await toggle.click();
  }
}
