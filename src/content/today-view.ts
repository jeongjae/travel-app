import { Temporal } from '@js-temporal/polyfill';
import type { FieldRecord, PlanVersion, TimeSpec, TripDataset } from '../contracts/v2';
import { nowInTripZone } from './quick-time';
import { timeLabel } from './ui';

/** 오늘 화면(U6)의 표시 규칙. 저장 값은 읽기만 한다. */

type Leg = PlanVersion['legs'][number];
type TripHeader = Pick<TripDataset['header'], 'defaultTimeZone' | 'timeZoneStatus'>;

/** 그때의 여행 날짜: 확인된 여행 시간대의 날짜이고, 시간대가 확인되지 않았으면 기기 날짜다. */
export function tripDateAt(header: TripHeader, at: Temporal.Instant, deviceZone: string) {
  return nowInTripZone(header, at)?.date ?? at.toZonedDateTimeISO(deviceZone).toPlainDate().toString();
}

/** 여행을 연 뒤 여행 날짜가 바뀌었는가. 켜 둔 앱을 다시 꺼냈을 때 오늘을 다시 고를지 정한다. */
export function tripDateChanged(
  header: TripHeader,
  openedAt: Temporal.Instant,
  now: Temporal.Instant,
  deviceZone: string = Temporal.Now.timeZoneId(),
) {
  return tripDateAt(header, openedAt, deviceZone) !== tripDateAt(header, now, deviceZone);
}

/** 여행을 열 때 고를 날: 오늘이 계획 날짜면 그날의 dayId, 아니면 undefined(첫째 날을 쓴다). */
export function todayDayId(
  plan: { days: ReadonlyArray<{ dayId: string; date: string }> },
  header: TripHeader,
  now: Temporal.Instant,
  deviceZone: string = Temporal.Now.timeZoneId(),
): string | undefined {
  const today = tripDateAt(header, now, deviceZone);
  return plan.days.find((day) => day.date === today)?.dayId;
}

function hasClock(time: TimeSpec) {
  return time.precision === 'local' || time.precision === 'instant';
}

export function clockLabel(time: TimeSpec) {
  return time.precision === 'local' || time.precision === 'instant' ? time.localTime.slice(0, 5) : timeLabel(time);
}

function nextDaySuffix(start: TimeSpec, end: TimeSpec) {
  return start.date && end.date && end.date > start.date ? ' (다음 날)' : '';
}

/** 계획 시각: `10:00 ~ 11:30`, 다음 날 끝나면 `23:30 ~ 00:30 (다음 날)`. 타임라인과 지금·다음 카드가 같이 쓴다. */
export function planTimeLabel(time: { start: TimeSpec; end?: TimeSpec }) {
  if (!time.end) {
    return clockLabel(time.start);
  }
  return `${clockLabel(time.start)} ~ ${clockLabel(time.end)}${nextDaySuffix(time.start, time.end)}`;
}

/** 기록 시각: `10:00~11:30`. 시작에 시각이 없으면 빈 문자열, 종료에 시각이 없으면 시작만 쓴다. */
export function recordTimeLabel(time: { start: TimeSpec; end?: TimeSpec }) {
  if (!hasClock(time.start)) {
    return '';
  }
  if (!time.end || !hasClock(time.end)) {
    return clockLabel(time.start);
  }
  return `${clockLabel(time.start)}~${clockLabel(time.end)}${nextDaySuffix(time.start, time.end)}`;
}

/**
 * 하루 머리의 지역 줄. 하루 지역이 곧 숙박 지역이면 이름 하나만, 둘 다 없으면 빈 문자열이다.
 * 하루 지역만 있으면(귀국일 등) `숙박 지역 없음`을 적어 "그곳에서 묵는 날"과 구분한다.
 */
export function dayRegionText(regionNames: string[], overnightName?: string) {
  const regions = regionNames.join(', ');
  if (!regions) {
    return overnightName ? `숙박 지역 ${overnightName}` : '';
  }
  return regions === overnightName ? regions : `${regions} · 숙박 지역 ${overnightName ?? '없음'}`;
}

const legModeLabels = new Map([
  ['walk', '도보'],
  ['train', '기차'],
  ['subway', '지하철'],
  ['metro', '지하철'],
  ['bus', '버스'],
  ['tram', '노면전차'],
  ['taxi', '택시'],
  ['car', '자동차'],
  ['drive', '자동차'],
  ['flight', '항공'],
  ['plane', '항공'],
  ['ferry', '배'],
  ['boat', '배'],
  ['bike', '자전거'],
  ['bicycle', '자전거'],
]);

/** 이동 수단은 자유 글이다. 아는 영어 값만 한국어로 보이고 그 밖의 글은 그대로 둔다. */
export function legModeLabel(mode: string) {
  return legModeLabels.get(mode.trim().toLowerCase()) ?? mode;
}

/** 이동 한 줄: `도보 · 10분 · 800m · 노선`. 없는 값은 뺀다. */
export function legSummary(leg: Pick<Leg, 'mode' | 'durationText' | 'distanceText' | 'lineText'>) {
  return [legModeLabel(leg.mode), leg.durationText, leg.distanceText, leg.lineText].filter(Boolean).join(' · ');
}

/** 화면 순서로 놓인 그날 활동에서, 이동의 도착이 출발 바로 다음 활동인가. */
export function isAdjacentLeg(
  leg: Pick<Leg, 'fromActivityId' | 'toActivityId'>,
  orderedItems: ReadonlyArray<{ activityId: string }>,
) {
  const from = orderedItems.findIndex((item) => item.activityId === leg.fromActivityId);
  return from >= 0 && orderedItems[from + 1]?.activityId === leg.toActivityId;
}

/** 두 YYYY-MM-DD 날짜 사이 일수(toDate - fromDate). */
export function daysUntilDate(fromDate: string, toDate: string) {
  return Temporal.PlainDate.from(fromDate).until(Temporal.PlainDate.from(toDate), { largestUnit: 'day' }).days;
}

/** 여행 종료 뒤 오늘 탭에서 보여 줄 전체 방문·건너뜀·예정 외·기록 없음 요약. */
export function tripPostSummary(plan: PlanVersion | undefined, records: readonly FieldRecord[]) {
  const superseded = new Set(records.flatMap((r) => (r.supersedes ? [r.supersedes] : [])));
  const latestActuals = records.filter(
    (r): r is Extract<FieldRecord, { kind: 'actual' }> => r.kind === 'actual' && !superseded.has(r.recordId),
  );
  let visited = 0;
  let skipped = 0;
  let unplanned = 0;
  const recordedActivityIds = new Set<string>();
  for (const record of latestActuals) {
    if (record.payload.activityId) {
      recordedActivityIds.add(record.payload.activityId);
    }
    if (record.payload.outcome === 'visited') {
      visited += 1;
    } else if (record.payload.outcome === 'skipped') {
      skipped += 1;
    } else {
      unplanned += 1;
    }
  }
  const missing = (plan?.items ?? []).filter((item) => !recordedActivityIds.has(item.activityId)).length;
  return { visited, skipped, unplanned, missing };
}

/** 지금·다음 카드의 머리말. 시작했으면 `지금 · 11:45까지`, 시작 전이면 `다음 · 35분 뒤`. `local`은 그날 시간대의 현재 시각이다. */
export function nowStatus(time: { start: TimeSpec; end?: TimeSpec }, local: Temporal.PlainDateTime) {
  const { start, end } = time;
  if ((start.precision !== 'local' && start.precision !== 'instant') || !start.date) {
    return { started: false, label: '다음' };
  }
  const startAt = Temporal.PlainDateTime.from(`${start.date}T${start.localTime}`);
  if (Temporal.PlainDateTime.compare(startAt, local) <= 0) {
    const until = end && hasClock(end) ? ` · ${clockLabel(end)}까지` : '';
    return { started: true, label: `지금${until}` };
  }
  const minutes = Math.ceil(local.until(startAt, { largestUnit: 'minute' }).total({ unit: 'minute' }));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const wait = [hours ? `${hours}시간` : '', rest ? `${rest}분` : ''].filter(Boolean).join(' ');
  return { started: false, label: `다음 · ${wait} 뒤` };
}
