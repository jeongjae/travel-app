import { Temporal } from '@js-temporal/polyfill';
import type { PlanVersion, TripDataset } from './contracts/v2/index';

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

/**
 * 앞에 날짜 더하기를 막는 기록(방문 기록·정정, 메모, 옛 방문 표시)이 있는가. 저장소와 화면이 같이 쓴다.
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

/** `YYYY-MM-DD` 일자에 날 수를 더한다(음수면 뺀다). */
export function shiftDate(date: string, days: number): string {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}
