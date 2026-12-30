import type { ContentRevision } from '../contracts/v2';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/**
 * Google 지도 URL(https://developers.google.com/maps/documentation/urls). API 키 없이 이름으로 연다.
 * 좌표를 저장하지 않으므로, 지도 검색어(장소의 첫 별칭, 보통 현지 표기)가 있으면 그대로 쓴다.
 * 없으면 장소 이름에 지역 이름을 붙여 같은 이름의 다른 곳이 열리는 일을 줄인다.
 */
export function placeQuery(place: Place, regions: readonly Region[]) {
  const search = place.payload.aliases[0]?.trim();
  if (search) {
    return search;
  }
  const name = place.payload.name.trim();
  const region = regions.find((candidate) => place.payload.regionIds.includes(candidate.entityId));
  const regionName = region?.payload.name.trim() ?? '';
  return regionName && !name.includes(regionName) ? `${name} ${regionName}` : name;
}

export function mapSearchUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** 출발지를 비우면 지도 앱이 현재 위치에서 출발한다. */
export function mapDirectionsUrl(destination: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/**
 * 해외 여행에서 지도 검색어 없이 한글 이름으로 지도를 여는 장소인가. Google 지도가 현지 장소를 못 찾을 수 있다.
 * 한국 시간대 여행은 한글 이름으로 찾을 수 있어 제외한다.
 */
export function needsMapName(place: Place, timeZone: string | undefined) {
  return timeZone !== 'Asia/Seoul' && !place.payload.aliases[0]?.trim() && /[가-힣]/.test(place.payload.name);
}
