import { routeSegments, weatherHref } from './day-outing';

/** 하루의 동선 열기와 날씨 예보. 둘 다 앱 밖(지도·검색)에서 연다. */
export function DayOuting({
  stops,
  region,
  date,
  unnamed = 0,
  onFillNames,
}: {
  stops: readonly { name: string; query: string }[];
  region: string;
  date: string;
  /** 지도 검색어가 없어 지도에서 못 찾을 수 있는 장소 수. */
  unnamed?: number;
  onFillNames?: () => void;
}) {
  const segments = routeSegments(stops);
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
      {unnamed && onFillNames ? (
        <p className="outing-warning">
          지도 검색어가 없는 장소 {unnamed}곳은 지도에서 못 찾을 수 있습니다.{' '}
          <button type="button" className="text-button" onClick={onFillNames}>
            지도 검색어 채우기
          </button>
        </p>
      ) : null}
      {weather ? (
        <a href={weather} target="_blank" rel="noreferrer">
          {region} 날씨 예보
        </a>
      ) : null}
    </div>
  );
}
