import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, it } from 'vitest';
import type { TimeSpec } from '../src/contracts/v2';
import {
  dayRegionText,
  isAdjacentLeg,
  legModeLabel,
  legSummary,
  nowStatus,
  planTimeLabel,
  recordTimeLabel,
  todayDayId,
  tripDateChanged,
} from '../src/content/today-view';

/** U6: 오늘 화면의 표시 규칙. 가상 값만 쓴다. */
const plan = {
  days: [
    { dayId: 'day-1', date: '2032-06-01' },
    { dayId: 'day-2', date: '2032-06-02' },
    { dayId: 'day-3', date: '2032-06-03' },
  ],
};
const paris = { defaultTimeZone: 'Europe/Paris', timeZoneStatus: 'confirmed' } as const;
const unknown = { timeZoneStatus: 'unknown' } as const;
const at = (value: string) => Temporal.Instant.from(value);
const local = (date: string, localTime: string): TimeSpec => ({
  precision: 'local',
  date,
  localTime,
  timeZone: 'Europe/Paris',
  timeZoneStatus: 'confirmed',
});

describe('todayDayId: 여행을 열 때 고를 날', () => {
  it('기기는 서울, 여행은 파리면 파리 날짜로 고른다', () => {
    // 서울은 6월 3일 04:00, 파리는 아직 6월 2일 21:00이다.
    expect(todayDayId(plan, paris, at('2032-06-02T19:00:00Z'), 'Asia/Seoul')).toBe('day-2');
  });

  it('여행 시간대의 자정을 경계로 날이 바뀐다', () => {
    expect(todayDayId(plan, paris, at('2032-06-01T21:59:59Z'), 'UTC')).toBe('day-1');
    expect(todayDayId(plan, paris, at('2032-06-01T22:00:00Z'), 'UTC')).toBe('day-2');
  });

  it('시간대가 확인되지 않았으면 기기 날짜를 쓴다', () => {
    expect(todayDayId(plan, unknown, at('2032-06-02T19:00:00Z'), 'Asia/Seoul')).toBe('day-3');
    expect(todayDayId(plan, unknown, at('2032-06-02T19:00:00Z'), 'Europe/Paris')).toBe('day-2');
  });

  it('여행 전·후이거나 계획에 없는 날짜면 고르지 않는다', () => {
    expect(todayDayId(plan, paris, at('2032-05-31T12:00:00Z'), 'UTC')).toBeUndefined();
    expect(todayDayId(plan, paris, at('2032-06-04T12:00:00Z'), 'UTC')).toBeUndefined();
    expect(
      todayDayId({ days: [plan.days[0], plan.days[2]] }, paris, at('2032-06-02T12:00:00Z'), 'UTC'),
    ).toBeUndefined();
  });
});

describe('tripDateChanged: 켜 둔 앱을 다시 꺼냈을 때', () => {
  const opened = at('2032-06-02T21:50:00Z'); // 파리 6월 2일 23:50, 서울 6월 3일 06:50

  it('여행 시간대의 날짜가 바뀌었을 때만 참이다', () => {
    expect(tripDateChanged(paris, opened, at('2032-06-02T21:59:00Z'), 'Asia/Seoul')).toBe(false);
    expect(tripDateChanged(paris, opened, at('2032-06-03T06:00:00Z'), 'Asia/Seoul')).toBe(true);
  });

  it('기기 날짜만 바뀌고 여행 날짜가 같으면 거짓이다', () => {
    // 서울은 6월 2일 → 3일, 파리는 둘 다 6월 2일이다.
    expect(tripDateChanged(paris, at('2032-06-02T14:00:00Z'), at('2032-06-02T16:00:00Z'), 'Asia/Seoul')).toBe(false);
  });

  it('시간대가 확인되지 않았으면 기기 날짜로 본다', () => {
    expect(tripDateChanged(unknown, opened, at('2032-06-03T06:00:00Z'), 'Asia/Seoul')).toBe(false);
    expect(tripDateChanged(unknown, opened, at('2032-06-03T15:00:00Z'), 'Asia/Seoul')).toBe(true);
  });
});

describe('시각 표시', () => {
  it('계획 시각은 종료와 다음 날을 보인다', () => {
    const start = local('2032-06-02', '10:00:00');
    expect(planTimeLabel({ start })).toBe('10:00');
    expect(planTimeLabel({ start, end: local('2032-06-02', '11:30:00') })).toBe('10:00 ~ 11:30');
    expect(planTimeLabel({ start, end: local('2032-06-03', '00:30:00') })).toBe('10:00 ~ 00:30 (다음 날)');
  });

  it('기록 시각은 시각이 있는 값만 붙인다', () => {
    const start = local('2032-06-02', '10:00:00');
    expect(recordTimeLabel({ start })).toBe('10:00');
    expect(recordTimeLabel({ start, end: local('2032-06-02', '11:30:00') })).toBe('10:00~11:30');
    expect(recordTimeLabel({ start, end: local('2032-06-03', '00:30:00') })).toBe('10:00~00:30 (다음 날)');
    expect(recordTimeLabel({ start, end: { precision: 'date', date: '2032-06-02' } })).toBe('10:00');
    expect(recordTimeLabel({ start: { precision: 'date', date: '2032-06-02' } })).toBe('');
  });
});

describe('하루 지역 줄', () => {
  it('숙박 지역이 하루 지역과 같으면 한 번만, 다르면 둘 다 쓴다', () => {
    expect(dayRegionText(['파리'], '파리')).toBe('파리');
    expect(dayRegionText(['파리'], '리옹')).toBe('파리 · 숙박 지역 리옹');
    expect(dayRegionText(['파리', '리옹'], '리옹')).toBe('파리, 리옹 · 숙박 지역 리옹');
  });

  it('없는 값을 같은 값처럼 보이지 않고, 둘 다 없으면 줄이 없다', () => {
    expect(dayRegionText(['파리'])).toBe('파리 · 숙박 지역 없음');
    expect(dayRegionText([], '리옹')).toBe('숙박 지역 리옹');
    expect(dayRegionText([])).toBe('');
  });
});

describe('이동 줄', () => {
  it.each([
    ['walk', '도보'],
    ['Train', '기차'],
    ['subway', '지하철'],
    ['METRO', '지하철'],
    ['bus', '버스'],
    ['tram', '노면전차'],
    ['taxi', '택시'],
    ['car', '자동차'],
    ['drive', '자동차'],
    ['flight', '항공'],
    ['plane', '항공'],
    ['ferry', '배'],
    ['boat', '배'],
    [' bike ', '자전거'],
    ['bicycle', '자전거'],
  ])('%s → %s', (mode, label) => {
    expect(legModeLabel(mode)).toBe(label);
  });

  it('모르는 글은 그대로 둔다', () => {
    expect(legModeLabel('JR 쾌속 에어포트')).toBe('JR 쾌속 에어포트');
    expect(legModeLabel('walk + bus')).toBe('walk + bus');
  });

  it('있는 값만 한 줄로 잇는다', () => {
    expect(legSummary({ mode: 'walk', durationText: '10분', distanceText: '800m', lineText: '강변길' })).toBe(
      '도보 · 10분 · 800m · 강변길',
    );
    expect(legSummary({ mode: 'bus' })).toBe('버스');
  });

  it('화면에서 바로 다음 활동으로 갈 때만 이어지는 이동이다', () => {
    const items = [{ activityId: 'a' }, { activityId: 'b' }, { activityId: 'c' }];
    expect(isAdjacentLeg({ fromActivityId: 'a', toActivityId: 'b' }, items)).toBe(true);
    expect(isAdjacentLeg({ fromActivityId: 'a', toActivityId: 'c' }, items)).toBe(false);
    expect(isAdjacentLeg({ fromActivityId: 'b', toActivityId: 'a' }, items)).toBe(false);
    expect(isAdjacentLeg({ fromActivityId: 'c', toActivityId: '다른 날' }, items)).toBe(false);
    expect(isAdjacentLeg({ fromActivityId: '없음', toActivityId: 'a' }, items)).toBe(false);
  });
});

describe('지금·다음 카드의 머리말', () => {
  const at = (localTime: string): TimeSpec => ({
    precision: 'local',
    date: '2032-06-01',
    localTime,
    timeZoneStatus: 'unknown',
  });
  const time = { start: at('10:45'), end: at('11:45') };
  const local = (clock: string) => Temporal.PlainDateTime.from(`2032-06-01T${clock}`);

  it('시작했으면 끝 시각까지, 시작 전이면 남은 시간을 적는다', () => {
    expect(nowStatus(time, local('11:10'))).toEqual({ started: true, label: '지금 · 11:45까지' });
    expect(nowStatus(time, local('10:10'))).toEqual({ started: false, label: '다음 · 35분 뒤' });
    expect(nowStatus(time, local('08:45'))).toEqual({ started: false, label: '다음 · 2시간 뒤' });
    expect(nowStatus(time, local('09:40:30'))).toEqual({ started: false, label: '다음 · 1시간 5분 뒤' });
  });

  it('끝 시각이 없으면 지금만 적는다', () => {
    expect(nowStatus({ start: at('10:45') }, local('10:45'))).toEqual({ started: true, label: '지금' });
  });
});
