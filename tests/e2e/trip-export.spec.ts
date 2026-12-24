import { mkdirSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { buildNewTrip } from '../../src/content/trip-factory';
import { digestBytes, type TripDataset } from '../../src/contracts/v2/index';
import { RECORD_PHOTO_PREFIX } from '../../src/content/record-photo-rules';
import { buildPackage } from '../../src/transfer/package';
import { openMore } from './helpers/nav';
import { fixtureAssets } from '../fixtures/pilot';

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

async function importExportFixture(page: Page) {
  const base = buildNewTrip({
    name: '가상 3일 내보내기 여행',
    start: '2033-06-01',
    end: '2033-06-03',
    timeZone: 'Asia/Tokyo',
  });
  const now = '2033-05-01T00:00:00Z';
  const [day1, day2, day3] = base.initialPlan.days;
  const bookingId = crypto.randomUUID();
  const bookingRev = crypto.randomUUID();
  const assetId = crypto.randomUUID();
  const assetRev = crypto.randomUUID();
  const act1Id = crypto.randomUUID();
  const rec1Id = crypto.randomUUID();
  const photoBytes = Object.values(fixtureAssets)[0];
  const photoHash = await digestBytes(photoBytes);

  const dataset: TripDataset = {
    domainSchemaVersion: 2,
    header: { ...base.header, domainRevision: 2 },
    heads: [
      { tripId: base.tripId, targetKind: 'booking', entityId: bookingId, revisionId: bookingRev, status: 'active' },
      { tripId: base.tripId, targetKind: 'asset', entityId: assetId, revisionId: assetRev, status: 'active' },
    ],
    contents: [
      {
        tripId: base.tripId,
        kind: 'booking',
        entityId: bookingId,
        revisionId: bookingRev,
        schemaVersion: 2,
        actor: 'user',
        recordedAt: now,
        commitSeq: 1,
        sourceRefs: [],
        payload: {
          type: 'ticket',
          title: '가상 예약',
          status: 'confirmed',
          sourceStatusRaw: 'confirmed',
          activityIds: [act1Id],
          planVersionId: base.initialPlan.planVersionId,
          time: { start: { precision: 'date', date: '2033-06-01' } },
          actionTiming: { precision: 'unspecified' },
          privateDetails: { confirmationCode: 'PRIVATE-CONF-999' },
        },
      },
      {
        tripId: base.tripId,
        kind: 'asset',
        entityId: assetId,
        revisionId: assetRev,
        schemaVersion: 2,
        actor: 'user',
        recordedAt: now,
        commitSeq: 2,
        sourceRefs: [],
        payload: {
          title: '현장 표본 사진',
          assetKind: 'image',
          mimeType: 'image/png',
          byteLength: photoBytes.byteLength,
          hash: photoHash,
          originalPath: 'synthetic/photo.png',
          usage: `${RECORD_PHOTO_PREFIX}${rec1Id}`,
          evidenceRefs: [],
        },
      },
    ],
    plans: [
      {
        ...base.initialPlan,
        createdAt: now,
        commitSeq: 1,
        contextRefs: [{ tripId: base.tripId, targetKind: 'booking', entityId: bookingId, revisionId: bookingRev }],
        stays: [
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            stayId: crypto.randomUUID(),
            baseText: '가상 항구 호텔',
            plannedNights: 2,
            bookingId,
            time: {
              start: { precision: 'date', date: '2033-06-01' },
              end: { precision: 'date', date: '2033-06-03' },
            },
          },
        ],
        items: [
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            activityId: act1Id,
            dayId: day1.dayId,
            order: 1,
            title: '가상 아침 시장',
            category: '식사',
            summary: '아침 식사와 구경',
            executionMarkers: [],
            sourceFlags: [],
            optional: false,
            time: {
              start: {
                precision: 'local',
                date: '2033-06-01',
                localTime: '09:00',
                timeZone: 'Asia/Tokyo',
                timeZoneStatus: 'confirmed',
              },
              end: {
                precision: 'local',
                date: '2033-06-01',
                localTime: '10:30',
                timeZone: 'Asia/Tokyo',
                timeZoneStatus: 'confirmed',
              },
            },
            placeLinks: [],
            bookingIds: [bookingId],
            taskRefs: [],
          },
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            activityId: crypto.randomUUID(),
            dayId: day2.dayId,
            order: 1,
            title: '시각 없는 산책',
            category: '관광',
            summary: '여유 일정',
            executionMarkers: [],
            sourceFlags: [],
            optional: false,
            time: { start: { precision: 'date', date: '2033-06-02' } },
            placeLinks: [],
            bookingIds: [],
            taskRefs: [],
          },
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            activityId: crypto.randomUUID(),
            dayId: day3.dayId,
            order: 1,
            title: '공항 출발',
            category: '이동',
            summary: '',
            executionMarkers: [],
            sourceFlags: [],
            optional: false,
            time: {
              start: {
                precision: 'local',
                date: '2033-06-03',
                localTime: '15:00',
                timeZone: 'Asia/Tokyo',
                timeZoneStatus: 'confirmed',
              },
            },
            placeLinks: [],
            bookingIds: [],
            taskRefs: [],
          },
        ],
      },
    ],
    records: [
      {
        tripId: base.tripId,
        recordId: crypto.randomUUID(),
        kind: 'note',
        recordedAt: now,
        commitSeq: 1,
        sourceRefs: [],
        payload: {
          targetRef: {
            tripId: base.tripId,
            targetKind: 'activity',
            entityId: act1Id,
            planVersionId: base.initialPlan.planVersionId,
          },
          body: 'PRIVATE-NOTE-888',
          contextRefs: [],
        },
      },
      {
        tripId: base.tripId,
        recordId: rec1Id,
        kind: 'actual',
        recordedAt: now,
        commitSeq: 2,
        sourceRefs: [],
        payload: {
          title: '가상 아침 시장',
          targetSummary: '가상 아침 시장',
          outcome: 'visited',
          planVersionId: base.initialPlan.planVersionId,
          activityId: act1Id,
          time: {
            start: {
              precision: 'local',
              date: '2033-06-01',
              localTime: '09:15',
              timeZone: 'Asia/Tokyo',
              timeZoneStatus: 'confirmed',
            },
          },
          note: 'PRIVATE-VISIT-NOTE-777',
          contextRefs: [{ tripId: base.tripId, targetKind: 'booking', entityId: bookingId, revisionId: bookingRev }],
        },
      },
    ],
    proposals: [],
  };

  const assets = new Map<string, Uint8Array>([[photoHash, photoBytes]]);
  const packaged = await buildPackage(dataset, assets, {
    sourceRepository: 'synthetic/export',
    sourceCommit: 'fictional-only',
    lineageId: 'synthetic-export',
    adapterVersion: '1',
    normalizationVersion: '2',
  });

  await page.goto('/?workspace=content');
  await page.getByLabel('여행 파일 가져오기', { exact: false }).setInputFiles({
    name: 'synthetic-export.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(await packaged.blob.arrayBuffer()),
  });
  await page.getByRole('button', { name: '여행에 추가', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '가상 3일 내보내기 여행', exact: true })).toBeVisible();
}

test('더보기 → 내보내기: 일정 인쇄(A4), 캘린더(.ics), 여행 요약(사진)과 비공개 기본 제외', async ({ page }) => {
  await importExportFixture(page);
  await openMore(page, '내보내기');
  await expect(page.getByRole('heading', { level: 2, name: '내보내기', exact: true })).toBeVisible();

  // 1. 일정 인쇄 미리보기: 기본 비공개 제외 → 체크 시 포함 + A4 인쇄 폭 넘침 없음
  const scheduleSheet = page.getByLabel('일정 인쇄 미리보기');
  await expect(scheduleSheet).toContainText('가상 아침 시장');
  await expect(scheduleSheet).toContainText('가상 항구 호텔');
  await expect(scheduleSheet).not.toContainText('PRIVATE-CONF-999');
  await expect(scheduleSheet).not.toContainText('PRIVATE-NOTE-888');

  await page.getByLabel('예약 확인번호·개인 메모 포함').check();
  await expect(scheduleSheet).toContainText('PRIVATE-CONF-999');
  await expect(scheduleSheet).toContainText('PRIVATE-NOTE-888');
  await page.getByLabel('예약 확인번호·개인 메모 포함').uncheck();

  await page.emulateMedia({ media: 'print' });
  // 하단 탭은 인쇄물에 나오지 않는다.
  await expect(page.locator('.journey-bottomnav')).toBeHidden();
  expect(await page.locator('.export-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.emulateMedia({ media: 'screen' });
  if (process.env.EXPORT_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    mkdirSync('docs/design/next3-export', { recursive: true });
    await page.screenshot({ path: 'docs/design/next3-export/export-schedule-m.png', fullPage: false });
  }

  // 2. 캘린더(.ics): 시각 없는 활동 수 안내 + .ics 내려받기 내용 확인
  await page.getByRole('tab', { name: '캘린더(.ics)', exact: true }).click();
  await expect(page.getByText('시각이 없는 활동 1건은 캘린더 파일에서 빠집니다.')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '캘린더 파일(.ics) 내려받기', exact: true }).click(),
  ]);
  const path = await download.path();
  expect(path).toBeTruthy();
  const icsText = readFileSync(path!, 'utf8');
  expect(icsText).toContain('BEGIN:VCALENDAR');
  expect(icsText).toContain('DTSTART;TZID=Asia/Tokyo:20330601T090000');
  expect(icsText).toContain('SUMMARY:가상 아침 시장');
  expect(icsText).not.toContain('PRIVATE-CONF-999');
  if (process.env.EXPORT_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    await page.screenshot({ path: 'docs/design/next3-export/export-ics-m.png', fullPage: false });
  }

  // 3. 여행 요약: 방문 기록 + 사진 표시 + 비공개 메모 기본 제외 + A4 인쇄 폭 확인
  await page.getByRole('tab', { name: '여행 요약', exact: true }).click();
  const summarySheet = page.getByLabel('여행 요약 미리보기');
  await expect(summarySheet).toContainText('가상 아침 시장');
  await expect(summarySheet).not.toContainText('PRIVATE-VISIT-NOTE-777');
  await expect(summarySheet.locator('.export-photo-grid img').first()).toBeVisible();
  // 인쇄할 때 화면 밖 사진이 빠지지 않게 미리 읽는다.
  await expect(summarySheet.locator('.export-photo-grid img').first()).toHaveAttribute('loading', 'eager');
  // 방문 기록이 없는 날은 계획 일정이 보인다.
  await expect(summarySheet).toContainText('시각 없는 산책');
  if (process.env.EXPORT_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    await page.screenshot({ path: 'docs/design/next3-export/export-summary-m.png', fullPage: false });
  }

  await page.emulateMedia({ media: 'print' });
  expect(await page.locator('.export-sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.emulateMedia({ media: 'screen' });
  if (process.env.EXPORT_CAPTURE === '1' && (page.viewportSize()?.width ?? 0) < 600) {
    mkdirSync('docs/design/next3-export', { recursive: true });
    await page.screenshot({ path: 'docs/design/next3-export/export-schedule-m.png', fullPage: false });
  }
});
