import { Temporal } from '@js-temporal/polyfill';

/** 모바일 브라우저의 Google 지도 URL은 경유지가 3곳까지라, 한 구간은 출발·경유 3·도착 5곳이다. */
const STOPS_PER_ROUTE = 5;

/** 하루 방문 순서를 지도 동선 링크로 나눈다. 앞 구간의 도착지가 다음 구간의 출발지다. */
export function routeSegments(stops: readonly { name: string; query: string }[]) {
  const segments: { from: string; to: string; href: string }[] = [];
  for (let start = 0; start < stops.length - 1; start += STOPS_PER_ROUTE - 1) {
    const part = stops.slice(start, start + STOPS_PER_ROUTE);
    const waypoints = part
      .slice(1, -1)
      .map((stop) => stop.query)
      .join('|');
    const params = new URLSearchParams({
      api: '1',
      origin: part[0].query,
      destination: part.at(-1)!.query,
      ...(waypoints ? { waypoints } : {}),
    });
    segments.push({ from: part[0].name, to: part.at(-1)!.name, href: `https://www.google.com/maps/dir/?${params}` });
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
