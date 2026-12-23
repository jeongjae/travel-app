import type { PlanVersion } from '../contracts/v2';
import type { BookingContent } from './prep-items';

/** 그 날짜에 묵는 숙소. 퇴실일은 뺀다. */
export function staysOn(plan: Pick<PlanVersion, 'stays'>, date: string) {
  return plan.stays.filter(
    (stay) =>
      stay.time.start.date && stay.time.start.date <= date && (!stay.time.end?.date || date < stay.time.end.date),
  );
}

/** 그 날짜의 예약 가운데 그날 활동에 붙지 않은 것. 붙은 것은 활동 쪽에서 센다. */
export function looseBookings(bookings: readonly BookingContent[], items: PlanVersion['items'], date: string) {
  return bookings.filter(
    (booking) =>
      booking.payload.time.start.date === date &&
      !booking.payload.activityIds.some((id) => items.some((item) => item.activityId === id)),
  );
}

/** 전체 일정 카드의 한 줄 요약: 일정 수, 첫 시각, 숙소, 예약 수. 없는 것은 뺀다. */
export function daySummary(
  plan: Pick<PlanVersion, 'items' | 'stays'>,
  day: { dayId: string; date: string },
  bookings: readonly BookingContent[],
) {
  // 숙소 활동은 숙소로 따로 적으므로 일정 수에서 뺀다.
  const items = plan.items.filter((item) => item.dayId === day.dayId && item.category !== '숙박');
  const first = items
    .flatMap(({ time: { start } }) =>
      start.precision === 'local' || start.precision === 'instant' ? [start.localTime.slice(0, 5)] : [],
    )
    .toSorted()[0];
  const stays = staysOn(plan, day.date)
    .map((stay) => stay.baseText)
    .filter(Boolean);
  const reservations =
    items.filter((item) => item.reservationText || item.bookingIds.length).length +
    looseBookings(bookings, items, day.date).length;
  return [
    items.length ? `일정 ${items.length}개` : '',
    first ? `${first} 시작` : '',
    stays.length ? `숙소 ${stays.join(', ')}` : '',
    reservations ? `예약 ${reservations}건` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
