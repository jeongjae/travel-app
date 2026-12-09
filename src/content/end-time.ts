import { timeSpecSchema, type TimeSpec } from '../contracts/v2';
import { MAX_SPAN_MINUTES } from '../plan-import/time-cell';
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

export const OVERNIGHT_TOO_LONG = '자정을 넘는 일정은 12시간 이내여야 합니다. 종료 시각을 확인하세요.';

function minutesOf(clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * 자정 넘김 길이 검사(화면 입력 검사만). 종료가 시작보다 이를 때만 다음 날 종료로 보고 12시간을 넘으면 문구를 돌려준다.
 * 같은 날 안의 긴 일정은 막지 않는다(AI 제안 검사와 같은 기준). 종료 칸을 건드리지 않았으면 검사하지 않는다.
 */
export function overnightProblem(startClock: string, endClock: string, endTouched: boolean): string | undefined {
  if (!endTouched || !endIsBeforeStart(startClock, endClock)) {
    return undefined;
  }
  const span = minutesOf(endClock) + 24 * 60 - minutesOf(startClock);
  return span > MAX_SPAN_MINUTES ? OVERNIGHT_TOO_LONG : undefined;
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
