import type { PlanVersion } from '../contracts/v2';
import type { PlaceKindCode } from '../plan-update/place-categories';

type Item = PlanVersion['items'][number];

/** 장소 분류를 일정의 종류 글로 바꾼다. */
export const ACTIVITY_CATEGORY_OF: Record<PlaceKindCode, string> = {
  sight: '관광',
  food: '식사',
  cafe: '휴식',
  museum: '관광',
  gallery: '관광',
  performance: '관광',
  shopping: '쇼핑',
  lodging: '기타',
  transport: '이동',
  spot: '기타',
};

/** 분류별 머무는 시간(분)과 먼저 권할 시작 시각. */
const DEFAULTS: Record<PlaceKindCode, { minutes: number; starts: string[] }> = {
  sight: { minutes: 90, starts: ['10:00', '14:00'] },
  food: { minutes: 60, starts: ['12:00', '18:30'] },
  cafe: { minutes: 60, starts: ['15:00', '10:00'] },
  museum: { minutes: 120, starts: ['10:00', '14:00'] },
  gallery: { minutes: 120, starts: ['10:00', '14:00'] },
  performance: { minutes: 120, starts: ['19:00', '14:00'] },
  shopping: { minutes: 60, starts: ['16:00', '11:00'] },
  lodging: { minutes: 60, starts: ['15:00'] },
  transport: { minutes: 60, starts: ['09:00'] },
  spot: { minutes: 60, starts: ['10:00', '14:00'] },
};

const toMinutes = (clock: string) => {
  const [hours, minutes] = clock.split(':').map(Number);
  return hours * 60 + minutes;
};
const toClock = (value: number) =>
  `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

/** 그날의 시각 있는 일정. 종료가 없으면 30분으로 본다. */
function busyRanges(items: readonly Item[]) {
  return items.flatMap(({ time }) => {
    if (!('localTime' in time.start)) {
      return [];
    }
    const start = toMinutes(time.start.localTime);
    const end = time.end && 'localTime' in time.end ? toMinutes(time.end.localTime) : start + 30;
    return [{ start, end: end < start ? 24 * 60 : end }];
  });
}

/** 그날 빈 시간을 권한다. 권할 빈 시간이 없으면 첫 기본 시각과 함께 `free: false`. */
export function suggestSlot(kind: PlaceKindCode, dayItems: readonly Item[]) {
  const { minutes, starts } = DEFAULTS[kind];
  const busy = busyRanges(dayItems);
  const isFree = (start: number) => busy.every((range) => start + minutes <= range.start || start >= range.end);
  const halfHours = Array.from({ length: 25 }, (_, index) => 9 * 60 + index * 30);
  const found = [...starts.map(toMinutes), ...halfHours].find(isFree);
  const start = found ?? toMinutes(starts[0]);
  return { start: toClock(start), end: toClock(Math.min(start + minutes, 23 * 60 + 59)), free: found !== undefined };
}
