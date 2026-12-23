import { Temporal } from '@js-temporal/polyfill';
import type { PlanVersion, TripDataset } from './contracts/v2/index';
import { isProblem, stayRange } from './plan/manual-stays';

/** 한 여행의 날짜 수 한도. 새 여행 만들기·계획 가져오기·날짜 더하기가 같이 쓴다. */
export const MAX_TRIP_DAYS = 3660;

type PlanDay = PlanVersion['days'][number];

/**
 * 콘텐츠 참조 없는 빈 날짜 행. 제목은 일자, 도시는 빈 글, 시각은 일자만, 지역·야간 지역은 미설정이다.
 * 새 여행 만들기(`trip-factory.ts`)와 날짜 더하기(`add-day` 연산)가 같은 모양을 쓴다.
 */
export function emptyPlanDay(fields: {
  tripId: string;
  planVersionId: string;
  dayId: string;
  ordinal: number;
  date: string;
}): PlanDay {
  return {
    tripId: fields.tripId,
    planVersionId: fields.planVersionId,
    dayId: fields.dayId,
    ordinal: fields.ordinal,
    date: fields.date,
    cityText: '',
    title: fields.date,
    regionIds: [],
    time: { start: { precision: 'date', date: fields.date } },
    transport: [],
    food: [],
    highlights: [],
    needsReview: [],
    assetRefs: [],
  };
}

export const PREPEND_DAY_BLOCKED = '방문 기록이나 메모가 있는 여행은 앞에 날짜를 더할 수 없습니다.';
export const REMOVE_START_DAY_BLOCKED = '방문 기록이나 메모가 있는 여행은 앞에서 날짜를 뺄 수 없습니다.';

/**
 * 앞에 날짜 더하기·앞에서 날짜 빼기를 막는 기록(방문 기록·정정, 메모, 옛 방문 표시)이 있는가. 저장소와 화면이 같이 쓴다.
 * 옛 표시(`legacy-state`)는 상태가 `visited`일 때만 막는다.
 */
export function blocksPrependDay(records: readonly TripDataset['records'][number][]): boolean {
  return records.some((record) => {
    if (record.kind === 'actual' || record.kind === 'note') {
      return true;
    }
    return record.kind === 'legacy-state' && record.payload.state === 'visited';
  });
}

/**
 * 맨 앞·맨 끝의 빈 날짜 하루를 뺄 수 있는지 검사한다. 뺄 수 없으면 화면에 그대로 보여 줄 이유를 돌려준다.
 * 저장소(`remove-day`)와 날짜 빼기 화면이 같은 기준을 쓴다.
 */
export function removeDayProblem(
  trip: Pick<TripDataset, 'header' | 'plans' | 'records'>,
  plan: PlanVersion,
  position: 'start' | 'end',
  dayId: string,
): string | undefined {
  if (plan.days.length < 2) {
    return '날짜가 하루뿐인 여행은 날짜를 뺄 수 없습니다.';
  }
  const sorted = plan.days.toSorted((a, b) => a.ordinal - b.ordinal);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first?.date !== trip.header.startDate || last?.date !== trip.header.endDate) {
    return '지금 계획의 날짜가 여행 기간과 맞지 않아 날짜를 뺄 수 없습니다.';
  }
  const targetDay = position === 'start' ? first : last;
  if (!targetDay || targetDay.dayId !== dayId) {
    return '맨 앞이나 맨 끝 날짜만 뺄 수 있습니다.';
  }
  if (position === 'start' && blocksPrependDay(trip.records)) {
    return REMOVE_START_DAY_BLOCKED;
  }
  if (plan.items.some((item) => item.dayId === targetDay.dayId)) {
    return '이 날짜에 활동이 남아 있어 뺄 수 없습니다. 활동을 먼저 옮기거나 지워 주세요.';
  }
  if (plan.legs.some((leg) => leg.dayId === targetDay.dayId)) {
    return '이 날짜에 이동이 남아 있어 뺄 수 없습니다. 이동을 먼저 지워 주세요.';
  }
  const hasOvernightStay = plan.stays.some((stay) => {
    const range = stayRange(stay);
    if (isProblem(range)) {
      return false;
    }
    return range.checkin <= targetDay.date && (targetDay.date < range.checkout || range.checkin === range.checkout);
  });
  if (hasOvernightStay) {
    return '이 날짜 밤의 숙박이 남아 있어 뺄 수 없습니다. 숙박을 먼저 수정하거나 지워 주세요.';
  }
  if (targetDay.assetRefs.length > 0) {
    return '이 날짜에 연결된 사진이 있어 뺄 수 없습니다.';
  }
  const relatedDayIds = new Set<string>([targetDay.dayId]);
  const relatedActivityIds = new Set<string>();
  const allPlans = trip.plans.some((version) => version.planVersionId === plan.planVersionId)
    ? trip.plans
    : [...trip.plans, plan];
  for (const version of allPlans) {
    for (const day of version.days) {
      if (day.dayId === targetDay.dayId || day.date === targetDay.date) {
        relatedDayIds.add(day.dayId);
      }
    }
  }
  for (const version of allPlans) {
    for (const item of version.items) {
      if (relatedDayIds.has(item.dayId) || item.time.start.date === targetDay.date) {
        relatedActivityIds.add(item.activityId);
      }
    }
  }
  for (const record of trip.records) {
    if (record.kind === 'note') {
      const { targetKind, entityId } = record.payload.targetRef;
      if (
        (targetKind === 'day' && relatedDayIds.has(entityId)) ||
        (targetKind === 'activity' && relatedActivityIds.has(entityId))
      ) {
        return '이 날짜나 활동에 연결된 메모가 있어 뺄 수 없습니다.';
      }
    }
    if (record.kind === 'actual') {
      if (
        (record.payload.activityId !== undefined && relatedActivityIds.has(record.payload.activityId)) ||
        record.payload.time.start.date === targetDay.date
      ) {
        return '이 날짜나 활동의 현장 기록이 있어 뺄 수 없습니다.';
      }
    }
    if (record.kind === 'legacy-state' && record.payload.originalTime?.date === targetDay.date) {
      return '이 날짜나 활동의 현장 기록이 있어 뺄 수 없습니다.';
    }
  }
  return undefined;
}

/** `YYYY-MM-DD` 일자에 날 수를 더한다(음수면 뺀다). */
export function shiftDate(date: string, days: number): string {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}
