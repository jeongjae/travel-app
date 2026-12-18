import { Temporal } from '@js-temporal/polyfill';
import type { TimeSpec, TripDataset } from '../contracts/v2';

type TripHeader = Pick<TripDataset['header'], 'defaultTimeZone' | 'timeZoneStatus'>;

/** 여행에 확인된 시간대가 있을 때만 그 값을 돌려준다. 확인되지 않았으면 undefined. */
export function confirmedZone(header: TripHeader) {
  return header.timeZoneStatus === 'confirmed' ? header.defaultTimeZone : undefined;
}

/** 기기 시계의 지금을 여행 시간대의 날짜·분 단위 시각으로 바꾼다. 시간대가 확인되지 않았으면 undefined. */
export function nowInTripZone(header: TripHeader, clock: Temporal.Instant = Temporal.Now.instant()) {
  const zone = confirmedZone(header);
  if (!zone) {
    return undefined;
  }
  const zoned = clock.toZonedDateTimeISO(zone);
  return {
    zone,
    date: zoned.toPlainDate().toString(),
    clock: zoned.toPlainTime().toString({ smallestUnit: 'minute' }),
  };
}

/** 방문 기록 한 번 누르기: 지금 시각을 여행 시간대의 현지 시각으로 만든다. */
export function visitNowTime(header: TripHeader, clock?: Temporal.Instant): TimeSpec | undefined {
  const now = nowInTripZone(header, clock);
  if (!now) {
    return undefined;
  }
  return { precision: 'local', date: now.date, localTime: now.clock, timeZone: now.zone, timeZoneStatus: 'confirmed' };
}

/**
 * 방문 기록 한 번 누르기(시간대 미확인 여행): 기기 시계의 지금을 기기 시간대의 날짜·분으로 저장한다.
 * 시간대는 `unknown`으로 남겨 나중에 정정할 수 있게 한다. 여행 시간대가 확인됐으면 그 값을 쓴다.
 */
export function visitNowTimeOrDevice(
  header: TripHeader,
  clock: Temporal.Instant = Temporal.Now.instant(),
  deviceZone: string = Temporal.Now.timeZoneId(),
): TimeSpec {
  const confirmed = visitNowTime(header, clock);
  if (confirmed) {
    return confirmed;
  }
  const local = clock.toZonedDateTimeISO(deviceZone);
  return {
    precision: 'local',
    date: local.toPlainDate().toString(),
    localTime: local.toPlainTime().toString({ smallestUnit: 'minute' }),
    timeZoneStatus: 'unknown',
  };
}

/**
 * 방문 기록 창을 열 때의 시작값. 여행 시간대가 확인됐으면 그 지금 시각,
 * 확인되지 않았으면 보고 있는 날짜(없으면 오늘)와 기기 지금 시각을 채운다.
 */
export function visitFormDefault(
  header: TripHeader,
  viewDate: string | undefined,
  clock: Temporal.Instant = Temporal.Now.instant(),
): TimeSpec {
  const confirmed = visitNowTime(header, clock);
  if (confirmed) {
    return confirmed;
  }
  const local = clock.toZonedDateTimeISO(Temporal.Now.timeZoneId());
  return {
    precision: 'local',
    date: viewDate ?? local.toPlainDate().toString(),
    localTime: local.toPlainTime().toString({ smallestUnit: 'minute' }),
    timeZoneStatus: 'unknown',
  };
}

/**
 * 기록 폼의 시작값. 날짜는 보고 있는 날짜, 시각은 그 날짜가 오늘일 때만 지금 시각이다.
 * 지난 날을 보며 기록할 때 지금 시각을 넣으면 사실과 다르므로 날짜만 채운다.
 */
export function recordFormDefault(
  header: TripHeader,
  viewDate: string | undefined,
  clock?: Temporal.Instant,
): TimeSpec {
  const now = nowInTripZone(header, clock);
  if (now && (!viewDate || viewDate === now.date)) {
    return visitNowTime(header, clock)!;
  }
  if (viewDate) {
    return { precision: 'date', date: viewDate };
  }
  return { precision: 'unspecified' };
}

export function nextDay(date: string) {
  return Temporal.PlainDate.from(date).add({ days: 1 }).toString();
}
