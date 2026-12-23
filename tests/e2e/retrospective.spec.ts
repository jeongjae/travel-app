import { test, expect, type Page } from '@playwright/test';
import {
  menuAction,
  openMore,
  openStorage,
  openTripMenu,
  removeActivity,
  guideMenu,
  restoreBackupFile,
  saveBackupFile,
  dayMenu,
  ensureDayView,
  openUnplannedRecord,
} from './helpers/nav';

/**
 * C-05: 날짜별 회고(읽기 전용). 가상 여행에서 계획→기록·정정→계획/장소 변경→회고 날짜 선택→
 * 당시 계획·실제·원문·이유·당시 본문→회고 복귀, 재실행·오프라인·두 여행 전체 백업 복원 뒤 같은 회고를 확인한다.
 * 기존 사용자 데이터·실제 ZIP은 쓰지 않는다.
 */
let browserErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  browserErrors = [];
  // 변경안 화면의 AI 상태 조회는 시험에서 사용하지 않는 것으로 고정한다. 실제 AI 호출은 없다.
  await page.route('**/api/ai/v2/status', (route) => route.fulfill({ json: { configured: false } }));
  page.on('pageerror', (e) => browserErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('409')) {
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

async function openTab(page: Page, name: string) {
  await page.getByRole('button', { name, exact: true }).first().click();
}
async function openExtra(page: Page, name: string) {
  if (name === '실제 기록') {
    await page.getByRole('button', { name: '기록', exact: true }).click();
    return;
  }
  await openMore(page, name);
}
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
  await page.getByLabel('시작 날짜').fill('2032-06-01');
  await page.getByLabel('종료 날짜').fill('2032-06-03');
  await page.getByLabel('기본 지역').fill(''); // 지역 없는 새 여행(기존 시나리오 유지)
  await page.getByRole('button', { name: '여행 만들기', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
}
async function addRegionAndPlace(page: Page, placeName: string) {
  await openTab(page, '가이드');
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '지역 작성', exact: true }).click();
  await page.getByLabel('지역 이름').fill('가상 지역');
  await page.getByRole('button', { name: '지역 저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '가상 지역', exact: true, level: 2 })).toBeVisible();
  await page.getByRole('button', { name: '‹ 가이드', exact: true }).click();
  await page.getByRole('button', { name: '가이드 추가', exact: true }).click();
  await page.locator('.action-menu-panel').getByRole('button', { name: '장소 작성', exact: true }).click();
  await page.getByLabel('장소 이름').fill(placeName);
  await page.getByLabel('한 줄 요약').fill('처음 요약');
  await page.getByLabel('가상 지역').check();
  await page.getByLabel('왜 가는가 (필수)').fill('당시 이유');
  await page.getByRole('button', { name: '장소 저장', exact: true }).click();
}
async function addActivity(page: Page, title: string) {
  await dayMenu(page, '활동 추가');
  await page.getByLabel('활동 제목').fill(title);
  await page.getByRole('button', { name: '계획 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
/** 새 기록 폼의 기본 날짜·시각을 비워 날짜 미상 기록을 만든다. */
async function clearDate(page: Page) {
  await page.getByLabel('시각 (선택)', { exact: true }).fill('');
  const dateField = page.getByLabel('날짜', { exact: true });
  if (!(await dateField.isVisible())) {
    await page.getByRole('dialog').getByText('자세히', { exact: true }).click();
  }
  await dateField.fill('');
}
async function recordUnplanned(page: Page, title: string, options: { place?: string; date?: string; note?: string }) {
  await openUnplannedRecord(page);
  await page.getByLabel('활동 이름').fill(title);
  if (options.place) {
    await page.getByLabel('기록할 장소').selectOption({ label: options.place });
  }
  if (options.date) {
    await page.getByLabel('날짜', { exact: true }).fill(options.date);
    await page.getByLabel('시각 (선택)', { exact: true }).fill('');
  } else {
    await clearDate(page);
  }
  if (options.note) {
    await page.getByLabel('기록 메모').fill(options.note);
  }
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
async function correctLatest(page: Page, title: string, edit: { date?: string; note?: string }) {
  await page
    .locator('article.content-row', { hasText: title })
    .getByRole('button', { name: '고치기', exact: true })
    .click();
  if (edit.date) {
    await page.getByLabel('날짜', { exact: true }).fill(edit.date);
  }
  if (edit.note) {
    await page.getByLabel('기록 메모').fill(edit.note);
  }
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
const revisionText = async (page: Page) => {
  await openMore(page, '계획 버전');
  const text = await page.locator('.version-controls .muted').textContent();
  await page.getByRole('button', { name: '기록', exact: true }).click();
  return text;
};

/** 계획 1~5(활동 추가 2, 제거, 변경안 적용), 날짜 이동 정정, 날짜 미상 건너뜀을 만든다. */
async function buildScenario(page: Page) {
  await createTrip(page, '가상 회고 여행');
  await addRegionAndPlace(page, '가상 카페');
  await ensureDayView(page);
  await addActivity(page, '가상 산책');
  await addActivity(page, '가상 식사');
  await menuAction(page, '건너뜀 기록');
  // 새 기록 폼은 보고 있는 날짜를 기본으로 채운다. 이 시나리오는 날짜를 모르는 기록을 만들어야 하므로 비운다.
  await clearDate(page);
  await page.getByLabel('기록 메모').fill('비가 와서 건너뜀');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await removeActivity(page, page);
  await expect(page.getByRole('heading', { name: '가상 산책', exact: true })).toHaveCount(0);
  await openMore(page, '개발용: 모의 변경안');
  await page.getByRole('button', { name: '모의 변경안 만들기', exact: true }).click();
  await page.getByRole('button', { name: '미적용 초안 저장', exact: true }).click();
  await openMore(page, 'AI 도우미');
  await page.getByRole('button', { name: '확인 후 적용', exact: true }).click();
  await expect(page.getByText('적용됨', { exact: false }).first()).toBeVisible();
  await openExtra(page, '실제 기록');
  await recordUnplanned(page, '우연한 카페', { place: '가상 카페', date: '2032-06-01', note: '처음 메모' });
  await correctLatest(page, '우연한 카페', { date: '2032-06-02' });
  await correctLatest(page, '우연한 카페', { note: '둘째 정정 메모' });
  await recordUnplanned(page, '날짜 모르는 활동', { note: '날짜 미상 메모' });
  // 장소 이름과 요약을 바꾼다. 회고는 기록 당시 내용을 읽어야 한다.
  await openTab(page, '가이드');
  await page.getByRole('button', { name: '가상 카페', exact: true }).click();
  await guideMenu(page, '기본정보 수정');
  await page.getByLabel('장소 이름').fill('새 카페 이름');
  await page.getByLabel('한 줄 요약').fill('바뀐 요약');
  await page.getByRole('button', { name: '기본정보 저장', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}
async function openRetro(page: Page) {
  await openExtra(page, '실제 기록');
  await page.getByRole('tab', { name: '회고', exact: true }).click();
  await expect(page.getByRole('heading', { name: '날짜별 회고', exact: true })).toBeVisible();
}
async function expectRetroContent(page: Page) {
  const retro = page.getByRole('region', { name: '날짜별 회고' });
  // 5/2: 정정으로 옮겨 온 최신 정정본이 대표이고 원문 단계를 이어 읽는다.
  await retro.getByLabel('회고 날짜').selectOption('2032-06-02');
  await expect(retro.getByRole('heading', { name: '우연한 카페', level: 4 })).toBeVisible();
  await expect(retro.getByText('정정으로 날짜가 바뀐 기록 · 앞선 단계의 날짜: 6월 1일 (화)')).toBeVisible();
  await retro.getByText('정정 2회 · 원문 보기').click();
  await expect(retro.getByText('원본 · 우연한 카페', { exact: false })).toBeVisible();
  await expect(retro.getByText('최신 정정본 · 우연한 카페', { exact: false })).toBeVisible();
  // 6/1: 원문을 이 날짜로 기록했지만 정정으로 옮겨졌음을 알려 준다.
  await retro.getByLabel('회고 날짜').selectOption('2032-06-01');
  await expect(retro.getByText('정정으로 6월 2일 (수)(으)로 옮긴 기록입니다.', { exact: false })).toBeVisible();
  // 날짜 미상: 건너뜀(계획 연결)과 예정 외 활동(계획 연결 없음)을 따로 모은다.
  await retro.getByLabel('회고 날짜').selectOption('unknown');
  await expect(retro.getByRole('heading', { name: '날짜 미상 실제 기록' })).toBeVisible();
  await expect(retro.getByText('날짜를 알 수 없는 기록입니다.', { exact: false })).toBeVisible();
  await expect(retro.getByText('비가 와서 건너뜀')).toBeVisible();
  await expect(retro.getByText('현재 계획에서는 제거됨', { exact: false })).toBeVisible();
  await expect(retro.getByText('계획 연결 없음', { exact: false })).toBeVisible();
}

test('날짜별 회고에서 당시 계획·정정 원문·변경 이유·당시 본문을 읽고 같은 회고로 돌아온다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await buildScenario(page);
  await openExtra(page, '실제 기록');
  const before = await revisionText(page);
  await openRetro(page);
  await expectRetroContent(page);

  // 선택한 과거 계획과 현재 계획을 열로 나눠 보고 변경 이유를 읽는다.
  const retro = page.getByRole('region', { name: '날짜별 회고' });
  await retro.getByLabel('회고 날짜').selectOption('2032-06-01');
  // C-12: 버전 이름은 `MM/DD HH:mm · 이유 · 계획 N`이다. 이유로 옵션을 찾는다.
  const pastPlan = await retro
    .getByLabel('회고 계획 버전')
    .locator('option', { hasText: '사용자 일정 수정' })
    .last()
    .getAttribute('value');
  await retro.getByLabel('회고 계획 버전').selectOption(pastPlan!);
  await expect(
    retro.getByRole('article', { name: '과거 계획', exact: true }).getByText('가상 산책', { exact: false }),
  ).toBeVisible();
  await expect(retro.getByRole('article', { name: '과거 계획', exact: true }).getByText('가상 식사')).toHaveCount(0);
  await expect(
    retro.getByRole('article', { name: '현재 계획', exact: true }).getByText('가상 식사', { exact: false }),
  ).toBeVisible();
  await expect(retro.getByRole('article', { name: '현재 계획', exact: true }).getByText('가상 산책')).toHaveCount(0);
  await expect(
    retro.getByRole('article', { name: /현재 계획.*변경 이유/ }).getByText('가상 상황에 따른 변경'),
  ).toHaveCount(2);
  await expect(retro.getByText('근거 없음', { exact: false }).first()).toBeVisible();
  await expect(
    retro.getByRole('article', { name: /선택한 계획 변경 이유/ }).getByText('변경안 없음', { exact: false }),
  ).toBeVisible();

  // 날짜 미상 기록의 당시 장소 본문을 열었다가 같은 날짜·버전의 회고로 돌아온다.
  await retro.getByLabel('회고 날짜').selectOption('2032-06-02');
  await retro.getByRole('button', { name: '당시 장소 보기', exact: true }).click();
  await expect(page.getByText('당시 고정 내용', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '가상 카페', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('처음 요약', { exact: true })).toBeVisible();
  await expect(page.getByText('바뀐 요약', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(?!AI로 일정 고치기).*(수정|본문 저장|고치기|정정)/ })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: '‹ 기록', exact: true }).click();
  await expect(page.getByRole('region', { name: '날짜별 회고' }).getByLabel('회고 날짜')).toHaveValue('2032-06-02');

  // 조회만으로 저장소 revision이 바뀌지 않는다.
  await openExtra(page, '실제 기록');
  expect(await revisionText(page)).toBe(before);

  // 재실행 뒤에도 같다.
  await page.reload();
  await openRetro(page);
  await expectRetroContent(page);
});

test('통신이 끊긴 상태에서도 재실행 뒤 날짜별 회고를 읽는다', async ({ page, context }) => {
  await page.goto('/?workspace=content');
  await createTrip(page, '가상 회고 여행');
  await addRegionAndPlace(page, '가상 카페');
  await openExtra(page, '실제 기록');
  await recordUnplanned(page, '오프라인 활동', { place: '가상 카페', date: '2032-06-01', note: '오프라인 메모' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForTimeout(400);
  await context.setOffline(true);
  await page.reload();
  await openRetro(page);
  const retro = page.getByRole('region', { name: '날짜별 회고' });
  await retro.getByLabel('회고 날짜').selectOption('2032-06-01');
  await expect(retro.getByRole('heading', { name: '오프라인 활동', level: 4 })).toBeVisible();
  await expect(retro.getByText('계획 연결 없음', { exact: false })).toBeVisible();
  await expect(retro.getByLabel('회고 요약')).toContainText('방문 0 · 건너뜀 0 · 예정 외 1');
  await expect(retro.getByRole('article', { name: /변경 이유/ })).toHaveCount(0);
});

test('두 여행을 전체 백업해 빈 브라우저에 복원하면 같은 회고를 읽고 여행 간 섞이지 않는다', async ({
  page,
  browser,
}) => {
  await page.goto('/?workspace=content');
  await buildScenario(page);
  await createTrip(page, '두 번째 가상 여행');
  await openExtra(page, '실제 기록');
  await recordUnplanned(page, '두 번째 여행 기록', { date: '2032-06-01', note: '다른 여행' });

  await openStorage(page);
  const path = test.info().outputPath('retro-backup.zip');
  await saveBackupFile(page, path);

  const target = await browser.newContext({ viewport: page.viewportSize() ?? undefined });
  const restored = await target.newPage();
  try {
    await restored.goto('http://127.0.0.1:4173/?workspace=content');
    await openStorage(restored);
    await restoreBackupFile(restored, path, 2);
    await restored.reload();
    await openTripMenu(restored);
    await restored
      .getByRole('navigation', { name: '여행 선택' })
      .locator('button.trip-item', { hasText: '가상 회고 여행' })
      .click();
    await openRetro(restored);
    await expectRetroContent(restored);
    await expect(restored.getByText('두 번째 여행 기록')).toHaveCount(0);
    await openTripMenu(restored);
    await restored
      .getByRole('navigation', { name: '여행 선택' })
      .locator('button.trip-item', { hasText: '두 번째 가상 여행' })
      .click();
    await openRetro(restored);
    const retro = restored.getByRole('region', { name: '날짜별 회고' });
    await retro.getByLabel('회고 날짜').selectOption('2032-06-01');
    await expect(retro.getByRole('heading', { name: '두 번째 여행 기록', level: 4 })).toBeVisible();
    await expect(retro.getByText('우연한 카페')).toHaveCount(0);
  } finally {
    await target.close();
  }
});
