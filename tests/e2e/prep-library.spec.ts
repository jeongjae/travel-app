import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { openMore, openStorage, openTripMenu, saveBackupFile, skipPlaceStage } from './helpers/nav';
import { ContentRepository, TravelDB } from '../../src/repository';
import { storesV2 } from '../../src/storage/schema';
import { buildNewTrip } from '../../src/content/trip-factory';

/** T-P2-2b·c: 준비 자료 보관함과 여행의 준비 기록. 가상 고정 자료만 쓴다. */
const GUIDE = readFileSync('tests/fixtures/guide-format/hakodate.md', 'utf8');
const T1 = readFileSync('tests/fixtures/plan-format/chatgpt-t1-run2.md', 'utf8');
const T1_NAME = '후쿠오카 봄 여행 3박 4일';
const DESTINATION = '일본 하코다테';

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

const card = (page: Page, name: string) => page.locator('.guide-card').filter({ hasText: name }).first();
const library = (page: Page) => page.getByRole('region', { name: '준비 자료 보관함' });
const libraryItem = (page: Page, name: string) =>
  library(page)
    .locator('.prep-library-item')
    .filter({ has: page.getByText(name, { exact: true }) });

async function openBrief(page: Page) {
  await openTripMenu(page);
  await page.getByRole('button', { name: 'AI로 계획 만들기', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

/** 여행지·예산을 적고 가이드를 넣어 두 건을 고른다. */
async function fillDraft(page: Page) {
  await page.getByLabel('여행지').fill('하코다테');
  await page.getByLabel('예산').fill('100만원');
  await page.getByLabel('붙여 넣은 가이드').fill(GUIDE);
  await page.getByRole('button', { name: '가이드 읽기', exact: true }).click();
  await card(page, '하코다테산 전망대').getByRole('button', { name: '꼭 포함', exact: true }).click();
  await card(page, '구 영국영사관').getByRole('button', { name: '제외', exact: true }).click();
}

async function saveToLibrary(page: Page, name: string) {
  await library(page).getByRole('button', { name: '보관함에 저장', exact: true }).click();
  const input = library(page).getByLabel('보관함 이름');
  await expect(input).toHaveValue(new RegExp(`^${DESTINATION} \\d{4}-\\d{2}-\\d{2}$`));
  await input.fill(name);
  await library(page).getByRole('button', { name: '저장', exact: true }).click();
  await expect(library(page).getByRole('status')).toHaveText('보관함에 저장했습니다.');
}

async function openList(page: Page) {
  const toggle = library(page).getByRole('button', { name: '보관함에서 불러오기', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function menuAction(page: Page, name: string, action: string) {
  await libraryItem(page, name)
    .getByRole('button', { name: `${name} 보관함 메뉴`, exact: true })
    .click();
  await libraryItem(page, name).getByRole('button', { name: action, exact: true }).click();
}

test('보관함 저장 → 불러오기 미리보기 → 반영 → 이름 바꾸기 → 덮어쓰기 → 삭제', async ({ page }) => {
  await page.goto('/?workspace=content');
  await openBrief(page);
  const saveButton = library(page).getByRole('button', { name: '보관함에 저장', exact: true });
  await expect(saveButton).toBeDisabled();
  await openList(page);
  await expect(library(page)).toContainText("보관함이 비어 있습니다. 가이드를 받은 뒤 '보관함에 저장'을 누르세요.");

  await fillDraft(page);
  await saveToLibrary(page, '하코다테 미식');
  await saveToLibrary(page, '하코다테 2차');
  await expect(library(page).locator('.prep-library-item')).toHaveCount(2);
  await expect(libraryItem(page, '하코다테 미식')).toContainText('항목 34개 · 고른 것 2건');
  await expect(libraryItem(page, '하코다테 미식')).toContainText(DESTINATION);

  // 초안의 가이드를 지우고 여행지를 바꾼 뒤 불러오면 가이드·고른 것은 돌아오고 여행지는 그대로다.
  await page.getByRole('button', { name: '가이드 지우기', exact: true }).click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await page.getByLabel('여행지').fill('삿포로');
  await libraryItem(page, '하코다테 미식').getByRole('button', { name: '불러오기', exact: true }).click();
  const preview = library(page).getByRole('region', { name: '준비 자료 미리보기' });
  await expect(preview).toContainText('가이드 항목 34개');
  await expect(preview).toContainText('고른 것 2건 (꼭 포함 1 · 관심 0 · 제외 1');
  await preview.getByRole('button', { name: '준비 자료 반영', exact: true }).click();
  await expect(page.locator('.guide-card')).toHaveCount(34);
  await expect(page.getByLabel('여행지')).toHaveValue('삿포로');

  // 이름 바꾸기
  await menuAction(page, '하코다테 2차', '이름 바꾸기');
  await libraryItem(page, '하코다테 2차').getByLabel('새 이름').fill('하코다테 겨울');
  await library(page).getByRole('button', { name: '이름 저장', exact: true }).click();
  await expect(library(page).getByRole('status')).toHaveText('이름을 바꿨습니다.');
  await expect(libraryItem(page, '하코다테 겨울')).toBeVisible();

  // 덮어쓰기: 지금 초안(고른 것 1건 더)을 그 건에 저장
  await card(page, '하코다테 아침시장').getByRole('button', { name: '관심', exact: true }).click();
  await menuAction(page, '하코다테 겨울', '이 내용으로 덮어쓰기');
  await libraryItem(page, '하코다테 겨울').getByRole('button', { name: '덮어쓰기', exact: true }).click();
  await expect(libraryItem(page, '하코다테 겨울')).toContainText('고른 것 3건');

  // 대화상자 안의 ⋯ 메뉴는 Esc로 메뉴만 닫고 대화상자는 그대로 둔다.
  const menuToggle = libraryItem(page, '하코다테 겨울').getByRole('button', { name: '하코다테 겨울 보관함 메뉴' });
  await menuToggle.click();
  await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
  // 좁은 화면에서도 메뉴 패널이 화면 왼쪽 밖으로 나가지 않는다.
  const panelBox = await libraryItem(page, '하코다테 겨울').locator('.action-menu-panel').boundingBox();
  expect(panelBox!.x).toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('dialog')).toBeVisible();

  // 파일로 저장
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    menuAction(page, '하코다테 겨울', '파일로 저장'),
  ]);
  expect(download.suggestedFilename()).toBe(`준비자료-${DESTINATION}.md`);

  // 삭제(확인 뒤)
  await menuAction(page, '하코다테 미식', '삭제');
  await expect(libraryItem(page, '하코다테 미식').getByRole('alert')).toHaveText(
    /삭제하면 되살릴 수 없습니다\. 남기려면 먼저 파일로 저장하세요\./,
  );
  await libraryItem(page, '하코다테 미식').getByRole('button', { name: '삭제', exact: true }).click();
  await expect(library(page).locator('.prep-library-item')).toHaveCount(1);
  await expect(libraryItem(page, '하코다테 미식')).toHaveCount(0);

  // 여행 없이 보관함만 있으면 복원 화면이 이유를 알린다(CL-50).
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await openStorage(page);
  await expect(
    page.getByText('이 공간의 준비 자료 보관함에 1건이 있어, 복원은 새 빈 공간(새 탭)에서 합니다.', { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '새 빈 공간에서 복원하기', exact: true })).toBeVisible();
  await expect(page.getByLabel('백업 파일 고르기')).toHaveCount(0);
});

test('다른 창에서 바뀐 건을 고치면 판 충돌을 알리고 목록을 다시 읽는다', async ({ page, context }) => {
  await page.goto('/?workspace=content');
  await openBrief(page);
  await fillDraft(page);
  await saveToLibrary(page, '하코다테');
  await openList(page);

  const other = await context.newPage();
  await other.goto('/?workspace=content');
  await openBrief(other);
  await openList(other);
  await menuAction(other, '하코다테', '이름 바꾸기');
  await libraryItem(other, '하코다테').getByLabel('새 이름').fill('다른 창 이름');
  await library(other).getByRole('button', { name: '이름 저장', exact: true }).click();
  await expect(library(other).getByRole('status')).toHaveText('이름을 바꿨습니다.');
  await other.close();

  await menuAction(page, '하코다테', '이름 바꾸기');
  await libraryItem(page, '하코다테').getByLabel('새 이름').fill('이 창 이름');
  await library(page).getByRole('button', { name: '이름 저장', exact: true }).click();
  await expect(library(page).getByRole('status')).toHaveText('다른 창에서 바뀌었습니다. 목록을 다시 읽었습니다.');
  await expect(libraryItem(page, '다른 창 이름')).toBeVisible();
  await expect(libraryItem(page, '이 창 이름')).toHaveCount(0);
});

async function pasteNewTrip(page: Page, keep: boolean) {
  await openTripMenu(page);
  await page.getByRole('button', { name: 'AI 결과 붙여넣기', exact: true }).click();
  await page.getByLabel('붙여 넣은 글').fill(T1);
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  const keepBox = page.getByLabel('지금 준비 자료(답·가이드·고른 것)를 이 여행에 함께 남기기');
  await expect(keepBox).toBeChecked();
  if (!keep) {
    await keepBox.uncheck();
  }
  await page.getByRole('button', { name: '새 여행으로 저장', exact: true }).click();
  await skipPlaceStage(page);
  await expect(page.getByRole('heading', { name: T1_NAME, exact: true, level: 1 })).toBeVisible();
}

test('새 여행에 준비 기록을 남기고 더보기에서 보고 보관함으로 복사·초안으로 불러온다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await openBrief(page);
  await fillDraft(page);
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await pasteNewTrip(page, true);

  await openMore(page, '이 여행의 준비 자료');
  const record = page.getByRole('article', { name: '준비 기록' });
  await expect(record).toContainText('하코다테');
  await expect(record).toContainText(DESTINATION);
  await expect(record).toContainText('2건');
  await expect(record).toContainText('100만원');

  await record.getByRole('button', { name: '보관함으로 복사', exact: true }).click();
  await expect(page.getByText('보관함에 복사했습니다(취향 답은 8칸만 옮깁니다).')).toBeVisible();

  await record.getByRole('button', { name: '준비 초안으로 불러오기', exact: true }).click();
  await expect(record.getByRole('alert')).toContainText('이 기록으로 바꿉니다');
  await record.getByRole('button', { name: '바꾸기', exact: true }).click();
  await expect(page.getByText('준비 초안으로 불러왔습니다', { exact: false })).toBeVisible();

  await openBrief(page);
  await openList(page);
  await expect(library(page).locator('.prep-library-item')).toHaveCount(1);
  await expect(library(page).locator('.prep-library-item')).toContainText('고른 것 2건');
  await expect(page.getByLabel('여행지')).toHaveValue('하코다테');
});

test('체크를 끄면 준비 기록 없이 새 여행만 만든다', async ({ page }) => {
  await page.goto('/?workspace=content');
  await openBrief(page);
  await fillDraft(page);
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await pasteNewTrip(page, false);
  await openMore(page, '이 여행의 준비 자료');
  await expect(page.getByText('이 여행을 만들 때 남긴 준비 자료가 없습니다.')).toBeVisible();
});

/** Dexie 스키마 글을 IndexedDB 저장소 정의로 바꾼다(`[a+b]` 복합 키, `&` 고유). */
function storeSpecs(stores: Record<string, string>) {
  const keyPath = (name: string) => (name.startsWith('[') ? name.slice(1, -1).split('+') : name);
  return Object.entries(stores).map(([name, schema]) => {
    const [primary, ...indexes] = schema.split(',').map((part) => part.trim());
    return {
      name,
      keyPath: keyPath(primary),
      indexes: indexes.map((index) => {
        const unique = index.startsWith('&');
        const clean = unique ? index.slice(1) : index;
        return { name: clean, keyPath: keyPath(clean), unique };
      }),
    };
  });
}

test('판 2 DB를 앱이 판 3으로 열면 여행이 그대로 보이고 보관함 저장·전체 백업이 된다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '실제 브라우저 판 올림은 chromium desktop 1건으로 본다.');
  // 실제 저장소 코드로 새 여행 1건과 메모를 만든 판 3 행을 얻고, 판 2 표 행만 옮긴다.
  const source = new TravelDB(`seed-${crypto.randomUUID()}`);
  const repo = new ContentRepository(source);
  await repo.init();
  const trip = buildNewTrip({ name: '판 올림 가상 여행', start: '2032-05-01', end: '2032-05-03' });
  const envelope = (kind: string, payload: unknown, expectedDomainRevision?: number) => ({
    format: 'travel-app-command',
    commandVersion: 2,
    normalizationVersion: 'neutral-v1',
    tripId: trip.tripId,
    requestId: crypto.randomUUID(),
    kind,
    payload,
    ...(expectedDomainRevision === undefined ? {} : { expectedDomainRevision }),
  });
  await repo.execute(envelope('CreateTrip', { header: trip.header, initialPlan: trip.initialPlan }));
  await repo.execute(
    envelope(
      'AddNote',
      {
        record: {
          tripId: trip.tripId,
          recordId: 'upgrade-note',
          kind: 'note',
          sourceRefs: [],
          payload: {
            targetRef: { tripId: trip.tripId, targetKind: 'trip', entityId: trip.tripId },
            body: '판 올림 전 메모',
            contextRefs: [],
          },
        },
      },
      0,
    ),
  );
  const stores = { trips: 'id, name, startDate', ...storesV2 };
  const rows: Record<string, unknown[]> = {};
  for (const name of Object.keys(stores)) {
    rows[name] = await source.table(name).toArray();
  }
  source.close();
  expect(rows.trip_headers).toHaveLength(1);

  // 앱을 열기 전에 같은 출처의 정적 파일에서 판 2(Dexie 판 2 = IndexedDB 20) DB를 만든다.
  await page.goto('/icon.svg');
  await page.evaluate(
    async ({ dbName, specs, data }) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(dbName, 20);
        request.onupgradeneeded = () => {
          for (const spec of specs) {
            const store = request.result.createObjectStore(spec.name, { keyPath: spec.keyPath });
            for (const index of spec.indexes) {
              store.createIndex(index.name, index.keyPath, { unique: index.unique });
            }
          }
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(Object.keys(data), 'readwrite');
          for (const [name, values] of Object.entries(data)) {
            for (const value of values) {
              tx.objectStore(name).add(value);
            }
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    },
    { dbName: 'travel-app-review-upgrade', specs: storeSpecs(stores), data: rows },
  );

  await page.goto('/?workspace=content&review=upgrade');
  await expect(page.getByRole('heading', { name: '판 올림 가상 여행', exact: true, level: 1 })).toBeVisible();
  // 판 2 표의 건수가 그대로이고 새 표 2개가 생겼다.
  const after = await page.evaluate(
    (names) =>
      new Promise<{ version: number; counts: Record<string, number> }>((resolve, reject) => {
        const request = indexedDB.open('travel-app-review-upgrade');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(names, 'readonly');
          const counts: Record<string, number> = {};
          for (const name of names) {
            const count = tx.objectStore(name).count();
            count.onsuccess = () => {
              counts[name] = count.result;
            };
          }
          tx.oncomplete = () => {
            db.close();
            resolve({ version: db.version, counts });
          };
        };
      }),
    [...Object.keys(stores), 'prep_library', 'trip_prep_records'],
  );
  expect(after.version).toBe(30);
  for (const name of Object.keys(stores)) {
    expect(after.counts[name], name).toBe(rows[name].length);
  }
  expect(after.counts.prep_library).toBe(0);
  expect(after.counts.trip_prep_records).toBe(0);
  expect(rows.field_records).toHaveLength(1);

  await openBrief(page);
  await fillDraft(page);
  await saveToLibrary(page, '판 올림 뒤 보관함');
  await page.getByRole('button', { name: '닫기', exact: true }).click();

  await openStorage(page);
  await saveBackupFile(page, info.outputPath('upgraded-backup.zip'), 1);
  await expect(page.getByRole('link', { name: '파일이 저장되지 않았으면 여기를 누르세요' })).toBeVisible();
});
