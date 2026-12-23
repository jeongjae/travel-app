import { describe, expect, it } from 'vitest';
import type { PlanVersion } from '../src/contracts/v2';
import { autoLinkOperations, matchPlace, type NamedPlace } from '../src/content/place-match';

const place = (entityId: string, name: string, aliases: string[] = []): NamedPlace => ({
  entityId,
  payload: { name, aliases },
});
const theatre = place('theatre', '산성곡예장');
const city = place('city', '청두');
const base = place('base', '청두 판다기지');
const street = place('street', '진리 (锦里)');
const places = [theatre, city, base, street];

const item = (title: string, summary = '', extra: Partial<PlanVersion['items'][number]> = {}) =>
  ({
    activityId: title,
    title,
    summary,
    category: '관광',
    placeLinks: [],
    ...extra,
  }) as unknown as PlanVersion['items'][number];

const sure = (value: PlanVersion['items'][number]) => {
  const match = matchPlace(value, places);
  return match && 'sure' in match ? match.sure.entityId : undefined;
};
const asked = (value: PlanVersion['items'][number]) => {
  const match = matchPlace(value, places);
  return match && 'candidates' in match ? match.candidates.map((found) => found.entityId) : undefined;
};

describe('일정 글과 장소 맞추기', () => {
  it('설명에만 적힌 장소가 하나면 바로 잇는다', () => {
    expect(sure(item('천극 변검 공연', '산성곡예장에서 진행한다. 저녁 8시 시작'))).toBe('theatre');
    expect(sure(item('천극 변검 공연', '산성 곡예장에서 진행'))).toBe('theatre');
  });

  it('겹치는 이름은 긴 것을 고르고 괄호 이름도 찾는다', () => {
    expect(sure(item('청두 판다기지 관람'))).toBe('base');
    expect(sure(item('锦里 산책'))).toBe('street');
    expect(sure(item('진리 야경'))).toBe('street');
  });

  it('제목의 장소가 설명의 장소보다 앞선다', () => {
    expect(sure(item('산성곡예장 공연', '청두 판다기지 다음 일정'))).toBe('theatre');
  });

  it('여럿이거나 그곳이 아닐 수 있으면 묻는다', () => {
    expect(asked(item('저녁 산책', '산성곡예장과 진리를 둘러본다'))).toEqual(['theatre', 'street']);
    expect(asked(item('저녁 식사', '산성곡예장 근처 식당'))).toEqual(['theatre']);
    expect(asked(item('저녁 식사', '산성곡예장 공연 전에 먹는다'))).toEqual(['theatre']);
    expect(asked(item('산성곡예장으로 이동'))).toEqual(['theatre']);
    expect(asked(item('택시', '산성곡예장에서 내림', { category: '이동' }))).toEqual(['theatre']);
    expect(matchPlace(item('호텔 조식'), places)).toBeUndefined();
  });

  it('확실한 것만 잇고, 연결이 있거나 건너뛸 활동은 그대로 둔다. 장소 칸 표시는 뺀다', () => {
    const plan = {
      items: [
        item('공연', '[장소: 산성곡예장] 변검'),
        item('산성곡예장 재방문'),
        item('산성곡예장 기념품', '', { placeLinks: [{ placeId: 'city', relation: 'visit' }] }),
        item('저녁 식사', '산성곡예장 근처'),
      ],
    } as unknown as PlanVersion;
    const operations = autoLinkOperations(plan, places, new Set(['산성곡예장 재방문']));
    expect(operations.map((operation) => [operation.item.title, operation.item.summary])).toEqual([['공연', '변검']]);
    expect(operations[0].item.placeLinks).toEqual([{ placeId: 'theatre', relation: 'visit' }]);
  });
});
