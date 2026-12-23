import { describe, expect, it } from 'vitest';
import type { PlanVersion } from '../src/contracts/v2';
import {
  followingEndClock,
  overlapWarnings,
  retimeForEdit,
  retimeForOrder,
  type Retiming,
} from '../src/content/retime';

type PlanItem = PlanVersion['items'][number];
const DAY = '2027-03-01';
const NONE = new Set<string>();

function spec(clock: string, date = DAY) {
  return { precision: 'local' as const, date, localTime: clock, timeZoneStatus: 'unknown' as const };
}

function item(title: string, start?: string, end?: string, extra: Partial<PlanItem> = {}): PlanItem {
  return {
    activityId: title,
    title,
    bookingIds: [],
    time: start
      ? { start: spec(start), ...(end ? { end: spec(end) } : {}) }
      : { start: { precision: 'date', date: DAY } },
    ...extra,
  } as PlanItem;
}

function clocks(result: Retiming) {
  return Object.fromEntries(
    result.changes.map(({ title, after }) => [
      title,
      [after.start, after.end].map((value) => (value && 'localTime' in value ? value.localTime : '')).join('-'),
    ]),
  );
}

describe('순서를 바꾼 뒤의 시각', () => {
  const a = item('A', '10:00', '10:30');
  const b = item('B', '10:30', '10:45');
  const c = item('C', '11:00', '12:00');

  it('길이는 일정을 따라가고 구간 밖은 그대로다', () => {
    expect(clocks(retimeForOrder([a, b, c], [b, a, c], DAY, NONE))).toEqual({
      B: '10:00-10:15',
      A: '10:15-10:45',
    });
  });

  it('빈 시간은 자리에 남는다', () => {
    expect(clocks(retimeForOrder([a, b, c], [a, c, b], DAY, NONE))).toEqual({
      C: '10:30-11:30',
      B: '11:45-12:00',
    });
  });

  it('끝이 없는 일정이 있으면 시작 시각만 맞바꾼다', () => {
    const d = item('D', '13:00');
    expect(clocks(retimeForOrder([c, d], [d, c], DAY, NONE))).toEqual({ D: '11:00-', C: '13:00-14:00' });
  });

  it('시각 없는 일정만 옮기면 아무것도 바꾸지 않는다', () => {
    const memo = item('메모');
    expect(retimeForOrder([a, b, memo], [memo, a, b], DAY, NONE).changes).toEqual([]);
  });

  it('예약 안내가 있는 일정은 옮기지 않는다', () => {
    const booked = item('저녁', '18:00', '19:00', { reservationText: '예약 18:00' });
    const result = retimeForOrder([c, booked], [booked, c], DAY, NONE);
    expect(result.kept).toEqual(['저녁']);
    expect(result.changes.map((change) => change.title)).not.toContain('저녁');
  });
});

describe('길이를 바꾼 뒤의 시각', () => {
  const day = [item('A', '10:00', '10:30'), item('B', '10:30', '10:45'), item('C', '11:00', '12:00')];
  const dinner = item('저녁', '18:00', undefined, { bookingIds: ['booking'] });

  it('뒤 일정만 밀고 고정 일정에서 멈춘다', () => {
    const result = retimeForEdit([...day, dinner], item('A', '10:00', '10:45'), DAY, NONE);
    expect(clocks(result)).toEqual({ B: '10:45-11:00', C: '11:15-12:15' });
    expect(result.kept).toEqual(['저녁']);
  });

  it('줄이면 당기고 앞 일정은 건드리지 않는다', () => {
    const result = retimeForEdit(day, item('B', '10:30', '10:35'), DAY, NONE);
    expect(clocks(result)).toEqual({ C: '10:50-11:50' });
  });

  it('방문 기록이 있는 일정은 고정이다', () => {
    const result = retimeForEdit(day, item('A', '10:00', '10:45'), DAY, new Set(['B']));
    expect(result.changes).toEqual([]);
    expect(result.kept).toEqual(['B']);
  });

  it('시작만 있던 일정에 끝을 더하면 밀지 않는다', () => {
    const items = [item('A', '10:00'), day[1]];
    expect(retimeForEdit(items, item('A', '10:00', '11:00'), DAY, NONE).changes).toEqual([]);
  });

  it('앞 일정보다 이르게 옮기는 수정은 뒤 일정을 끌고 가지 않는다', () => {
    expect(retimeForEdit(day, item('B', '09:00', '09:15'), DAY, NONE).changes).toEqual([]);
  });

  it('시작을 옮기면 종료는 길이를 지킨다', () => {
    expect(followingEndClock('10:00', '10:30', '10:15')).toBe('10:45');
    expect(followingEndClock('23:00', '23:30', '23:45')).toBe('00:15');
  });

  it('자정을 넘기게 되면 옮기지 않고 알린다', () => {
    const items = [item('A', '21:00', '22:00'), item('B', '22:00', '23:30')];
    const result = retimeForEdit(items, item('A', '21:00', '23:00'), DAY, NONE);
    expect(result.changes).toEqual([]);
    expect(result.pastMidnight).toEqual(['B']);
  });
});

describe('겹침 알림', () => {
  it('겹치는 시간과 거꾸로 된 순서를 알린다', () => {
    const items = [item('A', '10:00', '11:00'), item('B', '10:45', '11:30'), item('C', '09:00')];
    expect(overlapWarnings(items, DAY)).toEqual([
      '‘A’와(과) ‘B’이(가) 15분 겹칩니다.',
      '‘C’ 시각이 앞의 ‘B’보다 이릅니다.',
    ]);
  });
});
