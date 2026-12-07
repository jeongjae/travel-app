import Dexie from 'dexie';
import {
  prepLibraryContentSchema,
  prepLibraryEntrySchema,
  tripPrepRecordSchema,
  type PrepLibraryContent,
  type PrepLibraryEntry,
  type TripPrepRecord,
} from '../contracts/v2/index.ts';
import { guideOf } from '../guide-import/draft.ts';
import type { Stored, Workspace } from './schema.ts';

/** 준비 자료 보관함(공간 단위)과 여행의 준비 기록(여행 단위) 저장. 쓰기는 모두 한 트랜잭션이다. */

export class PrepStoreError extends Error {
  constructor(
    readonly code: 'CONFLICT' | 'NOT_FOUND' | 'NOT_READY',
    message: string,
  ) {
    super(`${code}: ${message}`);
  }
}

export type PrepLibrarySummary = {
  entryId: string;
  revision: number;
  name: string;
  destination: string;
  updatedAt: string;
  /** 가이드 원문을 해석한 항목 수. 해석할 수 없으면 0. */
  itemCount: number;
  /** 고른 것(꼭 포함·관심·제외) 수. */
  chosenCount: number;
};

const LIBRARY = 'prep_library';
const RECORDS = 'trip_prep_records';
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();

function strip<T>(row: Stored<T>): T {
  const { spaceId: _, ...rest } = row;
  return rest as T;
}

async function activeSpace(db: Dexie) {
  const meta = await db.table<Workspace>('workspace_meta').get('workspace');
  if (!meta) {
    throw new PrepStoreError('NOT_READY', '저장소를 초기화하세요.');
  }
  return meta.activeSpaceId;
}

function libraryTables(db: Dexie) {
  return [db.table('workspace_meta'), db.table(LIBRARY)];
}

async function currentEntry(db: Dexie, spaceId: string, entryId: string, expectedRevision: number) {
  const row = await db.table<Stored<PrepLibraryEntry>>(LIBRARY).get([spaceId, entryId]);
  if (!row) {
    throw new PrepStoreError('NOT_FOUND', '보관함 항목을 찾을 수 없습니다.');
  }
  if (row.revision !== expectedRevision) {
    throw new PrepStoreError(
      'CONFLICT',
      `보관함 항목이 바뀌었습니다(현재 판 ${row.revision}, 요청 기준 ${expectedRevision}). 다시 불러온 뒤 저장하세요.`,
    );
  }
  return strip(row);
}

/** 이름은 앞뒤 공백을 지우고 검사한다. 빈 이름은 계약에서 거부한다. */
function cleanName(name: string) {
  return name.trim();
}

export async function saveLibraryEntry(db: Dexie, name: string, content: PrepLibraryContent) {
  const parsed = prepLibraryContentSchema.parse(content);
  const stamp = now();
  const entry = prepLibraryEntrySchema.parse({
    entryId: uid(),
    revision: 1,
    name: cleanName(name),
    ...parsed,
    createdAt: stamp,
    updatedAt: stamp,
  });
  return db.transaction('rw', libraryTables(db), async () => {
    const spaceId = await activeSpace(db);
    await db.table(LIBRARY).add({ ...entry, spaceId });
    return entry;
  });
}

async function replaceEntry(
  db: Dexie,
  entryId: string,
  expectedRevision: number,
  change: (entry: PrepLibraryEntry) => PrepLibraryEntry,
) {
  return db.transaction('rw', libraryTables(db), async () => {
    const spaceId = await activeSpace(db);
    const before = await currentEntry(db, spaceId, entryId, expectedRevision);
    const after = prepLibraryEntrySchema.parse({
      ...change(before),
      entryId: before.entryId,
      createdAt: before.createdAt,
      revision: before.revision + 1,
      updatedAt: now(),
    });
    await db.table(LIBRARY).put({ ...after, spaceId });
    return after;
  });
}

export function overwriteLibraryEntry(
  db: Dexie,
  entryId: string,
  expectedRevision: number,
  content: PrepLibraryContent,
) {
  const parsed = prepLibraryContentSchema.parse(content);
  return replaceEntry(db, entryId, expectedRevision, (entry) => ({ ...entry, ...parsed }));
}

export function renameLibraryEntry(db: Dexie, entryId: string, expectedRevision: number, name: string) {
  return replaceEntry(db, entryId, expectedRevision, (entry) => ({ ...entry, name: cleanName(name) }));
}

/** 확인 뒤 삭제(되살리기 없음). 오래된 판으로는 지우지 않는다. */
export async function deleteLibraryEntry(db: Dexie, entryId: string, expectedRevision: number) {
  await db.transaction('rw', libraryTables(db), async () => {
    const spaceId = await activeSpace(db);
    await currentEntry(db, spaceId, entryId, expectedRevision);
    await db.table(LIBRARY).delete([spaceId, entryId]);
  });
}

export async function getLibraryEntry(db: Dexie, entryId: string) {
  return db.transaction('r', libraryTables(db), async () => {
    const spaceId = await activeSpace(db);
    const row = await db.table<Stored<PrepLibraryEntry>>(LIBRARY).get([spaceId, entryId]);
    if (!row) {
      throw new PrepStoreError('NOT_FOUND', '보관함 항목을 찾을 수 없습니다.');
    }
    return prepLibraryEntrySchema.parse(strip(row));
  });
}

function summarize(entry: PrepLibraryEntry): PrepLibrarySummary {
  return {
    entryId: entry.entryId,
    revision: entry.revision,
    name: entry.name,
    destination: entry.destination,
    updatedAt: entry.updatedAt,
    itemCount: guideOf(entry.guideText)?.items.length ?? 0,
    chosenCount: Object.keys(entry.selections).length,
  };
}

/** 목록: 목적지 순, 같은 목적지는 최근 수정 순. 수정 시각까지 같으면 ID 순으로 두어 순서가 항상 같다. */
export async function listLibrary(db: Dexie): Promise<PrepLibrarySummary[]> {
  const rows = await db.transaction('r', libraryTables(db), async () => {
    const spaceId = await activeSpace(db);
    return db
      .table<Stored<PrepLibraryEntry>>(LIBRARY)
      .where('[spaceId+destination]')
      .between([spaceId, Dexie.minKey], [spaceId, Dexie.maxKey], true, true)
      .toArray();
  });
  return rows
    .map((row) => summarize(strip(row)))
    .sort(
      (a, b) =>
        a.destination.localeCompare(b.destination) ||
        b.updatedAt.localeCompare(a.updatedAt) ||
        a.entryId.localeCompare(b.entryId),
    );
}

/** 새 여행과 같은 트랜잭션 안에서 부른다(호출자가 `trip_prep_records`를 트랜잭션에 넣어야 한다). */
export async function addTripPrepRecords(db: Dexie, spaceId: string, records: TripPrepRecord[]) {
  if (!records.length) {
    return;
  }
  const parsed = records.map((record) => tripPrepRecordSchema.parse(record));
  await db.table(RECORDS).bulkAdd(parsed.map((record) => ({ ...record, spaceId })));
}

export async function tripPrepRecords(db: Dexie, tripId: string): Promise<TripPrepRecord[]> {
  return db.transaction('r', [db.table('workspace_meta'), db.table(RECORDS)], async () => {
    const spaceId = await activeSpace(db);
    const rows = await db
      .table<Stored<TripPrepRecord>>(RECORDS)
      .where('[spaceId+tripId]')
      .equals([spaceId, tripId])
      .toArray();
    return rows
      .map((row) => tripPrepRecordSchema.parse(strip(row)))
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  });
}
