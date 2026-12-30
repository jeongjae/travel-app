import { describe, expect, it } from 'vitest';
import { closedWarning, closedWeekdays } from '../src/content/closed-days';
import { suggestSlot } from '../src/content/schedule-place';

describe('휴무 요일 읽기', () => {
  it('요일·묶음·범위를 읽고, 매주가 아닌 휴무는 단정하지 않는다', () => {
    expect(closedWeekdays('월요일')).toEqual([1]);
    expect(closedWeekdays('매주 월·화요일').toSorted()).toEqual([1, 2]);
    expect(closedWeekdays('월~수요일').toSorted()).toEqual([1, 2, 3]);
    expect(closedWeekdays('연중무휴')).toEqual([]);
    expect(closedWeekdays('매월 둘째 화요일')).toEqual([]);
    expect(closedWarning('월요일', '2027-01-04')).toContain('월요일');
    expect(closedWarning('월요일', '2027-01-05')).toBeUndefined();
  });
});

describe('일정에 넣을 시간 권하기', () => {
  const item = (start: string, end: string) =>
    ({ time: { start: { localTime: start }, end: { localTime: end } } }) as never;

  it('분류의 기본 시각이 차 있으면 다음 빈 시간을 권한다', () => {
    expect(suggestSlot('food', [])).toEqual({ start: '12:00', end: '13:00', free: true });
    expect(suggestSlot('food', [item('11:30', '13:00')]).start).toBe('18:30');
    expect(suggestSlot('gallery', [item('09:00', '23:59')]).free).toBe(false);
  });
});
