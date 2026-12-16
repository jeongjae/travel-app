import { Temporal } from '@js-temporal/polyfill';
import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { buildNewTrip } from '../src/content/trip-factory';
import { digestBytes, type TripDataset } from '../src/contracts/v2/index';
import { currentMappings } from '../src/transfer/normalize';
import { tripDeleteBlock, tripTodayDate } from '../src/trip-delete';
import { fixtureAssets, pilotTrip } from './fixtures/pilot';

/** Q4: 아직 가지 않은 여행만 지운다. 가상 여행만 사용한다. */
const databases: TravelDB[] = [];
afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await database.delete();
  }
});

const uuid = () => crypto.randomUUID();
const envelope = (tripId: string, kind: string, payload: unknown) => ({
  format: 'travel-app-command',
  commandVersion: 2,
  normalizationVersion: 'c02',
  tripId,
  requestId: uuid(),
  kind,
  payload,
});
const at = (iso: string) => Temporal.Instant.from(iso);

async function setup() {
  const db = new TravelDB(`trip-delete-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return { db, repo };
}

async function createTrip(repo: ContentRepository, name: string, start: string, end: string) {
  const trip = buildNewTrip({ name, start, end });
  await repo.execute(envelope(trip.tripId, 'CreateTrip', { header: trip.header, initialPlan: trip.initialPlan }));
  return trip.tripId;
}

async function importPilot(repo: ContentRepository, trip: TripDataset) {
  const assets = new Map<string, Uint8Array>();
  for (const bytes of Object.values(fixtureAssets)) {
    assets.set(await digestBytes(bytes), bytes);
  }
  const provenance = {
    packageId: uuid(),
    packageDigest: 'a'.repeat(64),
    lineageId: 'synthetic',
    adapterVersion: '1',
    manifest: {},
    report: {},
    mappings: currentMappings(trip),
  };
  await repo.prepareImport(trip, assets, provenance);
  await repo.execute(
    envelope(trip.header.tripId, 'ImportNewTrip', {
      packageId: provenance.packageId,
      packageDigest: provenance.packageDigest,
    }),
  );
}

async function tripRowCount(db: TravelDB, tripId: string) {
  let count = 0;
  for (const table of db.tables) {
    const rows = await table.toArray();
    count += rows.filter((row) => (row as { tripId?: string }).tripId === tripId).length;
  }
  return count;
}

describe('여행 삭제 판정', () => {
  const header = {
    startDate: '2033-06-01',
    endDate: '2033-06-03',
    timeZoneStatus: 'unknown' as const,
    defaultTimeZone: undefined,
  };
  it('시작일 전만 허용하고 시작일·여행 중·지난 여행은 거절한다', () => {
    expect(tripDeleteBlock(header, '2033-05-31')).toBeUndefined();
    expect(tripDeleteBlock(header, '2033-06-01')).toBe('during');
    expect(tripDeleteBlock(header, '2033-06-03')).toBe('during');
    expect(tripDeleteBlock(header, '2033-06-04')).toBe('past');
  });
  it('확인된 여행 시간대가 있으면 그 시간대의 날짜로 본다', () => {
    const tokyo = { timeZoneStatus: 'confirmed' as const, defaultTimeZone: 'Asia/Tokyo' };
    expect(tripTodayDate(tokyo, at('2033-05-31T16:00:00Z'), 'UTC')).toBe('2033-06-01');
    expect(tripTodayDate({ timeZoneStatus: 'unknown' }, at('2033-05-31T16:00:00Z'), 'UTC')).toBe('2033-05-31');
  });
});

describe('deleteTrip', () => {
  it('시작 전 여행을 지우면 그 여행 행만 사라지고 다른 여행·첨부는 그대로다', async () => {
    const { db, repo } = await setup();
    const pilot = await pilotTrip();
    await importPilot(repo, pilot);
    const keep = pilot.header.tripId;
    const gone = await createTrip(repo, '가상 삭제 여행', '2033-06-01', '2033-06-03');
    const keepRows = await tripRowCount(db, keep);
    const header = (await repo.list()).find((h) => h.tripId === gone)!;

    await repo.deleteTrip(gone, header.domainRevision, at('2033-05-20T00:00:00Z'), 'UTC');

    expect((await repo.list()).map((h) => h.tripId)).toEqual([keep]);
    expect(await tripRowCount(db, gone)).toBe(0);
    expect(await tripRowCount(db, keep)).toBe(keepRows);
    const kept = await repo.get(keep);
    const asset = kept.contents.find((c) => c.kind === 'asset')!;
    expect(await repo.asset(keep, asset.entityId)).toBeTruthy();
  });

  it('첨부가 있는 시작 전 여행도 첨부까지 지운다', async () => {
    const { db, repo } = await setup();
    const pilot = await pilotTrip();
    await importPilot(repo, pilot);
    const tripId = pilot.header.tripId;
    const header = (await repo.list())[0];
    await repo.deleteTrip(tripId, header.domainRevision, at('2026-10-01T00:00:00Z'), 'UTC');
    expect(await repo.list()).toEqual([]);
    expect(await db.table('asset_blobs').count()).toBe(0);
    expect(await tripRowCount(db, tripId)).toBe(0);
  });

  it('여행 중·지난 여행과 오래된 revision은 거절하고 아무것도 지우지 않는다', async () => {
    const { db, repo } = await setup();
    const tripId = await createTrip(repo, '가상 지난 여행', '2033-06-01', '2033-06-03');
    const header = (await repo.list())[0];
    const before = await tripRowCount(db, tripId);
    await expect(repo.deleteTrip(tripId, header.domainRevision, at('2033-06-02T00:00:00Z'), 'UTC')).rejects.toThrow(
      '여행 중은 지울 수 없습니다.',
    );
    await expect(repo.deleteTrip(tripId, header.domainRevision, at('2033-07-01T00:00:00Z'), 'UTC')).rejects.toThrow(
      '다녀온 여행은 지울 수 없습니다.',
    );
    await expect(
      repo.deleteTrip(tripId, header.domainRevision + 1, at('2033-05-01T00:00:00Z'), 'UTC'),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await tripRowCount(db, tripId)).toBe(before);
  });
});
