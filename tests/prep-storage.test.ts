import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import Dexie from 'dexie';
import { BlobReader, BlobWriter, Uint8ArrayReader, Uint8ArrayWriter, ZipReader, ZipWriter } from '@zip.js/zip.js';
import { ContentRepository, TravelDB } from '../src/repository';
import {
  canonicalJson,
  digestBytes,
  prepAnswersSchema,
  prepLibraryEntrySchema,
  prepPreferenceAnswersSchema,
  PREP_COMPANION_OPTIONS,
  PREP_INTEREST_OPTIONS,
  PREP_PACE_OPTIONS,
  PREP_STAY_PRIORITY_OPTIONS,
  PREP_STAY_TYPE_OPTIONS,
  PREP_TRANSPORT_OPTIONS,
  PREP_VISIT_OPTIONS,
  tripPrepRecordSchema,
  validateCommand,
  type PrepLibraryContent,
  type TripPrepRecord,
} from '../src/contracts/v2';
import {
  COMPANION_OPTIONS,
  INTEREST_OPTIONS,
  PACE_OPTIONS,
  STAY_PRIORITY_OPTIONS,
  STAY_TYPE_OPTIONS,
  TRANSPORT_OPTIONS,
  VISIT_OPTIONS,
} from '../src/plan-import/travel-brief';
import { MAX_INPUT_CHARS } from '../src/plan-import/input-text';
import { storesV2 } from '../src/storage/schema';
import { readBackup } from '../src/transfer/backup';
import { buildPackage, readPackage } from '../src/transfer/package';
import { currentMappings } from '../src/transfer/normalize';
import { buildNewTrip } from '../src/content/trip-factory';
import { pilotTrip, fixtureAssets } from './fixtures/pilot';

const GUIDE = readFileSync(new URL('./fixtures/guide-format/hakodate.md', import.meta.url), 'utf8');
const dbs: { close(): void; delete(): Promise<void> }[] = [];
afterEach(async () => {
  for (const db of dbs.splice(0)) {
    db.close();
    await db.delete();
  }
});

async function setup(name = `prep-${crypto.randomUUID()}`) {
  const db = new TravelDB(name);
  dbs.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return { db, repo };
}

const command = (tripId: string, kind: string, payload: unknown, expectedDomainRevision?: number) => ({
  format: 'travel-app-command',
  commandVersion: 2,
  normalizationVersion: 'neutral-v1',
  tripId,
  requestId: crypto.randomUUID(),
  kind,
  payload,
  ...(expectedDomainRevision === undefined ? {} : { expectedDomainRevision }),
});

async function fixtureAssetMap() {
  const assets = new Map<string, Uint8Array>();
  for (const bytes of Object.values(fixtureAssets)) {
    assets.set(await digestBytes(bytes), bytes);
  }
  return assets;
}

async function prepareTrip(repo: ContentRepository, prepRecords: unknown[] = [], short = false) {
  const t = await pilotTrip(short);
  const assets = await fixtureAssetMap();
  const provenance = {
    packageId: crypto.randomUUID(),
    packageDigest: 'a'.repeat(64),
    lineageId: 'synthetic',
    adapterVersion: '1',
    manifest: {},
    report: {},
    mappings: currentMappings(t),
  };
  await repo.prepareImport(t, assets, provenance, prepRecords);
  return { t, assets, provenance };
}

async function importTrip(repo: ContentRepository, prepRecord?: unknown, short = false) {
  const { t, provenance } = await prepareTrip(repo, [], short);
  await repo.execute(
    command(t.header.tripId, 'ImportNewTrip', {
      packageId: provenance.packageId,
      packageDigest: provenance.packageDigest,
      ...(prepRecord ? { prepRecord } : {}),
    }),
  );
  return t;
}

const libraryContent = (destination = '하코다테'): PrepLibraryContent => ({
  destination,
  guideText: GUIDE,
  selections: { a: 'must', b: 'exclude' },
  answers: { interests: ['미식', '관광'], pace: '보통', headcount: 2, stayTypes: ['호텔'] },
});

const recordInput = (tripId: string, recordId = 'prep-1') => ({
  tripId,
  recordId,
  destination: '하코다테',
  guideText: GUIDE,
  selections: { a: 'interest' as const },
  answers: {
    destination: '하코다테',
    startDate: '2026-10-31',
    endDate: '2026-11-02',
    interests: ['미식' as const],
    budget: '1인 100만원',
    visit: '처음' as const,
    notes: '아침 시장',
  },
});

describe('A. 저장 계약', () => {
  it('선택지 목록이 화면의 선택지와 같다', () => {
    expect(PREP_PACE_OPTIONS).toEqual(PACE_OPTIONS);
    expect(PREP_INTEREST_OPTIONS).toEqual(INTEREST_OPTIONS);
    expect(PREP_COMPANION_OPTIONS).toEqual(COMPANION_OPTIONS);
    expect(PREP_VISIT_OPTIONS).toEqual(VISIT_OPTIONS);
    expect(PREP_TRANSPORT_OPTIONS).toEqual(TRANSPORT_OPTIONS);
    expect(PREP_STAY_TYPE_OPTIONS).toEqual(STAY_TYPE_OPTIONS);
    expect(PREP_STAY_PRIORITY_OPTIONS).toEqual(STAY_PRIORITY_OPTIONS);
  });

  const entry = {
    entryId: 'entry-1',
    revision: 1,
    name: '하코다테 미식',
    ...libraryContent(),
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  it('보관함 항목: 취향 8칸만 받고 여행지·날짜·방문·메모·빈 이름·0판을 거부한다', () => {
    expect(prepLibraryEntrySchema.parse(entry)).toEqual(entry);
    for (const extra of [
      { destination: '삿포로' },
      { startDate: '2026-10-31' },
      { endDate: '2026-11-02' },
      { visit: '처음' },
      { notes: '메모' },
    ]) {
      expect(prepLibraryEntrySchema.safeParse({ ...entry, answers: { ...entry.answers, ...extra } }).success).toBe(
        false,
      );
    }
    expect(prepLibraryEntrySchema.safeParse({ ...entry, name: '   ' }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, name: '' }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, revision: 0 }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, spaceId: 's' }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, updatedAt: '2026-11-30T00:00:00.000Z' }).success).toBe(false);
  });

  it('선택지 밖 값·중복 선택·고른 상태 오류·가이드 한도 초과를 거부한다', () => {
    expect(prepPreferenceAnswersSchema.safeParse({ pace: '빠름' }).success).toBe(false);
    expect(prepPreferenceAnswersSchema.safeParse({ interests: ['미식', '미식'] }).success).toBe(false);
    expect(prepPreferenceAnswersSchema.safeParse({ headcount: 0 }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, selections: { a: 'maybe' } }).success).toBe(false);
    const tooMany = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, 'must']));
    expect(prepLibraryEntrySchema.safeParse({ ...entry, selections: tooMany }).success).toBe(false);
    expect(prepLibraryEntrySchema.safeParse({ ...entry, guideText: 'x'.repeat(MAX_INPUT_CHARS + 1) }).success).toBe(
      false,
    );
    expect(prepLibraryEntrySchema.safeParse({ ...entry, guideText: '\n'.repeat(3_000) }).success).toBe(false);
  });

  it('여행의 준비 기록은 답 전체를 받고 기간 역순·알 수 없는 칸을 거부한다', () => {
    const record = { ...recordInput('fixture-a'), recordedAt: '2026-12-01T00:00:00.000Z' };
    expect(tripPrepRecordSchema.parse(record)).toEqual(record);
    expect(prepAnswersSchema.safeParse({ startDate: '2026-11-02', endDate: '2026-10-31' }).success).toBe(false);
    expect(prepAnswersSchema.safeParse({ startDate: '2026-02-30' }).success).toBe(false);
    expect(tripPrepRecordSchema.safeParse({ ...record, extra: 1 }).success).toBe(false);
  });

  it('명령의 준비 기록은 같은 여행이어야 하고 저장 시각을 받지 않는다', () => {
    const base = { packageId: 'p-1', packageDigest: 'a'.repeat(64) };
    expect(() =>
      validateCommand(command('fixture-a', 'ImportNewTrip', { ...base, prepRecord: recordInput('fixture-a') })),
    ).not.toThrow();
    expect(() =>
      validateCommand(command('fixture-a', 'ImportNewTrip', { ...base, prepRecord: recordInput('other') })),
    ).toThrow();
    expect(() =>
      validateCommand(
        command('fixture-a', 'ImportNewTrip', {
          ...base,
          prepRecord: { ...recordInput('fixture-a'), recordedAt: '2026-12-01T00:00:00.000Z' },
        }),
      ),
    ).toThrow();
  });
});

class TravelDBV2 extends Dexie {
  constructor(name: string) {
    super(name);
    this.version(1).stores({ trips: 'id, name, startDate' });
    this.version(2).stores(storesV2);
  }
}

describe('B. DB 판 3', () => {
  it('판 2 DB의 실제 모양 자료를 판 3으로 열어도 모든 표·건수·내용이 같다', async () => {
    const source = await setup();
    const t = await importTrip(source.repo);
    await importTrip(source.repo, undefined, true);
    await source.repo.execute(
      command(
        t.header.tripId,
        'AddNote',
        {
          record: {
            tripId: t.header.tripId,
            recordId: 'note-1',
            kind: 'note',
            sourceRefs: [],
            payload: {
              targetRef: { tripId: t.header.tripId, targetKind: 'trip', entityId: t.header.tripId },
              body: '판 올림 전 기록',
              contextRefs: [],
            },
          },
        },
        (await source.repo.get(t.header.tripId)).header.domainRevision,
      ),
    );
    const names = ['trips', ...Object.keys(storesV2)];
    const before: Record<string, unknown[]> = {};
    for (const name of names) {
      before[name] = await source.db.table(name).toArray();
    }
    expect(before.trip_headers).toHaveLength(2);
    expect(before.command_receipts.length).toBeGreaterThan(0);

    const dbName = `prep-upgrade-${crypto.randomUUID()}`;
    const old = new TravelDBV2(dbName);
    dbs.push(old);
    await old.open();
    for (const name of names) {
      await old.table(name).bulkAdd(before[name]);
    }
    expect(old.verno).toBe(2);
    old.close();

    const upgraded = new TravelDB(dbName);
    dbs.push(upgraded);
    await upgraded.open();
    expect(upgraded.verno).toBe(3);
    for (const name of names) {
      const rows = await upgraded.table(name).toArray();
      expect(rows, name).toHaveLength(before[name].length);
      // 두 DB 모두 기본키 순서로 읽는다. 첨부 행에 Blob이 있어 JSON 대신 깊은 비교를 쓴다.
      expect(rows, name).toEqual(before[name]);
    }
    expect(await upgraded.table('prep_library').count()).toBe(0);
    expect(await upgraded.table('trip_prep_records').count()).toBe(0);
    const repo = new ContentRepository(upgraded);
    expect(canonicalJson(await repo.get(t.header.tripId))).toBe(canonicalJson(await source.repo.get(t.header.tripId)));
  });
});

describe('C. 보관함 저장 경로', () => {
  it('저장·덮어쓰기·이름 바꾸기·삭제를 판 번호로 지키고 오래된 판을 거부한다', async () => {
    const { repo } = await setup();
    const saved = await repo.saveLibraryEntry('  하코다테 미식  ', libraryContent());
    expect(saved).toMatchObject({ revision: 1, name: '하코다테 미식', destination: '하코다테' });
    expect(await repo.libraryEntry(saved.entryId)).toEqual(saved);

    const changed = { ...libraryContent(), selections: { c: 'interest' as const } };
    const overwritten = await repo.overwriteLibraryEntry(saved.entryId, 1, changed);
    expect(overwritten).toMatchObject({ revision: 2, name: '하코다테 미식', selections: { c: 'interest' } });
    expect(overwritten.createdAt).toBe(saved.createdAt);
    await expect(repo.overwriteLibraryEntry(saved.entryId, 1, libraryContent())).rejects.toThrow(/^CONFLICT/);
    await expect(repo.renameLibraryEntry(saved.entryId, 1, '새 이름')).rejects.toThrow(/^CONFLICT/);
    await expect(repo.deleteLibraryEntry(saved.entryId, 1)).rejects.toThrow(/^CONFLICT/);
    expect(await repo.libraryEntry(saved.entryId)).toEqual(overwritten);

    const renamed = await repo.renameLibraryEntry(saved.entryId, 2, '하코다테 2차');
    expect(renamed).toMatchObject({ revision: 3, name: '하코다테 2차', selections: { c: 'interest' } });
    await expect(repo.renameLibraryEntry(saved.entryId, 3, '  ')).rejects.toThrow();
    expect((await repo.libraryEntry(saved.entryId)).revision).toBe(3);

    await repo.deleteLibraryEntry(saved.entryId, 3);
    await expect(repo.libraryEntry(saved.entryId)).rejects.toThrow(/^NOT_FOUND/);
    await expect(repo.deleteLibraryEntry(saved.entryId, 3)).rejects.toThrow(/^NOT_FOUND/);
  });

  it('잘못된 입력은 저장하지 않는다', async () => {
    const { repo, db } = await setup();
    await expect(repo.saveLibraryEntry('', libraryContent())).rejects.toThrow();
    await expect(
      repo.saveLibraryEntry('이름', {
        ...libraryContent(),
        answers: { destination: '하코다테' } as PrepLibraryContent['answers'],
      }),
    ).rejects.toThrow();
    expect(await db.table('prep_library').count()).toBe(0);
  });

  it('같은 목적지 여러 건을 따로 두고 목록에 항목 수·고른 것 수를 보인다', async () => {
    const { repo } = await setup();
    // 저장 시각이 같은 ms에 겹치면 "최근 것이 먼저"를 판정할 수 없다. 시계(Date)만 고정해 두 저장의 시각을 확실히 다르게 한다.
    vi.useFakeTimers({ toFake: ['Date'] });
    let first, second;
    try {
      vi.setSystemTime(new Date('2032-05-01T00:00:00.000Z'));
      first = await repo.saveLibraryEntry('하코다테 1', libraryContent());
      vi.setSystemTime(new Date('2032-05-01T00:00:01.000Z'));
      second = await repo.saveLibraryEntry('하코다테 2', { ...libraryContent(), selections: {} });
      vi.setSystemTime(new Date('2032-05-01T00:00:02.000Z'));
      await repo.saveLibraryEntry('삿포로', { ...libraryContent('삿포로'), guideText: '' });
    } finally {
      vi.useRealTimers();
    }
    const list = await repo.library();
    expect(list.map((row) => row.name)).toEqual(['삿포로', '하코다테 2', '하코다테 1']);
    const hakodate = list.find((row) => row.entryId === first.entryId)!;
    expect(hakodate.itemCount).toBeGreaterThan(0);
    expect(hakodate.chosenCount).toBe(2);
    expect(list.find((row) => row.entryId === second.entryId)!.chosenCount).toBe(0);
    expect(list.find((row) => row.name === '삿포로')!.itemCount).toBe(0);
  });

  it('수정 시각이 같은 두 건은 ID 순으로 두어 목록 순서가 항상 같다', async () => {
    const { repo } = await setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    const saved = [];
    try {
      vi.setSystemTime(new Date('2032-05-01T00:00:00.000Z'));
      saved.push(await repo.saveLibraryEntry('하코다테 가', libraryContent()));
      saved.push(await repo.saveLibraryEntry('하코다테 나', libraryContent()));
      saved.push(await repo.saveLibraryEntry('하코다테 다', libraryContent()));
    } finally {
      vi.useRealTimers();
    }
    const list = await repo.library();
    expect(new Set(list.map((row) => row.updatedAt)).size).toBe(1);
    const expected = saved.map((entry) => entry.entryId).toSorted((a, b) => a.localeCompare(b));
    expect(list.map((row) => row.entryId)).toEqual(expected);
    expect((await repo.library()).map((row) => row.entryId)).toEqual(expected);
  });
});

describe('C2. 새 여행과 준비 기록의 원자성', () => {
  it('ImportNewTrip에 준비 기록이 있으면 여행과 함께 1건 저장하고 없으면 지금과 같다', async () => {
    const { repo, db } = await setup();
    const t = await importTrip(repo, recordInput('fixture-a'));
    const records = await repo.tripPrepRecords(t.header.tripId);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject(recordInput('fixture-a'));
    expect(records[0].recordedAt).toEqual(expect.any(String));
    await importTrip(repo, undefined, true);
    expect(await repo.tripPrepRecords('fixture-b')).toEqual([]);
    expect(await db.table('trip_prep_records').count()).toBe(1);
  });

  it('기록 검증이 실패하면 여행도 만들지 않는다', async () => {
    const { repo, db } = await setup();
    const { t, provenance } = await prepareTrip(repo);
    const base = { packageId: provenance.packageId, packageDigest: provenance.packageDigest };
    const bad = { ...recordInput(t.header.tripId), answers: { pace: '빠름' } };
    await expect(
      repo.execute(command(t.header.tripId, 'ImportNewTrip', { ...base, prepRecord: bad })),
    ).rejects.toThrow();
    expect(await repo.list()).toEqual([]);
    expect(await db.table('trip_prep_records').count()).toBe(0);
  });

  it('기록 저장이 실패하면 여행·영수증·순번도 남지 않는다', async () => {
    const { repo, db } = await setup();
    const { t, provenance } = await prepareTrip(repo);
    const space = (await repo.meta()).activeSpaceId;
    const seq = (await repo.meta()).writeSeq;
    // 같은 키의 행을 미리 넣어 기록 저장만 실패하게 만든다.
    await db
      .table('trip_prep_records')
      .add({ ...recordInput(t.header.tripId), recordedAt: '2026-01-01T00:00:00.000Z', spaceId: space });
    await expect(
      repo.execute(
        command(t.header.tripId, 'ImportNewTrip', {
          packageId: provenance.packageId,
          packageDigest: provenance.packageDigest,
          prepRecord: recordInput(t.header.tripId),
        }),
      ),
    ).rejects.toThrow();
    expect(await repo.list()).toEqual([]);
    expect(await db.table('command_receipts').count()).toBe(0);
    expect(await db.table('plan_versions').count()).toBe(0);
    expect((await repo.meta()).writeSeq).toBe(seq);
  });

  it('여행 저장이 실패하면 기록도 남지 않는다', async () => {
    const { repo, db } = await setup();
    await importTrip(repo);
    const { provenance } = await prepareTrip(repo);
    await expect(
      repo.execute(
        command('fixture-a', 'ImportNewTrip', {
          packageId: provenance.packageId,
          packageDigest: provenance.packageDigest,
          prepRecord: recordInput('fixture-a'),
        }),
      ),
    ).rejects.toThrow(/CONFLICT/);
    expect(await db.table('trip_prep_records').count()).toBe(0);
  });

  it('CreateTrip(AI 결과 붙여넣기 → 새 여행 경로)도 같은 선택 칸을 같은 트랜잭션에서 저장한다', async () => {
    const { repo, db } = await setup();
    const trip = buildNewTrip({ name: '가상 여행', start: '2032-05-01', end: '2032-05-03' });
    await repo.execute(
      command(trip.tripId, 'CreateTrip', {
        header: trip.header,
        initialPlan: trip.initialPlan,
        prepRecord: recordInput(trip.tripId),
      }),
    );
    expect(await repo.tripPrepRecords(trip.tripId)).toHaveLength(1);
    const other = buildNewTrip({ name: '가상 여행 2', start: '2032-05-01', end: '2032-05-03' });
    await expect(
      repo.execute(
        command(other.tripId, 'CreateTrip', {
          header: other.header,
          initialPlan: other.initialPlan,
          prepRecord: { ...recordInput(other.tripId), guideText: 1 },
        }),
      ),
    ).rejects.toThrow();
    expect((await repo.list()).map((h) => h.tripId)).toEqual([trip.tripId]);
    expect(await db.table('trip_prep_records').count()).toBe(1);
  });
});

type ZipFiles = Map<string, Uint8Array>;
async function unzip(blob: Blob): Promise<ZipFiles> {
  const reader = new ZipReader(new BlobReader(blob));
  const files: ZipFiles = new Map();
  for (const entry of await reader.getEntries()) {
    if (!entry.directory) {
      files.set(entry.filename, await entry.getData!(new Uint8ArrayWriter()));
    }
  }
  await reader.close();
  return files;
}
type ManifestFile = { path: string; byteLength: number; sha256: string; recordCount?: number };
/** 파일을 바꾸고 매니페스트의 크기·해시·건수를 다시 맞춰 ZIP을 만든다(`recompute=false`면 매니페스트는 그대로). */
async function rezip(
  blob: Blob,
  mutate: (files: ZipFiles, manifest: Record<string, unknown> & { files: ManifestFile[] }) => void,
  recompute = true,
) {
  const files = await unzip(blob);
  const manifest = JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  files.delete('manifest.json');
  mutate(files, manifest);
  if (recompute) {
    manifest.files = manifest.files.filter((f: ManifestFile) => files.has(f.path));
    for (const f of manifest.files as ManifestFile[]) {
      const bytes = files.get(f.path)!;
      f.byteLength = bytes.length;
      f.sha256 = await digestBytes(bytes);
      if (f.recordCount !== undefined) {
        const text = new TextDecoder().decode(bytes);
        f.recordCount = text ? text.slice(0, -1).split('\n').length : 0;
      }
    }
  }
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
  await writer.add('manifest.json', new Uint8ArrayReader(new TextEncoder().encode(canonicalJson(manifest))));
  for (const [path, bytes] of files) {
    await writer.add(path, new Uint8ArrayReader(bytes));
  }
  return writer.close();
}
const ndjson = (rows: unknown[]) => new TextEncoder().encode(rows.map((r) => canonicalJson(r) + '\n').join(''));

async function seededSource() {
  const source = await setup();
  await importTrip(source.repo, recordInput('fixture-a'));
  await importTrip(source.repo, undefined, true);
  const first = await source.repo.saveLibraryEntry('하코다테 1', libraryContent());
  await source.repo.renameLibraryEntry(first.entryId, 1, '하코다테 1차');
  await source.repo.saveLibraryEntry('삿포로', libraryContent('삿포로'));
  return source;
}

async function restore(blob: Blob) {
  const target = await setup();
  const job = await target.repo.prepareRestore(blob);
  await target.repo.activateRestore(job);
  return target;
}

describe('D. 백업 판 3', () => {
  it('판 3 백업은 보관함·준비 기록을 담고 빈 공간 복원 뒤 건수·내용이 같다', async () => {
    const source = await seededSource();
    const backup = await source.repo.createBackup();
    expect(backup.manifest.version).toBe(3);
    const paths = backup.manifest.files.map((f) => f.path);
    expect(paths).toContain('records/prep_library.ndjson');
    expect(paths).toContain('records/trip_prep_records.ndjson');
    expect(backup.manifest.files.find((f) => f.path === 'records/prep_library.ndjson')!.recordCount).toBe(2);

    const target = await restore(backup.blob);
    expect(await target.repo.library()).toEqual(await source.repo.library());
    for (const row of await source.repo.library()) {
      expect(await target.repo.libraryEntry(row.entryId)).toEqual(await source.repo.libraryEntry(row.entryId));
    }
    expect(await target.repo.tripPrepRecords('fixture-a')).toEqual(await source.repo.tripPrepRecords('fixture-a'));
    expect(await target.repo.tripPrepRecords('fixture-b')).toEqual([]);
    expect(canonicalJson(await target.repo.get('fixture-a'))).toBe(canonicalJson(await source.repo.get('fixture-a')));
  });

  it('판 2 백업(두 표 없음)을 읽고 복원하며 두 표는 빈 것으로 둔다', async () => {
    const source = await setup();
    await importTrip(source.repo);
    const v3 = await source.repo.createBackup();
    const v2 = await rezip(v3.blob, (files, manifest) => {
      files.delete('records/prep_library.ndjson');
      files.delete('records/trip_prep_records.ndjson');
      manifest.version = 2;
    });
    const read = await readBackup(v2);
    expect(read.manifest.version).toBe(2);
    expect(read.rows.prep_library).toEqual([]);
    expect(read.rows.trip_prep_records).toEqual([]);
    const target = await restore(v2);
    expect(canonicalJson(await target.repo.get('fixture-a'))).toBe(canonicalJson(await source.repo.get('fixture-a')));
    expect(await target.repo.library()).toEqual([]);
    expect(await target.db.table('trip_prep_records').count()).toBe(0);
  });

  it('변조·판 불일치·누락·잘못된 행을 거부한다', async () => {
    const source = await seededSource();
    const backup = await source.repo.createBackup();
    const original = await unzip(backup.blob);
    const libraryRows = new TextDecoder()
      .decode(original.get('records/prep_library.ndjson'))
      .slice(0, -1)
      .split('\n')
      .map((line) => JSON.parse(line));
    const recordRows = new TextDecoder()
      .decode(original.get('records/trip_prep_records.ndjson'))
      .slice(0, -1)
      .split('\n')
      .map((line) => JSON.parse(line));

    // 해시를 맞추지 않은 내용 변경
    const tampered = await rezip(
      backup.blob,
      (files) => files.set('records/prep_library.ndjson', ndjson([{ ...libraryRows[0], name: '변조' }])),
      false,
    );
    await expect(readBackup(tampered)).rejects.toThrow(/해시|크기/);
    // 판 2라면서 보관함 파일이 있음
    await expect(readBackup(await rezip(backup.blob, (_, m) => (m.version = 2)))).rejects.toThrow();
    // 판 3인데 보관함 파일이 없음
    await expect(
      readBackup(await rezip(backup.blob, (files) => files.delete('records/prep_library.ndjson'))),
    ).rejects.toThrow(/누락/);
    // 해시는 맞췄지만 계약에 맞지 않는 행·중복·다른 여행·물리 공간
    const bad = [
      (files: ZipFiles) => files.set('records/prep_library.ndjson', ndjson([{ ...libraryRows[0], name: ' ' }])),
      (files: ZipFiles) => files.set('records/prep_library.ndjson', ndjson([libraryRows[0], libraryRows[0]])),
      (files: ZipFiles) => files.set('records/prep_library.ndjson', ndjson([{ ...libraryRows[0], spaceId: 'hidden' }])),
      (files: ZipFiles) =>
        files.set('records/trip_prep_records.ndjson', ndjson([{ ...recordRows[0], tripId: 'unknown' }])),
      (files: ZipFiles) =>
        files.set('records/trip_prep_records.ndjson', ndjson([{ ...recordRows[0], answers: { pace: '빠름' } }])),
      (files: ZipFiles) => files.set('records/trip_prep_records.ndjson', ndjson([recordRows[0], recordRows[0]])),
    ];
    for (const mutate of bad) {
      await expect(readBackup(await rezip(backup.blob, mutate))).rejects.toThrow();
    }
  });

  it('보관함이 있는 공간에는 복원하지 않는다(공간 전환으로 보관함이 가려지지 않게)', async () => {
    const source = await setup();
    await importTrip(source.repo);
    const backup = await source.repo.createBackup();
    const target = await setup();
    await target.repo.saveLibraryEntry('남길 것', libraryContent());
    await expect(target.repo.prepareRestore(backup.blob)).rejects.toThrow(/빈 저장소/);
    expect(await target.repo.library()).toHaveLength(1);
  });
});

describe('D4. 이행 패키지', () => {
  async function packageOf(prepRecords: TripPrepRecord[] = []) {
    const t = await pilotTrip();
    const assets = await fixtureAssetMap();
    return buildPackage(
      t,
      assets,
      {
        sourceRepository: 'synthetic',
        sourceCommit: 'c',
        lineageId: 'synthetic',
        adapterVersion: '1',
        normalizationVersion: 'neutral-v1',
      },
      {},
      undefined,
      prepRecords,
    );
  }
  const record = (): TripPrepRecord => ({ ...recordInput('fixture-a'), recordedAt: '2026-12-01T00:00:00.000Z' });

  it('준비 기록이 없으면 지금과 같은 파일 목록(판 2)이고, 있으면 준비 기록만 더한다', async () => {
    const plain = await packageOf();
    expect(plain.manifest.version).toBe(2);
    expect(plain.manifest.files.some((f) => f.path.includes('prep'))).toBe(false);
    expect((await readPackage(plain.blob)).prepRecords).toEqual([]);

    const withPrep = await packageOf([record()]);
    expect(withPrep.manifest.version).toBe(2);
    const prepPaths = withPrep.manifest.files.map((f) => f.path).filter((p) => p.includes('prep'));
    expect(prepPaths).toEqual(['records/trip_prep_records.ndjson']);
    expect((await readPackage(withPrep.blob)).prepRecords).toEqual([record()]);
  });

  it('패키지의 준비 기록은 새 여행 가져오기와 함께 저장한다', async () => {
    const built = await packageOf([record()]);
    const read = await readPackage(built.blob);
    const { repo } = await setup();
    await repo.prepareImport(read.dataset, read.assets, read.provenance, read.prepRecords);
    await repo.execute(
      command('fixture-a', 'ImportNewTrip', {
        packageId: read.provenance.packageId,
        packageDigest: read.provenance.packageDigest,
      }),
    );
    expect(await repo.tripPrepRecords('fixture-a')).toEqual([record()]);
  });

  it('다른 여행의 준비 기록·보관함 파일이 든 패키지를 거부한다', async () => {
    await expect(packageOf([{ ...record(), tripId: 'other' }])).rejects.toThrow();
    const built = await packageOf([record()]);
    const otherTrip = await rezip(built.blob, (files) =>
      files.set('records/trip_prep_records.ndjson', ndjson([{ ...record(), tripId: 'other' }])),
    );
    await expect(readPackage(otherTrip)).rejects.toThrow();
    const withLibrary = await rezip(built.blob, (files, manifest) => {
      files.set('records/prep_library.ndjson', new Uint8Array());
      manifest.files.push({
        path: 'records/prep_library.ndjson',
        role: 'records',
        collection: 'prep_library',
        recordCount: 0,
        byteLength: 0,
        sha256: '',
      } as ManifestFile);
    });
    await expect(readPackage(withLibrary)).rejects.toThrow();
  });
});
