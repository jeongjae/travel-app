import { describe, expect, it } from 'vitest';
import { parseBookingTable } from '../src/content/booking-import';
import { routeSegments, weatherHref } from '../src/content/day-outing';
import { needsMapName, placeQuery } from '../src/content/map-links';
import { parseMapNames } from '../src/content/map-names';

/** P1·P2(2026-12-23): 하루 동선, 날씨 링크, 예약 메일 표 읽기. 가상 값만 쓴다. */
const stops = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `곳${i + 1}`, query: `q${i + 1}` }));

describe('routeSegments', () => {
  it('한 곳이면 동선이 없다', () => {
    expect(routeSegments(stops(1))).toEqual([]);
  });

  it('5곳까지는 한 구간이고 경유지는 3곳이다', () => {
    const [only, ...rest] = routeSegments(stops(5));
    expect(rest).toEqual([]);
    expect(new URL(only.href).searchParams.get('waypoints')).toBe('q2|q3|q4');
  });

  it('6곳부터는 앞 구간 도착지에서 이어 간다', () => {
    expect(routeSegments(stops(6)).map(({ from, to }) => [from, to])).toEqual([
      ['곳1', '곳5'],
      ['곳5', '곳6'],
    ]);
  });
});

describe('weatherHref', () => {
  it('오늘부터 14일 안의 날짜에만 만든다', () => {
    expect(weatherHref('가상시', '2027-04-15', '2027-04-01')).toContain(encodeURIComponent('가상시 날씨'));
    expect(weatherHref('가상시', '2027-04-16', '2027-04-01')).toBeUndefined();
    expect(weatherHref('가상시', '2027-03-31', '2027-04-01')).toBeUndefined();
    expect(weatherHref('', '2027-04-01', '2027-04-01')).toBeUndefined();
  });
});

describe('parseBookingTable', () => {
  const table = [
    '| 종류 | 이름 | 날짜 | 시각 | 예약 번호 | 링크 | 메모 |',
    '|---|---|---|---|---|---|---|',
    '| 항공 | 가상 항공편 | 2027-04-08 | 9:30 | TEST1 | https://example.test/a | 2번 터미널 |',
    '| 배 | 가상 유람선 |  |  |  |  |  |',
    '| 식당 |  | 2027-04-08 |  |  |  |  |',
    '| 티켓 | 가상 전시 | 4월 8일 |  |  |  |  |',
  ].join('\n');

  it('표의 행을 읽고 잘못된 값은 이유를 붙인다', () => {
    const rows = parseBookingTable(`답변입니다.\n${table}\n`);
    expect(rows).toHaveLength(4);
    expect(rows[0].fields).toMatchObject({ type: '항공', time: '09:30', confirmationCode: 'TEST1' });
    expect(rows[0].problem).toBeUndefined();
    expect(rows[1].fields.type).toBe('기타');
    expect(rows[2].problem).toBe('이름이 없습니다');
    expect(rows[3].problem).toContain('YYYY-MM-DD');
  });

  it('같은 표 안의 같은 예약은 한 번만 넣는다', () => {
    const rows = parseBookingTable(`${table}\n| 항공 | 가상 항공편 | 2027-04-08 | 09:30 | TEST1 |  |  |`);
    expect(rows.at(-1)!.duplicate).toBe(true);
  });

  it('표가 없으면 빈 목록이다', () => {
    expect(parseBookingTable('예약이 확인되었습니다.')).toEqual([]);
  });
});

describe('지도 검색어', () => {
  it('챗봇 표에서 번호별 검색어를 읽고 빈칸과 없는 번호는 뺀다', () => {
    const answer = [
      '| 번호 | 이름 | 지도 검색어 |',
      '|---|---|---|',
      '| 1 | 가상 신사 (가상시) | 仮想神社 |',
      '| 2 | 가상 식당 |  |',
      '| 9 | 없는 곳 | Nowhere |',
    ].join('\n');
    expect([...parseMapNames(answer, 2)]).toEqual([[0, '仮想神社']]);
  });

  it('첫 별칭이 있으면 그것만, 없으면 이름과 지역으로 연다', () => {
    const region = { entityId: 'r', payload: { name: '가상시' } };
    const place = { payload: { name: '가상 신사', aliases: ['仮想神社'], regionIds: ['r'] } };
    expect(placeQuery(place as never, [region as never])).toBe('仮想神社');
    place.payload.aliases = [];
    expect(placeQuery(place as never, [region as never])).toBe('가상 신사 가상시');
  });
});

it('해외 여행에서 지도 검색어가 없는 한글 이름 장소만 알린다', () => {
  const place = (name: string, aliases: string[]) => ({ payload: { name, aliases } }) as never;
  expect(needsMapName(place('가상 신사', []), 'Asia/Shanghai')).toBe(true);
  expect(needsMapName(place('가상 신사', ['仮想神社']), 'Asia/Shanghai')).toBe(false);
  expect(needsMapName(place('Fictional Museum', []), 'Asia/Shanghai')).toBe(false);
  expect(needsMapName(place('가상 신사', []), 'Asia/Seoul')).toBe(false);
});
