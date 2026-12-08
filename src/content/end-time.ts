import { timeSpecSchema, type TimeSpec } from '../contracts/v2';
import { nextDay } from './quick-time';

/**
 * 종료 시각 입력 규칙. 활동 추가·수정과 실제 기록·정정이 같이 쓴다(11/06 야간 일정 결정).
 * 종료는 시각(HH:MM)만 받고, 시작보다 이르면 사용자가 확인한 뒤 다음 날로 저장한다.
 */

/** 시각이 있는 시작·종료 값의 `HH:MM`. 시각이 없으면 빈 문자열. */
export function clockOfTime(time?: TimeSpec): string {
  if (time && (time.precision === 'local' || time.precision === 'instant')) {
    return time.localTime.slice(0, 5);
  }
  return '';
}

/** 종료 시각이 시작 시각보다 이른가(다음 날 확인이 필요한가). */
export function endIsBeforeStart(startClock: string, endClock: string): boolean {
  return Boolean(endClock && startClock && endClock < startClock);
}

/**
 * 입력한 종료 시각으로 종료 값을 만든다. 비우면 종료 없음.
 * 날짜는 `baseDate`(다음 날로 확인하면 그다음 날), 시간대는 시작 값의 시간대를 따른다.
 */
export function endTimeSpec(
  start: TimeSpec,
  endClock: string,
  baseDate: string,
  spansMidnight: boolean,
): TimeSpec | undefined {
  if (!endClock) {
    return undefined;
  }
  if (start.precision !== 'local' && start.precision !== 'instant') {
    throw new Error('종료 시각은 시작 시각을 먼저 입력한 뒤 정할 수 있습니다.');
  }
  const zone = start.timeZone;
  return timeSpecSchema.parse({
    precision: 'local',
    date: spansMidnight ? nextDay(baseDate) : baseDate,
    localTime: endClock,
    timeZoneStatus: zone ? 'confirmed' : 'unknown',
    ...(zone ? { timeZone: zone } : {}),
  });
}
