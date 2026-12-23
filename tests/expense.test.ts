import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { buildNewTrip } from '../src/content/trip-factory';
import { expenseCostSchema, validateTripDataset } from '../src/contracts/v2/index';
import { formatCurrencyTotals, parseExpenseInput, summarizeExpenses } from '../src/content/expense-summary';

const databases: TravelDB[] = [];
afterEach(async () => {
  for (const db of databases.splice(0)) {
    db.close();
    await db.delete();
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
  const db = new TravelDB(`expense-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return repo;
}

async function createTrip(repo: ContentRepository) {
  const base = buildNewTrip({ name: '가상 경비 여행', start: '2033-06-01', end: '2033-06-02' });
  await repo.execute(envelope(base.tripId, 'CreateTrip', { header: base.header, initialPlan: base.initialPlan }));
  return base.tripId;
}

describe('expense', () => {
  it('계약·입력 검증: 5개 통화와 양수 금액만 허용하고 건너뜀 기록의 경비는 거부한다', async () => {
    expect(expenseCostSchema.safeParse({ amount: 1500, currency: 'JPY' }).success).toBe(true);
    expect(expenseCostSchema.safeParse({ amount: 12.5, currency: 'USD' }).success).toBe(true);
    expect(expenseCostSchema.safeParse({ amount: 0, currency: 'KRW' }).success).toBe(false);
    expect(expenseCostSchema.safeParse({ amount: -100, currency: 'KRW' }).success).toBe(false);
    expect(expenseCostSchema.safeParse({ amount: 100, currency: 'GBP' }).success).toBe(false);

    expect(parseExpenseInput('', 'KRW')).toEqual({ ok: true, cost: null });
    expect(parseExpenseInput('1,500', 'JPY')).toEqual({ ok: true, cost: { amount: 1500, currency: 'JPY' } });
    expect(parseExpenseInput('-5', 'USD').ok).toBe(false);
    expect(parseExpenseInput('0.001', 'USD').ok).toBe(false);
    expect(parseExpenseInput('1e3', 'USD').ok).toBe(false);

    const repo = await setup();
    const tripId = await createTrip(repo);
    const before = await repo.get(tripId);
    await expect(
      repo.execute(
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
                title: '건너뛴 활동',
                targetSummary: '건너뛴 활동',
                outcome: 'skipped',
                time: { start: { precision: 'date', date: '2033-06-01' } },
                note: '',
                cost: { amount: 1000, currency: 'KRW' },
                contextRefs: [],
              },
            },
          },
          before.header.domainRevision,
        ),
      ),
    ).rejects.toThrow('건너뜀 기록에는 금액을 넣을 수 없습니다');
  });

  it('입력·정정·삭제와 통화 혼합 합계(정정은 최신 값만 집계)를 정확히 계산한다', async () => {
    const repo = await setup();
    const tripId = await createTrip(repo);
    const rec1 = uuid();
    const rec2 = uuid();
    const rec3 = uuid();

    const add = async (recordId: string, title: string, date: string, cost?: { amount: number; currency: string }) => {
      const trip = await repo.get(tripId);
      await repo.execute(
        envelope(
          tripId,
          'RecordActual',
          {
            record: {
              tripId,
              recordId,
              kind: 'actual',
              sourceRefs: [],
              payload: {
                title,
                targetSummary: title,
                outcome: 'unplanned',
                time: { start: { precision: 'date', date } },
                note: '',
                ...(cost ? { cost } : {}),
                contextRefs: [],
              },
            },
          },
          trip.header.domainRevision,
        ),
      );
    };

    await add(rec1, '점심 라멘', '2033-06-01', { amount: 1500, currency: 'JPY' });
    await add(rec2, '공항 버스', '2033-06-01', { amount: 12000, currency: 'KRW' });
    await add(rec3, '둘째 날 입장권', '2033-06-02', { amount: 25.5, currency: 'USD' });

    // rec1을 1500 JPY → 2000 JPY로 정정
    const rec1Fixed = uuid();
    let trip = await repo.get(tripId);
    await repo.execute(
      envelope(
        tripId,
        'CorrectActual',
        {
          supersedes: rec1,
          record: {
            tripId,
            recordId: rec1Fixed,
            supersedes: rec1,
            kind: 'actual',
            sourceRefs: [],
            payload: {
              title: '점심 라멘',
              targetSummary: '점심 라멘',
              outcome: 'unplanned',
              time: { start: { precision: 'date', date: '2033-06-01' } },
              note: '금액 정정',
              cost: { amount: 2000, currency: 'JPY' },
              contextRefs: [],
            },
          },
        },
        trip.header.domainRevision,
      ),
    );

    trip = await repo.get(tripId);
    let summary = summarizeExpenses(trip.records);
    expect(summary.count).toBe(3);
    expect(formatCurrencyTotals(summary.byDate.get('2033-06-01') ?? [])).toBe('12,000 KRW · 2,000 JPY');
    expect(formatCurrencyTotals(summary.byDate.get('2033-06-02') ?? [])).toBe('25.5 USD');
    expect(formatCurrencyTotals(summary.total)).toBe('12,000 KRW · 2,000 JPY · 25.5 USD');

    // rec1Fixed에서 경비 삭제(cost 생략)
    const rec1Cleared = uuid();
    await repo.execute(
      envelope(
        tripId,
        'CorrectActual',
        {
          supersedes: rec1Fixed,
          record: {
            tripId,
            recordId: rec1Cleared,
            supersedes: rec1Fixed,
            kind: 'actual',
            sourceRefs: [],
            payload: {
              title: '점심 라멘',
              targetSummary: '점심 라멘',
              outcome: 'unplanned',
              time: { start: { precision: 'date', date: '2033-06-01' } },
              note: '금액 삭제',
              contextRefs: [],
            },
          },
        },
        trip.header.domainRevision,
      ),
    );

    trip = await repo.get(tripId);
    summary = summarizeExpenses(trip.records);
    expect(summary.count).toBe(2);
    expect(formatCurrencyTotals(summary.byDate.get('2033-06-01') ?? [])).toBe('12,000 KRW');
    expect(formatCurrencyTotals(summary.total)).toBe('12,000 KRW · 25.5 USD');
  });

  it('경비가 든 여행과 경비 없는 기존 자료 모두 백업·복원 왕복이 통과하고 경비 없는 기록에는 cost 키가 없다', async () => {
    const repo = await setup();
    const tripId = await createTrip(repo);
    let trip = await repo.get(tripId);

    // 경비 없는 기록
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
              title: '무료 공원',
              targetSummary: '무료 공원',
              outcome: 'unplanned',
              time: { start: { precision: 'date', date: '2033-06-01' } },
              note: '',
              contextRefs: [],
            },
          },
        },
        trip.header.domainRevision,
      ),
    );

    trip = await repo.get(tripId);
    const noCostRecord = trip.records[0];
    expect(noCostRecord.kind).toBe('actual');
    if (noCostRecord.kind === 'actual') {
      expect('cost' in noCostRecord.payload).toBe(false);
    }

    // 경비 있는 기록 추가 후 백업·복원 왕복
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
              title: '기념품',
              targetSummary: '기념품',
              outcome: 'unplanned',
              time: { start: { precision: 'date', date: '2033-06-02' } },
              note: '',
              cost: { amount: 3200, currency: 'JPY' },
              contextRefs: [],
            },
          },
        },
        trip.header.domainRevision,
      ),
    );

    const before = await repo.get(tripId);
    expect(() => validateTripDataset(before)).not.toThrow();

    const backup = await repo.createBackup();
    const target = await setup();
    const job = await target.prepareRestore(backup.blob);
    await target.activateRestore(job);
    const restored = await target.get(tripId);
    expect(restored.records).toEqual(before.records);
    expect(formatCurrencyTotals(summarizeExpenses(restored.records).total)).toBe('3,200 JPY');
  });
});
