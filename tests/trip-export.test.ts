import { describe, expect, it } from 'vitest';
import { buildNewTrip } from '../src/content/trip-factory';
import { canonicalJson, digestBytes, type TripDataset } from '../src/contracts/v2/index';
import { RECORD_PHOTO_PREFIX } from '../src/content/record-photo-rules';
import { buildPrintableSchedule, buildTripIcs, buildTripSummary } from '../src/content/trip-export';
import { fixtureAssets } from './fixtures/pilot';

const uuid = () => crypto.randomUUID();

async function syntheticThreeDayTrip(): Promise<TripDataset> {
  const base = buildNewTrip({
    name: '가상 3일 내보내기 여행',
    start: '2033-06-01',
    end: '2033-06-03',
    timeZone: 'Asia/Tokyo',
  });
  const now = '2033-05-01T00:00:00Z';
  const [day1, day2, day3] = base.initialPlan.days;
  const placeId = uuid();
  const placeRev = uuid();
  const bookingId = uuid();
  const bookingRev = uuid();
  const assetId = uuid();
  const assetRev = uuid();
  const photoBytes = Object.values(fixtureAssets)[0];
  const photoHash = await digestBytes(photoBytes);
  const act1Id = uuid();
  const act2Id = uuid();
  const act3Id = uuid();
  const rec1Id = uuid();
  const rec1FixedId = uuid();

  return {
    domainSchemaVersion: 2,
    header: { ...base.header, domainRevision: 3 },
    heads: [
      { tripId: base.tripId, targetKind: 'place', entityId: placeId, revisionId: placeRev, status: 'active' },
      { tripId: base.tripId, targetKind: 'booking', entityId: bookingId, revisionId: bookingRev, status: 'active' },
      { tripId: base.tripId, targetKind: 'asset', entityId: assetId, revisionId: assetRev, status: 'active' },
    ],
    contents: [
      {
        tripId: base.tripId,
        kind: 'place',
        entityId: placeId,
        revisionId: placeRev,
        schemaVersion: 2,
        actor: 'user',
        recordedAt: now,
        commitSeq: 1,
        sourceRefs: [],
        payload: {
          name: '가상 전망대',
          aliases: [],
          placeKind: 'sight',
          dontMiss: [],
          summary: '도시가 내려다보이는 전망대',
          regionIds: [],
          assetRefs: [],
        },
      },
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
          title: '전망대 입장권',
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
          title: '전망대 현장 사진',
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
        contextRefs: [
          { tripId: base.tripId, targetKind: 'place', entityId: placeId, revisionId: placeRev },
          { tripId: base.tripId, targetKind: 'booking', entityId: bookingId, revisionId: bookingRev },
        ],
        stays: [
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            stayId: uuid(),
            baseText: '가상 중앙 호텔',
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
            title: '가상 전망대 방문',
            category: '관광',
            summary: '오전 전망 감상 [숙소 지역: 가상역]',
            menuText: '전망 카페 커피',
            executionMarkers: [],
            sourceFlags: [],
            optional: false,
            time: {
              start: {
                precision: 'local',
                date: '2033-06-01',
                localTime: '10:00',
                timeZone: 'Asia/Tokyo',
                timeZoneStatus: 'confirmed',
              },
              end: {
                precision: 'local',
                date: '2033-06-01',
                localTime: '11:30',
                timeZone: 'Asia/Tokyo',
                timeZoneStatus: 'confirmed',
              },
            },
            placeLinks: [{ placeId, relation: 'visit' }],
            bookingIds: [bookingId],
            taskRefs: [],
          },
          {
            tripId: base.tripId,
            planVersionId: base.initialPlan.planVersionId,
            activityId: act2Id,
            dayId: day2.dayId,
            order: 1,
            title: '시각 없는 산책',
            category: '관광',
            summary: '여유 산책',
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
            activityId: act3Id,
            dayId: day3.dayId,
            order: 1,
            title: '귀국 공항 이동',
            category: '이동',
            summary: '오후 출발',
            executionMarkers: [],
            sourceFlags: [],
            optional: false,
            time: {
              start: {
                precision: 'local',
                date: '2033-06-03',
                localTime: '14:00',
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
        recordId: uuid(),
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
          title: '가상 전망대 방문',
          targetSummary: '가상 전망대 방문',
          outcome: 'visited',
          planVersionId: base.initialPlan.planVersionId,
          activityId: act1Id,
          time: {
            start: {
              precision: 'local',
              date: '2033-06-01',
              localTime: '10:05',
              timeZone: 'Asia/Tokyo',
              timeZoneStatus: 'confirmed',
            },
          },
          note: 'OLD-NOTE',
          placeRef: { tripId: base.tripId, targetKind: 'place', entityId: placeId },
          contextRefs: [{ tripId: base.tripId, targetKind: 'place', entityId: placeId, revisionId: placeRev }],
        },
      },
      {
        tripId: base.tripId,
        recordId: rec1FixedId,
        supersedes: rec1Id,
        kind: 'actual',
        recordedAt: '2033-06-01T02:00:00Z',
        commitSeq: 3,
        sourceRefs: [],
        payload: {
          title: '가상 전망대 방문',
          targetSummary: '가상 전망대 방문',
          outcome: 'visited',
          planVersionId: base.initialPlan.planVersionId,
          activityId: act1Id,
          time: {
            start: {
              precision: 'local',
              date: '2033-06-01',
              localTime: '10:10',
              timeZone: 'Asia/Tokyo',
              timeZoneStatus: 'confirmed',
            },
          },
          note: 'PRIVATE-VISIT-NOTE-777',
          placeRef: { tripId: base.tripId, targetKind: 'place', entityId: placeId },
          contextRefs: [{ tripId: base.tripId, targetKind: 'place', entityId: placeId, revisionId: placeRev }],
        },
      },
    ],
    proposals: [],
  };
}

function parseIcsEvents(ics: string): Record<string, string>[] {
  const unfolded = ics.replace(/\r\n /g, '');
  const lines = unfolded.split('\r\n');
  const events: Record<string, string>[] = [];
  let current: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
    } else if (line === 'END:VEVENT' && current) {
      events.push(current);
      current = null;
    } else if (current) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        current[line.slice(0, idx)] = line.slice(idx + 1);
      }
    }
  }
  return events;
}

describe('trip-export', () => {
  it('일정 인쇄: 3일 일정·장소·숙소를 정리하고 예약 확인번호와 개인 메모는 기본 제외한다', async () => {
    const trip = await syntheticThreeDayTrip();
    const snapshot = canonicalJson(trip);

    const safe = buildPrintableSchedule(trip, { includePrivate: false });
    expect(safe.days).toHaveLength(3);
    expect(safe.days[0].stays[0].baseText).toBe('가상 중앙 호텔');
    expect(safe.days[0].stays[0].bookingSecret).toBeUndefined();
    expect(safe.days[0].items[0].places).toEqual(['가상 전망대']);
    expect(safe.days[0].items[0].bookingSecrets).toEqual([]);
    expect(safe.days[0].items[0].privateNotes).toEqual([]);

    const full = buildPrintableSchedule(trip, { includePrivate: true });
    expect(full.days[0].stays[0].bookingSecret).toBe('PRIVATE-CONF-999');
    expect(full.days[0].items[0].bookingSecrets).toEqual(['PRIVATE-CONF-999']);
    expect(full.days[0].items[0].privateNotes).toEqual(['PRIVATE-NOTE-888']);
    // 저장된 메모의 대괄호 표시는 화면처럼 내보내기에도 나오지 않는다.
    expect(safe.days[0].items[0].summary).toBe('오전 전망 감상');
    expect(buildTripIcs(trip, { includePrivate: false }).ics).not.toContain('숙소 지역');
    expect(canonicalJson(trip)).toBe(snapshot);
  });

  it('캘린더(.ics): 시각 있는 활동만 여행 시간대로 내보내고 다시 읽어 시각·시간대를 확인한다', async () => {
    const trip = await syntheticThreeDayTrip();
    const safe = buildTripIcs(trip, { includePrivate: false });
    expect(safe.includedCount).toBe(2);
    expect(safe.skippedUntimedCount).toBe(1);
    expect(safe.timeZone).toBe('Asia/Tokyo');
    expect(safe.ics).toContain('X-WR-TIMEZONE:Asia/Tokyo');
    expect(safe.ics).not.toContain('PRIVATE-CONF-999');
    expect(safe.ics).not.toContain('PRIVATE-NOTE-888');

    const events = parseIcsEvents(safe.ics);
    expect(events).toHaveLength(2);
    expect(events[0]['DTSTART;TZID=Asia/Tokyo']).toBe('20330601T100000');
    expect(events[0]['DTEND;TZID=Asia/Tokyo']).toBe('20330601T113000');
    expect(events[0].SUMMARY).toBe('가상 전망대 방문');
    expect(events[0].LOCATION).toBe('가상 전망대');
    expect(events[1]['DTSTART;TZID=Asia/Tokyo']).toBe('20330603T140000');
    expect(events[1]['DTEND;TZID=Asia/Tokyo']).toBe('20330603T150000');

    const full = buildTripIcs(trip, { includePrivate: true });
    expect(full.ics).toContain('PRIVATE-CONF-999');
    expect(full.ics).toContain('PRIVATE-NOTE-888');
  });

  it('여행 요약: 정정 체인은 최신본만 모으고 기록 사진을 연결하며 개인 메모는 기본 제외한다', async () => {
    const trip = await syntheticThreeDayTrip();
    const safe = buildTripSummary(trip, { includePrivate: false });
    expect(safe.totalVisits).toBe(1);
    expect(safe.totalPhotos).toBe(1);
    // 방문 기록이 없는 날은 계획 일정이 대신 들어간다.
    expect(safe.days.map((day) => [day.records.length, day.planned.length])).toEqual([
      [1, 0],
      [0, 1],
      [0, 1],
    ]);
    const before = buildTripSummary(
      { ...trip, records: trip.records.filter((r) => r.kind !== 'actual') },
      { includePrivate: true },
    );
    expect(before.totalVisits).toBe(0);
    expect(before.days.map((day) => day.planned.length)).toEqual([1, 1, 1]);
    expect(JSON.stringify(before)).not.toContain('PRIVATE-');
    expect(safe.days[0].records[0].timeLabel).toBe('10:10');
    expect(safe.days[0].records[0].note).toBeUndefined();
    expect(safe.days[0].records[0].photos).toHaveLength(1);

    const full = buildTripSummary(trip, { includePrivate: true });
    expect(full.days[0].records[0].note).toBe('PRIVATE-VISIT-NOTE-777');
  });
});
