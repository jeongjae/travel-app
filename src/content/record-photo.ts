import type { ContentRevision, FieldRecord } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { RECORD_PHOTO_PREFIX, RECORD_THUMBNAIL_PREFIX } from './record-photo-rules';
import { command } from './ui';

async function currentRevision(repo: ContentRepository, tripId: string) {
  const header = (await repo.list()).find((row) => row.tripId === tripId);
  if (!header) {
    throw new Error('여행을 찾을 수 없습니다.');
  }
  return header.domainRevision;
}

function photoAsset(tripId: string, hash: string, blob: Blob, title: string, usage: string) {
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2 as const,
    sourceRefs: [],
    kind: 'asset' as const,
    payload: {
      hash,
      mimeType: 'image/jpeg',
      byteLength: blob.size,
      title,
      assetKind: 'image' as const,
      usage,
      evidenceRefs: [],
      originalPath: '직접 넣음',
    },
  };
}

/** 원본·썸네일 바이트를 먼저 저장한 뒤 기록에 붙인다. */
export async function addRecordPhoto(
  repo: ContentRepository,
  record: Extract<FieldRecord, { kind: 'actual' }>,
  photo: { original: Blob; thumbnail: Blob },
) {
  const tripId = record.tripId;
  const bytes = await Promise.all(
    [photo.original, photo.thumbnail].map(async (blob) => new Uint8Array(await blob.arrayBuffer())),
  );
  const [originalHash, thumbnailHash] = await repo.prepareTripAssets(tripId, bytes);
  const title = record.payload.title;
  const original = photoAsset(tripId, originalHash, photo.original, title, `${RECORD_PHOTO_PREFIX}${record.recordId}`);
  const thumbnail = photoAsset(
    tripId,
    thumbnailHash,
    photo.thumbnail,
    `${title} 썸네일`,
    `${RECORD_THUMBNAIL_PREFIX}${original.entityId}`,
  );
  return repo.execute(
    command(
      tripId,
      'AddRecordPhoto',
      { recordId: record.recordId, assets: [original, thumbnail] },
      await currentRevision(repo, tripId),
    ),
  );
}

/** 사진을 화면에서 뺀다. 파일은 여행을 지울 때까지 남는다. */
export async function removeRecordPhoto(repo: ContentRepository, original: ContentRevision) {
  return repo.execute(
    command(
      original.tripId,
      'DeactivateContent',
      { target: { targetKind: 'asset', entityId: original.entityId, revisionId: original.revisionId } },
      await currentRevision(repo, original.tripId),
    ),
  );
}
