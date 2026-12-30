import type { ContentRevision } from '../contracts/v2';
import { mapProviderOf, type MapProvider } from './map-provider';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/**
 * 지도 검색에 쓸 글. 지도는 API 키 없이 이름으로 연다(Google: https://developers.google.com/maps/documentation/urls).
 * 좌표를 저장하지 않으므로, 지도 검색어(장소의 첫 별칭, 해외는 보통 영어 이름)가 있으면 그대로 쓴다.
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

/** 영어가 아닌 글자(한글·한자·가나 등)가 섞인 검색어인가. */
export function hasNonLatinLetter(text: string) {
  return /(?!\p{Script=Latin})\p{L}/u.test(text);
}

/**
 * AI가 지도 검색어를 채워야 하는 장소인가. 한국 시간대 여행은 한글 이름으로 찾을 수 있다.
 * 그 밖의 해외는 영어가 기본이라, 검색어가 비었거나 영어가 아닌 글자면 채운다.
 * 중국 본토(Apple 지도)는 중국어 검색어를 그대로 둔다.
 */
export function needsMapName(place: Place, timeZone: string | undefined) {
  if (timeZone === 'Asia/Seoul') {
    return false;
  }
  const search = place.payload.aliases[0]?.trim();
  if (!search) {
    return /[가-힣]/.test(place.payload.name);
  }
  return mapProviderOf(timeZone) === 'google' && hasNonLatinLetter(search);
}
