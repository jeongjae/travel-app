import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { digestBytes, type FieldRecord, type TripDataset } from '../src/contracts/v2/index';
import { currentMappings } from '../src/transfer/normalize';
import { addRecordPhoto, removeRecordPhoto } from '../src/content/record-photo';
import { isRecordPhotoAsset, recordPhotos } from '../src/content/record-photo-rules';
import { command } from '../src/content/ui';
import { fixtureAssets, pilotTrip } from './fixtures/pilot';

/** G1-08 방문 기록 사진. 가상 여행만 사용한다. */

const databases: TravelDB[] = [];
afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await database.delete();
  }
});
const uuid = () => crypto.randomUUID();

async function setup() {
  const db = new TravelDB(`place-photo-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return repo;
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
  await repo.execute({
    format: 'travel-app-command',
    commandVersion: 2,
    normalizationVersion: 'c02',
    tripId: trip.header.tripId,
    requestId: uuid(),
    kind: 'ImportNewTrip',
    payload: { packageId: provenance.packageId, packageDigest: provenance.packageDigest },
  });
}

async function fixture() {
  const repo = await setup();
  const pilot = await pilotTrip();
  await importPilot(repo, pilot);
  const tripId = pilot.header.tripId;
  return { repo, tripId };
}

type Actual = Extract<FieldRecord, { kind: 'actual' }>;

async function addActual(
  repo: ContentRepository,
  tripId: string,
  outcome: 'unplanned' | 'skipped',
  supersedes?: string,
) {
  const trip = await repo.get(tripId);
  const recordId = uuid();
  const record = {
    tripId,
    recordId,
    kind: 'actual' as const,
    sourceRefs: [],
    ...(supersedes ? { supersedes } : {}),
    payload: {
      title: '가상 산책',
      targetSummary: '',
      outcome,
      time: { start: { precision: 'unspecified' as const } },
      note: '',
      contextRefs: [],
    },
  };
  await repo.execute(
    command(
      tripId,
      supersedes ? 'CorrectActual' : 'RecordActual',
      supersedes ? { supersedes, record } : { record },
      trip.header.domainRevision,
    ),
  );
  return (await repo.timeline(tripId)).find((r) => r.recordId === recordId) as Actual;
}

const photo = (seed: string) => ({
  original: new Blob([new TextEncoder().encode(`original ${seed}`)], { type: 'image/jpeg' }),
  thumbnail: new Blob([new TextEncoder().encode(`thumbnail ${seed}`)], { type: 'image/jpeg' }),
});

async function photosOf(repo: ContentRepository, tripId: string, recordId: string) {
  const trip: TripDataset = await repo.get(tripId);
  return recordPhotos(trip.records, trip.contents, trip.heads, recordId);
}

describe('방문 기록 사진', () => {
  it('원본·썸네일을 붙이고, 5장까지만 받고, 빼면 사라진다', async () => {
    const { repo, tripId } = await fixture();
    const record = await addActual(repo, tripId, 'unplanned');
    for (let n = 0; n < 5; n++) {
      await addRecordPhoto(repo, record, photo(String(n)));
    }
    let photos = await photosOf(repo, tripId, record.recordId);
    expect(photos).toHaveLength(5);
    expect(photos.every((p) => p.thumbnail)).toBe(true);
    await expect(addRecordPhoto(repo, record, photo('6'))).rejects.toThrow('5장');
    await removeRecordPhoto(repo, photos[0].original);
    photos = await photosOf(repo, tripId, record.recordId);
    expect(photos).toHaveLength(4);
  });

  it('건너뜀 기록에는 붙이지 않고, 정정본은 앞 기록의 사진을 이어 보인다', async () => {
    const { repo, tripId } = await fixture();
    const skipped = await addActual(repo, tripId, 'skipped');
    await expect(addRecordPhoto(repo, skipped, photo('s'))).rejects.toThrow('방문');
    const first = await addActual(repo, tripId, 'unplanned');
    await addRecordPhoto(repo, first, photo('a'));
    const corrected = await addActual(repo, tripId, 'unplanned', first.recordId);
    expect(await photosOf(repo, tripId, corrected.recordId)).toHaveLength(1);
  });

  it('새 맥락 목록에는 기록 사진이 들어가지 않고, 백업 복원 뒤에도 사진이 남는다', async () => {
    const { repo, tripId } = await fixture();
    const before = await repo.currentContext(tripId);
    const record = await addActual(repo, tripId, 'unplanned');
    await addRecordPhoto(repo, record, photo('b'));
    expect((await repo.get(tripId)).contents.filter(isRecordPhotoAsset)).toHaveLength(2);
    expect(await repo.currentContext(tripId)).toHaveLength(before.length);
    const backup = await repo.createBackup();
    const target = await setup();
    await target.activateRestore(await target.prepareRestore(backup.blob));
    const [restored] = await photosOf(target, tripId, record.recordId);
    expect(await target.asset(tripId, restored.original.entityId)).toBeTruthy();
  });
});
