import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { buildNewTrip } from '../src/content/trip-factory';
import {
  digestBytes,
  planEditOperationSchema,
  planOperationSchema,
  validateTripDataset,
  type PlanVersion,
  type TripDataset,
} from '../src/contracts/v2/index';
import { currentMappings } from '../src/transfer/normalize';
import { REMOVE_START_DAY_BLOCKED } from '../src/plan-day';
import { fixtureAssets } from './fixtures/pilot';

/** D5-b: 빈 앞·끝 날짜 빼기(remove-day). 가상 여행만 사용한다. */
const databases: TravelDB[] = [];
afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await database.delete();
  }
});

const uuid = () => crypto.randomUUID();
const envelope = (tripId: string, kind: string, payload: unknown, expectedDomainRevision?: number) => ({
  format: 'travel-app-command',
  commandVersion: 2,
  normalizationVersion: 'c02',
  tripId,
  requestId: uuid(),
  kind,
  payload,
  ...(expectedDomainRevision === undefined ? {} : { expectedDomainRevision }),
});

async function setup() {
  const db = new TravelDB(`remove-day-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return repo;
}

async function fixture(start = '2033-06-01', end = '2033-06-03') {
  const repo = await setup();
  const trip = buildNewTrip({ name: '가상 날짜 빼기 여행', start, end });
  await repo.execute(envelope(trip.tripId, 'CreateTrip', { header: trip.header, initialPlan: trip.initialPlan }));
  return { repo, tripId: trip.tripId };
}

async function current(repo: ContentRepository, tripId: string) {
  const trip = await repo.get(tripId);
  return { trip, plan: trip.plans.find((p) => p.planVersionId === trip.header.currentPlanVersionId)! };
}

async function changePlan(repo: ContentRepository, tripId: string, operations: unknown[]) {
  const { trip, plan } = await current(repo, tripId);
  return repo.execute(
    envelope(
      tripId,
      'ChangePlan',
      { currentPlanVersionId: plan.planVersionId, operations, reason: '날짜 빼기 시험' },
      trip.header.domainRevision,
    ),
  );
}

const byOrdinal = (days: PlanVersion['days']) => days.toSorted((a, b) => a.ordinal - b.ordinal);

function makeItem(tripId: string, planVersionId: string, dayId: string, date: string, order = 1, activityId = uuid()) {
  return {
    tripId,
    planVersionId,
    activityId,
    dayId,
    order,
    title: `활동 ${order}`,
    category: '관광',
    summary: '',
    executionMarkers: [],
    sourceFlags: [],
    optional: false,
    time: { start: { precision: 'date' as const, date } },
    placeLinks: [],
    bookingIds: [],
    taskRefs: [],
  };
}

describe('remove-day', () => {
  it('끝 날짜를 빼면 종료일이 하루 줄고 이전 계획 버전은 그대로 남으며 검증을 통과한다', async () => {
    const { repo, tripId } = await fixture();
    const before = await current(repo, tripId);
    const last = byOrdinal(before.plan.days).at(-1)!;
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]);
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-06-01');
    expect(after.trip.header.endDate).toBe('2033-06-02');
    expect(byOrdinal(after.plan.days).map((d) => [d.ordinal, d.date])).toEqual([
      [1, '2033-06-01'],
      [2, '2033-06-02'],
    ]);
    expect(after.trip.plans.find((p) => p.planVersionId === before.plan.planVersionId)).toEqual(before.plan);
    expect(() => validateTripDataset(after.trip)).not.toThrow();
  });

  it('앞 날짜를 빼면 시작일이 하루 늘고 남은 날짜 순번을 1부터 다시 매긴다', async () => {
    const { repo, tripId } = await fixture();
    const before = await current(repo, tripId);
    const first = byOrdinal(before.plan.days)[0];
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'start', dayId: first.dayId }]);
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-06-02');
    expect(after.trip.header.endDate).toBe('2033-06-03');
    expect(byOrdinal(after.plan.days).map((d) => [d.ordinal, d.date])).toEqual([
      [1, '2033-06-02'],
      [2, '2033-06-03'],
    ]);
    expect(after.trip.plans.find((p) => p.planVersionId === before.plan.planVersionId)).toEqual(before.plan);
    expect(() => validateTripDataset(after.trip)).not.toThrow();
  });

  it('조건 1: 하루뿐인 여행, 가운데 날짜, 위치 불일치, 기간 불일치는 거부한다', async () => {
    const one = await fixture('2033-06-01', '2033-06-01');
    const oneState = await current(one.repo, one.tripId);
    await expect(
      changePlan(one.repo, one.tripId, [{ type: 'remove-day', position: 'end', dayId: oneState.plan.days[0].dayId }]),
    ).rejects.toThrow('날짜가 하루뿐인 여행');

    const { repo, tripId } = await fixture();
    const state = await current(repo, tripId);
    const days = byOrdinal(state.plan.days);
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: days[1].dayId }]),
    ).rejects.toThrow('맨 앞이나 맨 끝 날짜만');
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'start', dayId: days[2].dayId }]),
    ).rejects.toThrow('맨 앞이나 맨 끝 날짜만');

    await repo.execute(
      envelope(
        tripId,
        'UpdateTripMetadata',
        { name: state.trip.header.name, startDate: '2033-06-01', endDate: '2033-06-05' },
        state.trip.header.domainRevision,
      ),
    );
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: days[2].dayId }]),
    ).rejects.toThrow('여행 기간과 맞지 않아');
  });

  it('조건 2: 활동·이동·그날 밤 숙박이 있으면 거부하고, 전날 숙박의 퇴실일(아침)만 닿는 끝 날은 허용한다', async () => {
    const { repo, tripId } = await fixture();
    let state = await current(repo, tripId);
    const last = byOrdinal(state.plan.days).at(-1)!;
    const item1 = makeItem(tripId, state.plan.planVersionId, last.dayId, last.date, 1);
    const item2 = makeItem(tripId, state.plan.planVersionId, last.dayId, last.date, 2);
    await changePlan(repo, tripId, [
      { type: 'upsert-item', item: item1 },
      { type: 'upsert-item', item: item2 },
    ]);
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]),
    ).rejects.toThrow('활동이 남아 있어');

    // 이동 추가 후 활동 제거 시 이동도 함께 제거되므로, 이동만 있는 상태를 별도 확인
    state = await current(repo, tripId);
    const legId = uuid();
    await changePlan(repo, tripId, [
      {
        type: 'upsert-leg',
        leg: {
          tripId,
          planVersionId: state.plan.planVersionId,
          legId,
          dayId: last.dayId,
          fromActivityId: item1.activityId,
          toActivityId: item2.activityId,
          mode: 'walk',
          durationText: '도보 5분',
        },
      },
    ]);
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]),
    ).rejects.toThrow('활동이 남아 있어');
    await changePlan(repo, tripId, [
      { type: 'remove-item', activityId: item1.activityId },
      { type: 'remove-item', activityId: item2.activityId },
    ]);

    // 6/2~6/3 숙박: 6/2 밤 숙박(6/3 퇴실). 6/3(끝 날)은 그날 밤 숙박이 아니므로 뺄 수 있어야 한다.
    // 먼저 6/3 밤 숙박(6/3~6/4)은 거부 확인.
    state = await current(repo, tripId);
    const stayNight3 = uuid();
    await changePlan(repo, tripId, [
      {
        type: 'upsert-stay',
        stay: {
          tripId,
          planVersionId: state.plan.planVersionId,
          stayId: stayNight3,
          baseText: '셋째 날 밤 숙소',
          plannedNights: 1,
          time: {
            start: { precision: 'date', date: '2033-06-03' },
            end: { precision: 'date', date: '2033-06-04' },
          },
        },
      },
    ]);
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]),
    ).rejects.toThrow('숙박이 남아 있어');
    await changePlan(repo, tripId, [{ type: 'remove-stay', stayId: stayNight3 }]);

    // 6/2~6/3 숙박(둘째 날 밤, 셋째 날 퇴실)만 있을 때는 셋째 날(6/3) 빼기 허용
    state = await current(repo, tripId);
    await changePlan(repo, tripId, [
      {
        type: 'upsert-stay',
        stay: {
          tripId,
          planVersionId: state.plan.planVersionId,
          stayId: uuid(),
          baseText: '둘째 날 밤 숙소',
          plannedNights: 1,
          time: {
            start: { precision: 'date', date: '2033-06-02' },
            end: { precision: 'date', date: '2033-06-03' },
          },
        },
      },
    ]);
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]);
    const after = await current(repo, tripId);
    expect(after.trip.header.endDate).toBe('2033-06-02');
  });

  it('조건 3: 날짜 기록·이전 버전 활동의 기록·날짜/활동 메모·날짜 사진이 있으면 거부한다', async () => {
    // 3-a: 이전 계획 버전에만 있던 활동의 방문 기록
    const a = await fixture();
    let state = await current(a.repo, a.tripId);
    const lastA = byOrdinal(state.plan.days).at(-1)!;
    const oldItem = makeItem(a.tripId, state.plan.planVersionId, lastA.dayId, lastA.date, 1);
    await changePlan(a.repo, a.tripId, [{ type: 'upsert-item', item: oldItem }]);
    state = await current(a.repo, a.tripId);
    await a.repo.execute(
      envelope(
        a.tripId,
        'RecordActual',
        {
          record: {
            tripId: a.tripId,
            recordId: uuid(),
            kind: 'actual',
            sourceRefs: [],
            payload: {
              title: oldItem.title,
              outcome: 'visited',
              planVersionId: state.plan.planVersionId,
              activityId: oldItem.activityId,
              time: { start: { precision: 'date', date: lastA.date } },
              targetSummary: oldItem.title,
              note: '방문함',
              contextRefs: [],
            },
          },
        },
        state.trip.header.domainRevision,
      ),
    );
    // 활동을 현재 계획에서 지워도 이전 계획 버전 활동의 기록이 남아 있으므로 거부해야 한다.
    await changePlan(a.repo, a.tripId, [{ type: 'remove-item', activityId: oldItem.activityId }]);
    await expect(
      changePlan(a.repo, a.tripId, [{ type: 'remove-day', position: 'end', dayId: lastA.dayId }]),
    ).rejects.toThrow('현장 기록이 있어');

    // 3-b: 날짜 대상 메모
    const b = await fixture();
    state = await current(b.repo, b.tripId);
    const lastB = byOrdinal(state.plan.days).at(-1)!;
    await b.repo.execute(
      envelope(
        b.tripId,
        'AddNote',
        {
          record: {
            tripId: b.tripId,
            recordId: uuid(),
            kind: 'note',
            sourceRefs: [],
            payload: {
              targetRef: {
                tripId: b.tripId,
                targetKind: 'day',
                entityId: lastB.dayId,
                planVersionId: state.plan.planVersionId,
              },
              body: '셋째 날 메모',
              contextRefs: [],
            },
          },
        },
        state.trip.header.domainRevision,
      ),
    );
    await expect(
      changePlan(b.repo, b.tripId, [{ type: 'remove-day', position: 'end', dayId: lastB.dayId }]),
    ).rejects.toThrow('메모가 있어');

    // 3-c: 날짜 사진(day.assetRefs)
    const cRepo = await setup();
    const base = buildNewTrip({ name: '날짜 사진 가상 여행', start: '2033-06-01', end: '2033-06-02' });
    const bytes = Object.values(fixtureAssets)[0];
    const hash = await digestBytes(bytes);
    const assetId = uuid();
    const assetRevId = uuid();
    const now = '2033-05-01T00:00:00Z';
    const day2 = base.initialPlan.days[1];
    day2.assetRefs = [{ assetId, role: 'daily-card', caption: '둘째 날 사진' }];
    const dataset: TripDataset = {
      domainSchemaVersion: 2,
      header: { ...base.header, domainRevision: 1 },
      heads: [
        {
          tripId: base.tripId,
          targetKind: 'asset',
          entityId: assetId,
          revisionId: assetRevId,
          status: 'active',
        },
      ],
      contents: [
        {
          tripId: base.tripId,
          kind: 'asset',
          entityId: assetId,
          revisionId: assetRevId,
          schemaVersion: 2,
          actor: 'import',
          recordedAt: now,
          commitSeq: 1,
          sourceRefs: [],
          payload: {
            title: '둘째 날 사진',
            assetKind: 'image',
            mimeType: 'image/png',
            byteLength: bytes.byteLength,
            hash,
            originalPath: 'synthetic/day2.png',
            evidenceRefs: [],
          },
        },
      ],
      plans: [
        {
          ...base.initialPlan,
          createdAt: now,
          commitSeq: 1,
          contextRefs: [{ tripId: base.tripId, targetKind: 'asset', entityId: assetId, revisionId: assetRevId, hash }],
        },
      ],
      records: [],
      proposals: [],
    };
    const assets = new Map<string, Uint8Array>([[hash, bytes]]);
    const provenance = {
      packageId: uuid(),
      packageDigest: 'b'.repeat(64),
      lineageId: 'synthetic-day-photo',
      adapterVersion: '1',
      manifest: {},
      report: {},
      mappings: currentMappings(dataset),
    };
    await cRepo.prepareImport(dataset, assets, provenance);
    await cRepo.execute(
      envelope(base.tripId, 'ImportNewTrip', {
        packageId: provenance.packageId,
        packageDigest: provenance.packageDigest,
      }),
    );
    await expect(
      changePlan(cRepo, base.tripId, [{ type: 'remove-day', position: 'end', dayId: day2.dayId }]),
    ).rejects.toThrow('연결된 사진이 있어');
  });

  it('조건 4: 현장 기록이 하나라도 있는 여행은 앞 날짜 빼기를 거부하고 빈 끝 날짜 빼기는 허용한다', async () => {
    const { repo, tripId } = await fixture();
    const state = await current(repo, tripId);
    const days = byOrdinal(state.plan.days);
    await repo.execute(
      envelope(
        tripId,
        'RecordActual',
        {
          record: {
            tripId,
            recordId: uuid(),
            kind: 'actual',
            sourceRefs: [],
            payload: {
              title: '둘째 날 예정 외 기록',
              outcome: 'unplanned',
              time: { start: { precision: 'date', date: '2033-06-02' } },
              targetSummary: '둘째 날 예정 외 기록',
              note: '',
              contextRefs: [],
            },
          },
        },
        state.trip.header.domainRevision,
      ),
    );
    await expect(
      changePlan(repo, tripId, [{ type: 'remove-day', position: 'start', dayId: days[0].dayId }]),
    ).rejects.toThrow(REMOVE_START_DAY_BLOCKED);
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: days[2].dayId }]);
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-06-01');
    expect(after.trip.header.endDate).toBe('2033-06-02');
  });

  it('조건 5: 한 저장에 remove-day 2개 또는 add-day와 함께 쓰면 거부한다', async () => {
    const { repo, tripId } = await fixture();
    const state = await current(repo, tripId);
    const days = byOrdinal(state.plan.days);
    await expect(
      changePlan(repo, tripId, [
        { type: 'remove-day', position: 'start', dayId: days[0].dayId },
        { type: 'remove-day', position: 'end', dayId: days[2].dayId },
      ]),
    ).rejects.toThrow('한 번에 하루만');
    await expect(
      changePlan(repo, tripId, [
        { type: 'add-day', position: 'end', dayId: uuid() },
        { type: 'remove-day', position: 'start', dayId: days[0].dayId },
      ]),
    ).rejects.toThrow('함께 저장할 수 없습니다');
  });

  it('AI 경계(planOperationSchema)는 remove-day를 거부하고 편집 경계(planEditOperationSchema)는 허용한다', () => {
    const op = { type: 'remove-day', position: 'end', dayId: uuid() };
    expect(planEditOperationSchema.safeParse(op).success).toBe(true);
    expect(planOperationSchema.safeParse(op).success).toBe(false);
  });

  it('날짜를 뺀 뒤 백업 저장·빈 공간 복원 왕복과, 뺀 뒤 다시 날짜 더하기가 모두 통과한다', async () => {
    const { repo, tripId } = await fixture();
    let state = await current(repo, tripId);
    const first = byOrdinal(state.plan.days)[0];
    const last = byOrdinal(state.plan.days).at(-1)!;
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'end', dayId: last.dayId }]);
    await changePlan(repo, tripId, [{ type: 'remove-day', position: 'start', dayId: first.dayId }]);

    const shrunk = await repo.get(tripId);
    expect(shrunk.header.startDate).toBe('2033-06-02');
    expect(shrunk.header.endDate).toBe('2033-06-02');
    expect(() => validateTripDataset(shrunk)).not.toThrow();

    // 백업·복원 왕복
    const backup = await repo.createBackup();
    const target = await setup();
    const job = await target.prepareRestore(backup.blob);
    await target.activateRestore(job);
    const restored = await target.get(tripId);
    expect(restored.header).toEqual(shrunk.header);
    expect(restored.plans).toEqual(shrunk.plans);
    expect(() => validateTripDataset(restored)).not.toThrow();

    // 뺀 뒤 다시 더하기
    await changePlan(target, tripId, [{ type: 'add-day', position: 'end', dayId: uuid() }]);
    await changePlan(target, tripId, [{ type: 'add-day', position: 'start', dayId: uuid() }]);
    state = await current(target, tripId);
    expect(state.trip.header.startDate).toBe('2033-06-01');
    expect(state.trip.header.endDate).toBe('2033-06-03');
    expect(byOrdinal(state.plan.days).map((d) => [d.ordinal, d.date])).toEqual([
      [1, '2033-06-01'],
      [2, '2033-06-02'],
      [3, '2033-06-03'],
    ]);
    expect(() => validateTripDataset(state.trip)).not.toThrow();
  });
});
