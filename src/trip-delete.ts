import { Temporal } from '@js-temporal/polyfill';
import type { TripDataset } from './contracts/v2';

type TripHeader = Pick<TripDataset['header'], 'startDate' | 'endDate' | 'defaultTimeZone' | 'timeZoneStatus'>;

/** 여행 삭제 화면에 보이는 지울 수 없는 이유. */
export type TripDeleteBlock = 'during' | 'past';

/**
 * 그때의 여행 날짜: 확인된 여행 시간대가 있으면 그 시간대의 날짜, 없으면 기기 시간대의 날짜다.
 * 오늘 화면(`tripDateAt`)과 같은 규칙이다. 저장소도 쓰므로 화면 모듈에 기대지 않고 여기에 둔다.
 */
export function tripTodayDate(
  header: Pick<TripHeader, 'defaultTimeZone' | 'timeZoneStatus'>,
  at: Temporal.Instant,
  deviceZone: string,
) {
  const zone = header.timeZoneStatus === 'confirmed' && header.defaultTimeZone ? header.defaultTimeZone : deviceZone;
  return at.toZonedDateTimeISO(zone).toPlainDate().toString();
}

/**
 * 여행을 지울 수 없는 이유. 시작일이 오늘 뒤인 여행(아직 가지 않은 여행)만 지울 수 있다.
 * 메모·기록이 있어도 시작 전이면 지울 수 있다(사용자 결정 2026-12-16).
 */
export function tripDeleteBlock(header: TripHeader, today: string): TripDeleteBlock | undefined {
  if (today < header.startDate) {
    return undefined;
  }
  return today > header.endDate ? 'past' : 'during';
}

export const TRIP_DELETE_BLOCK_TEXT: Record<TripDeleteBlock, string> = {
  during: '여행 중',
  past: '다녀온 여행',
};
