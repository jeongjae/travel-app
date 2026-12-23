import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { RepositoryError } from '../src/storage/content-repository';
import { buildNewTrip } from '../src/content/trip-factory';
import { DEFAULT_ACTIVITY_CATEGORY } from '../src/content/activity-details';
import {
  FRIENDLY_CONFLICT_MESSAGE,
  planErrorText,
  reorderEditedActivity,
  runFreshChangePlan,
} from '../src/content/plan-save';
import type { PlanVersion } from '../src/contracts/v2/index';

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

async function fixture() {
  const db = new TravelDB(`plan-save-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  const trip = buildNewTrip({
    name: '가상 편집 저장 여행',
    start: '2032-06-01',
    end: '2032-06-02',
    timeZone: 'Asia/Tokyo',
  });
  await repo.execute(envelope(trip.tripId, 'CreateTrip', { header: trip.header, initialPlan: trip.initialPlan }));
  return { repo, tripId: trip.tripId };
}

function makeItem(
  tripId: string,
  planVersionId: string,
  dayId: string,
  order: number,
  title: string,
  clock?: string,
): PlanVersion['items'][number] {
  return {
    tripId,
    planVersionId,
    activityId: uuid(),
    dayId,
    order,
    title,
    category: DEFAULT_ACTIVITY_CATEGORY,
    time: {
      start: clock
        ? {
            precision: 'local',
            date: '2032-06-01',
            localTime: clock,
            timeZone: 'Asia/Tokyo',
            timeZoneStatus: 'confirmed',
          }
        : { precision: 'unspecified' },
    },
    summary: '',
    optional: false,
    placeLinks: [],
    bookingIds: [],
    taskRefs: [],
    executionMarkers: [],
    sourceFlags: [],
  };
}

describe('U27 일정 저장·시간순 배치·충돌 복구', () => {
  it('G4-02: 직접 수정으로 활동 시각이 앞 활동보다 빨라지면 시간순 자리로 옮기고 시각 없는 활동은 자리를 지킨다', async () => {
    const { repo, tripId } = await fixture();
    const initial = await repo.get(tripId);
    const plan0 = initial.plans[0];
    const dayId = plan0.days[0].dayId;
    const morning = makeItem(tripId, plan0.planVersionId, dayId, 0, '아침 공원', '09:00');
    const lunch = makeItem(tripId, plan0.planVersionId, dayId, 1, '점심 식당', '12:00');
    const untimed = makeItem(tripId, plan0.planVersionId, dayId, 2, '자유 산책');
    const museum = makeItem(tripId, plan0.planVersionId, dayId, 3, '오후 미술관', '15:00');
    await repo.execute(
      envelope(
        tripId,
        'ChangePlan',
        {
          currentPlanVersionId: plan0.planVersionId,
          operations: [morning, lunch, untimed, museum].map((item) => ({ type: 'upsert-item', item })),
          reason: '초기 활동 추가',
        },
        initial.header.domainRevision,
      ),
    );

    const moved = await runFreshChangePlan(repo, tripId, (latest, plan) => {
      const target = plan.items.find((i) => i.activityId === museum.activityId)!;
      const next: PlanVersion['items'][number] = {
        ...target,
        planVersionId: plan.planVersionId,
        time: {
          start: {
            precision: 'local',
            date: '2032-06-01',
            localTime: '11:00',
            timeZone: 'Asia/Tokyo',
            timeZoneStatus: 'confirmed',
          },
        },
      };
      return {
        operations: reorderEditedActivity(next, latest.header, plan),
        reason: '사용자 일정 수정',
      };
    });
    expect(moved).toBe(true);

    const after = await repo.get(tripId);
    const afterPlan = after.plans.find((p) => p.planVersionId === after.header.currentPlanVersionId)!;
    expect(afterPlan.items.sort((a, b) => a.order - b.order).map((i) => i.title)).toEqual([
      '아침 공원',
      '오후 미술관',
      '점심 식당',
      '자유 산책',
    ]);
  });

  it('G1-14: 저장 직전 최신 revision을 읽고 1회 CONFLICT는 자동 재시도하며 지속 충돌은 사용자 안내 문구로 바꾼다', async () => {
    const { repo, tripId } = await fixture();
    const firstDataset = await repo.get(tripId);
    const firstPlan = firstDataset.plans[0];
    const dayId = firstPlan.days[0].dayId;

    // 1) 직전 저장과 맞물려 1회 CONFLICT가 발생하면 최신 revision으로 자동 1회 재시도해 성공한다.
    let calls = 0;
    const origExecute = repo.execute.bind(repo);
    repo.execute = (async (raw: unknown) => {
      calls += 1;
      if (calls === 1) {
        throw new RepositoryError('CONFLICT', '계획이 변경되었습니다.');
      }
      return origExecute(raw);
    }) as typeof repo.execute;

    const ok = await runFreshChangePlan(repo, tripId, (_latest, plan) => ({
      operations: [
        { type: 'upsert-item', item: makeItem(tripId, plan.planVersionId, dayId, 0, '재시도 활동', '10:00') },
      ],
      reason: '사용자 일정 추가',
    }));
    expect(ok).toBe(true);
    expect(calls).toBe(2);

    // 2) 연속 충돌 시 원문 `CONFLICT:`를 노출하지 않는다.
    repo.execute = (async () => {
      throw new RepositoryError('CONFLICT', '계획이 변경되었습니다.');
    }) as typeof repo.execute;
    await expect(
      runFreshChangePlan(repo, tripId, (_latest, plan) => ({
        operations: [
          { type: 'upsert-item', item: makeItem(tripId, plan.planVersionId, dayId, 1, '충돌 활동', '11:00') },
        ],
        reason: '사용자 일정 추가',
      })),
    ).rejects.toThrow(FRIENDLY_CONFLICT_MESSAGE);
    expect(planErrorText(new RepositoryError('CONFLICT', '계획이 변경되었습니다.'))).toBe(FRIENDLY_CONFLICT_MESSAGE);
  });
});
