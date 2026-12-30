import type { ContentRevision, PlanVersion } from '../contracts/v2';
import { categoryOf, splitPlaceSummary } from '../plan-update';
import { closedWarning } from './closed-days';
import { clockOfTime } from './end-time';

type Place = Extract<ContentRevision, { kind: 'place' }>;

/** 일정 카드: 그날이 장소의 휴무 요일이면 알린다. */
export function ClosedNotice({ place, date }: { place: Place; date: string }) {
  const warning = closedWarning(splitPlaceSummary(place.payload.summary).closed, date);
  return warning ? <p className="notice">{warning}</p> : null;
}

/** 공연장이거나 예약 안내가 있는 곳은 장소 화면에서 바로 예약을 남긴다. */
export function needsBooking(places: readonly Place[], placeId: string) {
  const place = places.find((candidate) => candidate.entityId === placeId);
  return Boolean(
    place &&
    (categoryOf(place.payload.placeKind) === 'performance' || splitPlaceSummary(place.payload.summary).booking),
  );
}

/** 장소에서 여는 새 예약: 이름·링크를 채우고, 일정에 한 번 들어 있으면 그 날짜·시각·활동까지 잇는다. */
export function placeBookingPrefill(place: Place | undefined, plan: PlanVersion | undefined) {
  if (!place) {
    return undefined;
  }
  const items = plan?.items.filter((item) => item.placeLinks.some((link) => link.placeId === place.entityId)) ?? [];
  const only = items.length === 1 ? items[0] : undefined;
  const date = only ? plan?.days.find((day) => day.dayId === only.dayId)?.date : undefined;
  return {
    fields: {
      type: categoryOf(place.payload.placeKind) === 'food' ? '식당' : '티켓',
      title: place.payload.name,
      officialUrl: place.payload.wikiRef ?? '',
      note: splitPlaceSummary(place.payload.summary).booking ?? '',
      ...(only && date ? { date, time: clockOfTime(only.time.start) } : {}),
    },
    link: {
      placeId: place.entityId,
      activityIds: only ? [only.activityId] : [],
      ...(only ? { planVersionId: only.planVersionId } : {}),
    },
  };
}
