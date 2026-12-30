import type { ContentRevision } from '../contracts/v2';
import type { MapProvider } from './map-provider';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/**
 * 지도 검색에 쓸 글. 지도는 API 키 없이 이름으로 연다(Google: https://developers.google.com/maps/documentation/urls).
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

/** Apple 지도 통합 URL: https://developer.apple.com/documentation/mapkit/unified-map-urls (iOS 18.4 이상). */
const APPLE_MAPS = 'https://maps.apple.com';

export function mapSearchUrl(query: string, provider: MapProvider = 'google') {
  return provider === 'apple'
    ? `${APPLE_MAPS}/search?query=${encodeURIComponent(query)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** 출발지를 비우면 지도 앱이 현재 위치에서 출발한다. */
export function mapDirectionsUrl(destination: string, provider: MapProvider = 'google') {
  return provider === 'apple'
    ? `${APPLE_MAPS}/directions?destination=${encodeURIComponent(destination)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/** 출발지·경유지·도착지를 지정한 동선. */
export function mapRouteUrl(
  origin: string,
  destination: string,
  waypoints: readonly string[],
  provider: MapProvider = 'google',
) {
  if (provider === 'apple') {
    const params = new URLSearchParams({ source: origin, destination });
    waypoints.forEach((waypoint) => params.append('waypoint', waypoint));
    return `${APPLE_MAPS}/directions?${params.toString().replaceAll('+', '%20')}`;
  }
  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    ...(waypoints.length ? { waypoints: waypoints.join('|') } : {}),
  });
  return `https://www.google.com/maps/dir/?${params}`;
}

/** 해외 여행에서 지도 검색어 없이 한글 이름만 있는 장소인가. 한국 시간대 여행은 한글 이름으로 찾을 수 있다. */
export function needsMapName(place: Place, timeZone: string | undefined) {
  return timeZone !== 'Asia/Seoul' && !place.payload.aliases[0]?.trim() && /[가-힣]/.test(place.payload.name);
}
