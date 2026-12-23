import type { ContentRevision, PlanVersion } from '../contracts/v2';
import { formatLongDate } from './date-format';
import { DayOuting } from './DayOuting';
import { placeQuery } from './map-links';
import { PlaceMapLinks } from './PlaceMapLinks';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/** 날짜별 일정 장소를 순서대로 보이고, 각 장소를 Google 지도로 연다. */
export function TripPlaceMaps({
  plan,
  places,
  regions,
}: {
  plan: PlanVersion;
  places: readonly Place[];
  regions: readonly Region[];
}) {
  const days = plan.days
    .toSorted((a, b) => a.ordinal - b.ordinal)
    .map((day) => {
      const seen = new Set<string>();
      const stops = plan.items
        .filter((item) => item.dayId === day.dayId)
        .toSorted((a, b) => a.order - b.order)
        .flatMap((item) => item.placeLinks)
        .flatMap((link) => {
          const place = places.find((candidate) => candidate.entityId === link.placeId);
          if (!place || seen.has(place.entityId)) {
            return [];
          }
          seen.add(place.entityId);
          return [place];
        });
      return { day, stops };
    })
    .filter(({ stops }) => stops.length);
  if (!days.length) {
    return <p className="muted">일정에 연결된 장소가 없습니다.</p>;
  }
  return (
    <>
      {days.map(({ day, stops }) => (
        <section key={day.dayId} className="map-day" aria-label={formatLongDate(day.date)}>
          <h3>{formatLongDate(day.date)}</h3>
          <DayOuting
            stops={stops.map((place) => ({ name: place.payload.name, query: placeQuery(place, regions) }))}
            region=""
            date={day.date}
          />
          <ol>
            {stops.map((place) => (
              <li key={place.entityId}>
                <span>{place.payload.name}</span>
                <span className="map-day-links">
                  <PlaceMapLinks name={place.payload.name} query={placeQuery(place, regions)} />
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
