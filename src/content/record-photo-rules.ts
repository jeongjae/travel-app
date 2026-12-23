import type { ContentRevision, FieldRecord } from '../contracts/v2/index.ts';

/**
 * 방문 기록 사진(G1-08). 기록 형식은 바꾸지 않고 첨부의 `usage` 칸에 어느 기록의 사진인지 적는다.
 * 원본은 `record-photo-of:<recordId>`, 썸네일은 `record-thumbnail-of:<원본 첨부 ID>`.
 */
export const RECORD_PHOTO_PREFIX = 'record-photo-of:';
export const RECORD_THUMBNAIL_PREFIX = 'record-thumbnail-of:';
export const MAX_RECORD_PHOTOS = 5;

type Asset = Extract<ContentRevision, { kind: 'asset' }>;
type Head = { targetKind: string; entityId: string; revisionId: string; status: string };

export function isRecordPhotoAsset(content: ContentRevision) {
  const usage = content.kind === 'asset' ? content.payload.usage : undefined;
  return Boolean(usage?.startsWith(RECORD_PHOTO_PREFIX) || usage?.startsWith(RECORD_THUMBNAIL_PREFIX));
}

/** 사진을 붙일 수 있는 기록: 방문과 예정 외. */
export function canHavePhotos(record: FieldRecord) {
  return record.kind === 'actual' && record.payload.outcome !== 'skipped';
}

/** 기록과 그 기록이 정정한 앞 기록들의 ID. 정정본은 앞 기록의 사진을 이어 보인다. */
export function recordChainIds(records: readonly FieldRecord[], recordId: string) {
  const byId = new Map(records.map((r) => [r.recordId, r]));
  const ids = new Set<string>();
  let current = byId.get(recordId);
  while (current && !ids.has(current.recordId)) {
    ids.add(current.recordId);
    current = current.supersedes ? byId.get(current.supersedes) : undefined;
  }
  return ids;
}

export type RecordPhoto = { original: Asset; thumbnail: Asset | undefined };

/** 기록(정정 체인 포함)에 붙어 있고 빼지 않은 사진. 넣은 순서대로다. */
export function recordPhotos(
  records: readonly FieldRecord[],
  contents: readonly ContentRevision[],
  heads: readonly Head[],
  recordId: string,
): RecordPhoto[] {
  const chain = recordChainIds(records, recordId);
  const active = new Set(
    heads.filter((h) => h.targetKind === 'asset' && h.status === 'active').map((h) => h.revisionId),
  );
  const assets = contents.filter((c): c is Asset => c.kind === 'asset' && active.has(c.revisionId));
  return assets
    .filter((a) => {
      const usage = a.payload.usage;
      return usage?.startsWith(RECORD_PHOTO_PREFIX) && chain.has(usage.slice(RECORD_PHOTO_PREFIX.length));
    })
    .sort((a, b) => a.commitSeq - b.commitSeq || a.entityId.localeCompare(b.entityId))
    .map((original) => ({
      original,
      thumbnail: assets.find((a) => a.payload.usage === `${RECORD_THUMBNAIL_PREFIX}${original.entityId}`),
    }));
}
