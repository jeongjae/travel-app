import { describe, expect, it } from 'vitest';
import { defaultRegionName } from '../src/content/regions';
import { buildPlaceContent, matchRegion, missingRegionNames, type PlaceCandidate } from '../src/plan-update';
import { PLAN_FORMAT_PROMPT } from '../src/plan-import/format-prompt';
import { buildTravelBrief } from '../src/plan-import/travel-brief';

/** Q3: 지역 없는 장소 줄이기. 가상 이름만 쓴다. */
const candidate = (name: string, region: string): PlaceCandidate => ({
  name,
  kind: 'sight',
  mapName: '',
  region,
  description: '',
  hours: '',
  link: '',
  usedBy: 1,
  fromTable: true,
  warnings: [],
});

describe('기본 지역 이름', () => {
  it('여행 이름에서 날짜·숫자·여행 같은 말을 뺀 첫 단어를 쓴다', () => {
    expect(defaultRegionName('하코다테 2026 겨울 여행')).toBe('하코다테');
    expect(defaultRegionName('2027 삿포로여행')).toBe('삿포로');
    expect(defaultRegionName('12/24~27 여행')).toBe('기본 지역');
  });
});

describe('지역 이름 맞추기', () => {
  const regions = [
    { entityId: 'r-1', name: 'Otaru' },
    { entityId: 'r-2', name: '하코다테 시내' },
  ];
  it('앞뒤·연속 공백과 대소문자를 무시한다', () => {
    expect(matchRegion(' otaru ', regions)?.entityId).toBe('r-1');
    expect(matchRegion('하코다테  시내', regions)?.entityId).toBe('r-2');
    expect(matchRegion('', regions)).toBeUndefined();
  });
  it('없는 지역 이름만 처음 표기로 한 번씩 모은다', () => {
    const names = missingRegionNames(
      [candidate('a', '노보리베쓰'), candidate('b', ' 노보리베쓰 '), candidate('c', 'OTARU'), candidate('d', '')],
      regions,
    );
    expect(names).toEqual(['노보리베쓰']);
  });
});

describe('단일 지역 자동 배정', () => {
  it('지역 칸이 비었고 여행 지역이 하나뿐이면 그 지역에 넣는다', () => {
    const one = [{ entityId: 'r-1', name: '하코다테' }];
    expect(buildPlaceContent('trip-1', candidate('가상 전망대', ''), one).payload.regionIds).toEqual(['r-1']);
  });
  it('지역이 둘 이상이거나 다른 이름이 적혀 있으면 넣지 않는다', () => {
    const two = [
      { entityId: 'r-1', name: '하코다테' },
      { entityId: 'r-2', name: '오타루' },
    ];
    expect(buildPlaceContent('trip-1', candidate('가상 전망대', ''), two).payload.regionIds).toEqual([]);
    const one = [{ entityId: 'r-1', name: '하코다테' }];
    expect(buildPlaceContent('trip-1', candidate('가상 운하', '삿포로'), one).payload.regionIds).toEqual([]);
  });
});

describe('AI 요청서의 지역·장소 규칙', () => {
  it('양식 안내문과 요청서가 장소 표·지역 칸을 채우라고 한다', () => {
    expect(PLAN_FORMAT_PROMPT).toContain('**모두 `## 장소` 표에도 한 줄씩**');
    expect(PLAN_FORMAT_PROMPT).toContain('**지역 칸**(`## 장소`, `## 숙소`)은 비우지 않는다.');
    expect(buildTravelBrief({})).toContain('장소·숙소의 지역 칸은 꼭 채워 줘.');
  });
});
