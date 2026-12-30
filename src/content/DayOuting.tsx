import { routeSegments, weatherHref } from './day-outing';
import { useMapProvider } from './map-provider';

/** 하루의 동선 열기와 날씨 예보. 둘 다 앱 밖(지도·검색)에서 연다. */
export function DayOuting({
  stops,
  region,
  date,
}: {
  stops: readonly { name: string; query: string }[];
  region: string;
  date: string;
}) {
  const segments = routeSegments(stops, useMapProvider());
  const weather = weatherHref(region, date);
  if (!segments.length && !weather) {
    return null;
  }
  return (
    <div className="day-outing" role="group" aria-label="이 날 동선과 날씨">
      {segments.map((segment, index) => (
        <a key={segment.href} href={segment.href} target="_blank" rel="noreferrer">
          {segments.length > 1 ? `동선 ${index + 1}: ${segment.from} → ${segment.to}` : '이 날 동선 열기'}
        </a>
      ))}
      {weather ? (
        <a href={weather} target="_blank" rel="noreferrer">
          {region} 날씨 예보
        </a>
      ) : null}
    </div>
  );
}
