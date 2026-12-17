import type { ContentRevision } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { command } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Asset = Extract<ContentRevision, { kind: 'asset' }>;
type AssetInput = Omit<Asset, 'commitSeq' | 'recordedAt' | 'actor'>;
type AssetRef = Place['payload']['assetRefs'][number];

/** 사진 출처. 위키미디어에서 고르면 저작자·라이선스·파일 페이지가, 직접 넣으면 사용자가 적은 출처가 들어간다. */
export type PhotoCredit = { artist: string; license: string; licenseUrl: string; pageUrl: string };

export const DIRECT_SOURCE = '직접 넣음';
export const THUMBNAIL_PREFIX = 'thumbnail-of:';

/** 원본 첨부의 썸네일을 가리키는 `usage` 값. 계약에 새 칸을 만들지 않고 기존 칸으로 잇는다. */
export function thumbnailUsage(originalAssetId: string) {
  return `${THUMBNAIL_PREFIX}${originalAssetId}`;
}

/** 첨부 목록에서 원본의 썸네일을 찾는다. 없으면 undefined(원본을 줄여 보인다). */
export function findThumbnail(assets: readonly ContentRevision[], originalAssetId: string) {
  const usage = thumbnailUsage(originalAssetId);
  return assets.find((asset): asset is Asset => asset.kind === 'asset' && asset.payload.usage === usage);
}

/** 장소 사진 캡션: 기존 형식 `장소 · 저작자 · 라이선스`. */
export function photoCaption(placeName: string, credit: PhotoCredit | undefined) {
  if (!credit) {
    return `${placeName} · ${DIRECT_SOURCE}`;
  }
  return [placeName, credit.artist, credit.license].filter((part) => part.trim() !== '').join(' · ');
}

function assetContent(
  tripId: string,
  hash: string,
  blob: Blob,
  title: string,
  credit: PhotoCredit | undefined,
  usage?: string,
): AssetInput {
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2,
    sourceRefs: [],
    kind: 'asset',
    payload: {
      hash,
      mimeType: 'image/jpeg',
      byteLength: blob.size,
      title,
      assetKind: 'image',
      ...(usage ? { usage } : {}),
      ...(credit?.artist ? { rightsHolder: credit.artist } : {}),
      ...(credit?.license ? { license: credit.license } : {}),
      ...(credit?.licenseUrl ? { redistributionBasis: credit.licenseUrl } : {}),
      evidenceRefs: [],
      originalPath: credit?.pageUrl || DIRECT_SOURCE,
    },
  };
}

/** 장소의 새 사진 목록: 새 사진을 대표(hero)로 맨 앞에, 기존 대표는 본문 사진(inline)으로 내린다. */
export function withHeroPhoto(refs: readonly AssetRef[], hero: AssetRef): AssetRef[] {
  const rest = refs.map((ref): AssetRef => (ref.role === 'hero' ? { ...ref, role: 'inline' } : ref));
  return [hero, ...rest].map((ref, order) => ({ ...ref, order }));
}

function nextPlace(place: Place, assetRefs: AssetRef[]) {
  const { commitSeq: _seq, recordedAt: _at, actor: _actor, ...stable } = place;
  return {
    ...stable,
    revisionId: crypto.randomUUID(),
    previousRevisionId: place.revisionId,
    payload: { ...place.payload, assetRefs },
  };
}

async function currentRevision(repo: ContentRepository, tripId: string) {
  const header = (await repo.list()).find((row) => row.tripId === tripId);
  if (!header) {
    throw new Error('여행을 찾을 수 없습니다.');
  }
  return header.domainRevision;
}

/** 원본·썸네일 바이트를 먼저 저장한 뒤, 첨부 2개와 장소의 새 revision을 한 명령으로 저장한다. */
export async function savePlacePhoto(
  repo: ContentRepository,
  place: Place,
  photo: { original: Blob; thumbnail: Blob },
  credit: PhotoCredit | undefined,
) {
  const tripId = place.tripId;
  const bytes = await Promise.all(
    [photo.original, photo.thumbnail].map(async (blob) => new Uint8Array(await blob.arrayBuffer())),
  );
  const [originalHash, thumbnailHash] = await repo.prepareTripAssets(tripId, bytes);
  const title = place.payload.name;
  const original = assetContent(tripId, originalHash, photo.original, title, credit);
  const thumbnail = assetContent(
    tripId,
    thumbnailHash,
    photo.thumbnail,
    `${title} 썸네일`,
    credit,
    thumbnailUsage(original.entityId),
  );
  const hero: AssetRef = { assetId: original.entityId, role: 'hero', caption: photoCaption(title, credit) };
  return repo.execute(
    command(
      tripId,
      'SetPlacePhoto',
      {
        expectedRevisionId: place.revisionId,
        place: nextPlace(place, withHeroPhoto(place.payload.assetRefs, hero)),
        assets: [original, thumbnail],
      },
      await currentRevision(repo, tripId),
    ),
  );
}

/** 대표 사진을 장소에서 뺀다. 첨부 자체는 지난 revision·회고가 참조할 수 있어 남긴다. */
export async function removePlaceHero(repo: ContentRepository, place: Place) {
  const refs = place.payload.assetRefs;
  const hero = refs.find((ref) => ref.role === 'hero') ?? refs[0];
  const rest = refs.filter((ref) => ref !== hero).map((ref, order) => ({ ...ref, order }));
  return repo.execute(
    command(
      place.tripId,
      'SetPlacePhoto',
      { expectedRevisionId: place.revisionId, place: nextPlace(place, rest), assets: [] },
      await currentRevision(repo, place.tripId),
    ),
  );
}
