// 장소 사진 일괄 넣기: 사진 없는 장소를 모아 서버에서 구글 이미지 첫 사진을 받아 저장한다.
import type { ContentRevision } from '../contracts/v2';
import { aiApiAvailable } from '../hosting';
import type { ContentRepository } from '../repository';
import { aiFetch } from './ai-client.ts';
import { preparePhoto } from './photo-resize';
import { savePlacePhoto } from './place-photo';

export type Place = Extract<ContentRevision, { kind: 'place' }>;

export type FoundImage = { blob: Blob; pageUrl: string };

const AUTO_KEY = 'travel-app-auto-place-photos';
const QUERY_CHARS = 120;

/** "AI 계획으로 장소를 만든 뒤 사진도 찾기" 설정. 기본은 켬이다. */
export function autoPhotosEnabled() {
  try {
    return localStorage.getItem(AUTO_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setAutoPhotos(enabled: boolean) {
  try {
    localStorage.setItem(AUTO_KEY, enabled ? 'on' : 'off');
  } catch {
    /* 저장할 수 없으면 기본값(켬)을 쓴다. */
  }
}

/** 서버에 검색 키가 있는지. 오프라인이거나 연결이 안 되거나 옛 서버면 false. */
export async function photoSearchAvailable() {
  // 오프라인에서는 묻지 않는다(실패한 요청이 콘솔 오류로 남는다).
  if (!aiApiAvailable || !navigator.onLine) {
    return false;
  }
  try {
    const state = await aiFetch<{ photoSearch?: boolean }>('/auth/state');
    return state.photoSearch === true;
  } catch {
    return false;
  }
}

/** 장소마다 검색어("장소 이름 + 지역")와 지금 사진이 있는지. */
export async function photoTargets(repo: ContentRepository, tripId: string) {
  const [places, regions] = await Promise.all([repo.catalog(tripId, 'place'), repo.catalog(tripId, 'region')]);
  const regionNames = new Map(
    regions.flatMap((row) => (row.kind === 'region' ? [[row.entityId, row.payload.name] as const] : [])),
  );
  return places
    .filter((row): row is Place => row.kind === 'place')
    .map((place) => {
      const region = place.payload.regionIds.map((id) => regionNames.get(id)).find(Boolean);
      const query = [place.payload.name, region].filter(Boolean).join(' ').slice(0, QUERY_CHARS);
      return { place, query, hasPhoto: place.payload.assetRefs.length > 0 };
    });
}

/** 구글 이미지 첫 사진. 받을 수 없으면 null. */
export async function findFirstImage(query: string): Promise<FoundImage | null> {
  const { photo } = await aiFetch<{ photo: { mimeType: string; base64: string; pageUrl: string } | null }>(
    '/api/photos/find',
    { query },
  );
  if (!photo) {
    return null;
  }
  const bytes = Uint8Array.from(atob(photo.base64), (char) => char.charCodeAt(0));
  return { blob: new Blob([bytes], { type: photo.mimeType }), pageUrl: photo.pageUrl };
}

/**
 * 저장 직전에 장소를 다시 읽는다. 창을 연 뒤 장소가 바뀌었으면(사진이 새로 들어간 경우 포함) 덮지 않고 false.
 * 사진이 있던 장소는 새 사진이 대표가 되고 옛 대표는 본문 사진으로 남는다("장소 사진 바꾸기"와 같다).
 */
export async function saveFoundImage(repo: ContentRepository, place: Place, image: FoundImage) {
  const current = (await repo.catalog(place.tripId, 'place')).find((row) => row.entityId === place.entityId);
  if (current?.kind !== 'place' || current.revisionId !== place.revisionId) {
    return false;
  }
  await savePlacePhoto(repo, current, await preparePhoto(image.blob), {
    artist: '구글 이미지 검색',
    license: '',
    licenseUrl: '',
    pageUrl: image.pageUrl,
  });
  return true;
}
