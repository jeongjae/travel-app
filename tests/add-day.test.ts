import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { buildNewTrip } from '../src/content/trip-factory';
import { planEditOperationSchema, planOperationSchema, validateTripDataset } from '../src/contracts/v2/index';
import { emptyPlanDay } from '../src/plan-day';
import { buildSelection, computeUpdate, exportPlan } from '../src/plan-update';
import { check } from './plan-import-helpers';
import { partialUpdate, ready } from './plan-update-helpers';

/** T-D5-1: 여행 앞·끝에 날짜 하루 더하기(add-day). 가상 여행만 사용한다. */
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
  const db = new TravelDB(`add-day-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return repo;
}

async function fixture() {
  const repo = await setup();
  const trip = buildNewTrip({ name: '가상 날짜 더하기 여행', start: '2033-06-01', end: '2033-06-03' });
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
      { currentPlanVersionId: plan.planVersionId, operations, reason: '날짜 더하기' },
      trip.header.domainRevision,
    ),
  );
}

const addDay = (repo: ContentRepository, tripId: string, position: 'start' | 'end', dayId: string = uuid()) =>
  changePlan(repo, tripId, [{ type: 'add-day', position, dayId }]);

const byOrdinal = (days: { ordinal: number; date: string; dayId: string }[]) =>
  days.toSorted((a, b) => a.ordinal - b.ordinal);

describe('add-day', () => {
  it('끝에 더하면 종료일 + 1일, 가장 큰 순번 + 1의 빈 날짜가 생기고 종료일이 같이 바뀐다', async () => {
    const { repo, tripId } = await fixture();
    const before = await current(repo, tripId);
    const dayId = uuid();
    await addDay(repo, tripId, 'end', dayId);
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-06-01');
    expect(after.trip.header.endDate).toBe('2033-06-04');
    const added = after.plan.days.find((d) => d.dayId === dayId)!;
    expect(added).toEqual(
      emptyPlanDay({ tripId, planVersionId: after.plan.planVersionId, dayId, ordinal: 4, date: '2033-06-04' }),
    );
    for (const day of before.plan.days) {
      const kept = after.plan.days.find((d) => d.dayId === day.dayId)!;
      expect({ ...kept, planVersionId: day.planVersionId }).toEqual(day);
    }
    const old = after.trip.plans.find((p) => p.planVersionId === before.plan.planVersionId)!;
    expect(old).toEqual(before.plan);
    expect(() => validateTripDataset(after.trip)).not.toThrow();
  });

  it('앞에 더하면 시작일 − 1일이 순번 1이 되고 새 버전의 기존 순번만 +1 된다', async () => {
    const { repo, tripId } = await fixture();
    const before = await current(repo, tripId);
    const dayId = uuid();
    await addDay(repo, tripId, 'start', dayId);
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-05-31');
    expect(after.trip.header.endDate).toBe('2033-06-03');
    expect(byOrdinal(after.plan.days).map((d) => [d.ordinal, d.date])).toEqual([
      [1, '2033-05-31'],
      [2, '2033-06-01'],
      [3, '2033-06-02'],
      [4, '2033-06-03'],
    ]);
    expect(byOrdinal(after.plan.days)[0].dayId).toBe(dayId);
    for (const day of before.plan.days) {
      const kept = after.plan.days.find((d) => d.dayId === day.dayId)!;
      expect({ ...kept, planVersionId: day.planVersionId, ordinal: day.ordinal }).toEqual(day);
      expect(kept.ordinal).toBe(day.ordinal + 1);
    }
    const old = after.trip.plans.find((p) => p.planVersionId === before.plan.planVersionId)!;
    expect(old).toEqual(before.plan);
    expect(() => validateTripDataset(after.trip)).not.toThrow();
  });

  it('같은 dayId, 한 번에 둘, 날짜 한도 초과는 거부하고 저장하지 않는다', async () => {
    const { repo, tripId } = await fixture();
    const { trip, plan } = await current(repo, tripId);
    await expect(addDay(repo, tripId, 'end', plan.days[0].dayId)).rejects.toThrow('같은 날짜 ID');
    await expect(
      changePlan(repo, tripId, [
        { type: 'add-day', position: 'end', dayId: uuid() },
        { type: 'add-day', position: 'start', dayId: uuid() },
      ]),
    ).rejects.toThrow('하루만');
    const after = await current(repo, tripId);
    expect(after.trip.header).toEqual(trip.header);

    const full = await setup();
    const long = buildNewTrip({ name: '가상 긴 여행', start: '2030-01-01', end: '2040-01-08' });
    expect(long.initialPlan.days).toHaveLength(3660);
    await full.execute(envelope(long.tripId, 'CreateTrip', { header: long.header, initialPlan: long.initialPlan }));
    await expect(addDay(full, long.tripId, 'end')).rejects.toThrow('3660');
  });

  it('현장 기록이 있으면 앞에는 더할 수 없고 끝에는 더할 수 있다', async () => {
    const { repo, tripId } = await fixture();
    const { trip } = await current(repo, tripId);
    await repo.execute(
      envelope(
        tripId,
        'AddNote',
        {
          record: {
            tripId,
            recordId: uuid(),
            kind: 'note',
            sourceRefs: [],
            payload: {
              targetRef: { tripId, targetKind: 'trip', entityId: tripId },
              body: '가상 메모',
              contextRefs: [],
            },
          },
        },
        trip.header.domainRevision,
      ),
    );
    await expect(addDay(repo, tripId, 'start')).rejects.toThrow('기록이 있는 여행은 앞에 날짜를 더할 수 없습니다.');
    await addDay(repo, tripId, 'end');
    const after = await current(repo, tripId);
    expect(after.trip.header.startDate).toBe('2033-06-01');
    expect(after.trip.header.endDate).toBe('2033-06-04');
    expect(after.trip.records).toHaveLength(1);
  });

  it('지금 계획의 날짜가 기간과 맞지 않으면 고치지 않고 거부한다', async () => {
    const { repo, tripId } = await fixture();
    const { trip } = await current(repo, tripId);
    await repo.execute(
      envelope(
        tripId,
        'UpdateTripMetadata',
        { name: trip.header.name, startDate: '2033-06-01', endDate: '2033-06-05' },
        trip.header.domainRevision,
      ),
    );
    await expect(addDay(repo, tripId, 'end')).rejects.toThrow('여행 기간과 맞지 않아');
    await expect(addDay(repo, tripId, 'start')).rejects.toThrow('여행 기간과 맞지 않아');
    const after = await current(repo, tripId);
    expect(after.trip.header.endDate).toBe('2033-06-05');
    expect(after.plan.days).toHaveLength(3);
  });

  it('계획 편집 연산에만 있고 변경안·AI 경계(planOperationSchema)는 거부한다', () => {
    const operation = { type: 'add-day', position: 'end', dayId: uuid() };
    expect(planEditOperationSchema.safeParse(operation).success).toBe(true);
    expect(planEditOperationSchema.safeParse({ ...operation, position: 'middle' }).success).toBe(false);
    expect(planOperationSchema.safeParse(operation).success).toBe(false);
  });

  it('더한 여행을 전체 백업 뒤 빈 공간에 복원하면 날짜·기간·계획 이력이 같다', async () => {
    const { repo, tripId } = await fixture();
    await addDay(repo, tripId, 'start');
    await addDay(repo, tripId, 'end');
    const expected = await repo.get(tripId);
    const backup = await repo.createBackup();
    const target = await setup();
    const job = await target.prepareRestore(backup.blob);
    await target.activateRestore(job);
    const restored = await target.get(tripId);
    expect(restored.header).toEqual(expected.header);
    expect(restored.plans).toEqual(expected.plans);
    expect(restored.header.startDate).toBe('2033-05-31');
    expect(restored.header.endDate).toBe('2033-06-04');
  });

  it('더한 날짜는 AI 내보내기 글에 빈 날짜로 나오고, 그 글에 활동을 넣어 AI로 수정하기로 적용할 수 있다', async () => {
    const { repo, tripId } = await fixture();
    const dayId = uuid();
    await addDay(repo, tripId, 'end', dayId);
    const before = await current(repo, tripId);
    const exported = exportPlan({ header: before.trip.header, plan: before.plan });
    expect(exported.text).toContain('2033-06-04');
    expect(exported.counts.days).toBe(4);
    const text = partialUpdate(exported.text, {
      days: [{ heading: '2033-06-04', rows: ['|  | 10:00 | 가상 새날 산책 | 관광 |  |  |  |  |'] }],
    });
    const plan = { header: before.trip.header, plan: before.plan };
    const result = ready(computeUpdate(check(text), plan));
    expect(result.changes.map((change) => change.kind)).toEqual(['add']);
    const picked = buildSelection(result, new Set(result.changes.map((change) => change.key)), plan);
    if (!picked.ok) {
      throw new Error(picked.problems.join(' '));
    }
    await changePlan(repo, tripId, picked.operations);
    const after = await current(repo, tripId);
    const added = after.plan.items.filter((item) => item.dayId === dayId);
    expect(added.map((item) => item.title)).toEqual(['가상 새날 산책']);
  });
});
