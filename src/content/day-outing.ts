import { Temporal } from '@js-temporal/polyfill';
import { mapRouteUrl } from './map-links';
import type { MapProvider } from './map-provider';

/**
 * 한 링크에 넣는 곳 수. 모바일 브라우저의 Google 지도 URL은 경유지가 3곳까지라 출발·경유 3·도착 5곳이다.
 * Apple 지도는 앱의 경로 한도(15곳)까지 한 링크에 넣는다.
 */
const STOPS_PER_ROUTE: Record<MapProvider, number> = { google: 5, apple: 15 };

/** 하루 방문 순서를 지도 동선 링크로 나눈다. 앞 구간의 도착지가 다음 구간의 출발지다. */
export function routeSegments(stops: readonly { name: string; query: string }[], provider: MapProvider = 'google') {
  const segments: { from: string; to: string; href: string }[] = [];
  const size = STOPS_PER_ROUTE[provider];
  for (let start = 0; start < stops.length - 1; start += size - 1) {
    const part = stops.slice(start, start + size);
    const waypoints = part.slice(1, -1).map((stop) => stop.query);
    const href = mapRouteUrl(part[0].query, part.at(-1)!.query, waypoints, provider);
    segments.push({ from: part[0].name, to: part.at(-1)!.name, href });
  }
  return segments;
}

/** 예보를 볼 만한 날짜(오늘부터 14일 안)에만 날씨 링크를 보인다. 날짜 지정 예보 URL은 없어 지역 검색으로 연다. */
export function weatherHref(region: string, date: string, today: string = Temporal.Now.plainDateISO().toString()) {
  const days = Temporal.PlainDate.from(today).until(date, { largestUnit: 'days' }).days;
  return region && days >= 0 && days <= 14
    ? `https://www.google.com/search?q=${encodeURIComponent(`${region} 날씨`)}`
    : undefined;
}
