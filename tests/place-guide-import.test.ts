import { describe, expect, it } from 'vitest';
import { buildPlanPreview } from '../src/plan-import/preview';
import {
  buildPlaceContent,
  buildPlaceEdit,
  categoryOf,
  collectPlaceCandidates,
  composePlaceSummary,
  placeCellsOf,
  splitPlaceSummary,
  type CatalogPlace,
} from '../src/plan-update';

const TEXT = `# 여행: 가상
- 양식: travel-app-plan/1
- 기간: 2027-01-01 ~ 2027-01-01
- 시간대: Asia/Tokyo

## 일정
### 2027-01-01 시내
| ID | 시간 | 제목 | 종류 | 장소 | 메모 | 예약 | 링크 |
|---|---|---|---|---|---|---|---|
|  | 10:00-12:00 | 미술 감상 | 관광 | 가상 미술관 |  |  |  |

## 장소
| ID | 이름 | 지도 검색어 | 지역 | 설명 | 영업시간 | 링크 | 종류 | 휴무일 | 예약 |
|---|---|---|---|---|---|---|---|---|---|
|  | 가상 미술관 | 架空美術館 | 가상시 | 작은 미술관 | 10-17 |  | 미술관 | 월요일 | 불필요 |
|  | 가상 카페 |  | 가상시 |  |  |  | 카페 |  |  |

## 장소 안내
### 가상 미술관
- 소개: 창고를 고친 미술관
- 볼거리: 상설 전시
  둘째 줄
- 이용 정보: 확인 필요
- 확인일: 2026-12-30
- 출처: https://example.com/a, 확인 필요
`;

describe('장소 종류·휴무·장소 안내 가져오기', () => {
  const preview = buildPlanPreview(TEXT, []);

  it('새 열과 장소 안내를 읽고, 일정에 없는 장소도 후보가 된다', () => {
    expect(preview.errors).toEqual([]);
    const { candidates } = collectPlaceCandidates(preview.file, { places: [], regions: [] });
    expect(candidates.map((candidate) => [candidate.name, candidate.kind])).toEqual([
      ['가상 미술관', 'gallery'],
      ['가상 카페', 'cafe'],
    ]);
    expect(candidates[0].guide).toMatchObject({
      intro: '창고를 고친 미술관',
      highlights: '상설 전시\n둘째 줄',
      sources: ['https://example.com/a'],
    });
    const content = buildPlaceContent('trip', candidates[0], []);
    expect(splitPlaceSummary(content.payload.summary)).toMatchObject({ closed: '월요일', booking: '불필요' });
  });

  it('안내가 없는 기존 장소에만 안내를 채운다', () => {
    const place: CatalogPlace = { entityId: 'p1', name: '가상 미술관', summary: '', regionIds: [] };
    const fills = (places: CatalogPlace[]) =>
      collectPlaceCandidates(preview.file, { places, regions: [] }).guideFills.map((fill) => fill.entityId);
    expect(fills([place])).toEqual(['p1']);
    expect(fills([{ ...place, guideId: 'g1' }])).toEqual([]);
  });

  it('표시는 내보낸 칸을 그대로 다시 읽으면 바뀌지 않는다', () => {
    const summary = composePlaceSummary({
      description: '설명',
      regionText: '가상시',
      hours: '10-17',
      closed: '월요일',
      booking: '권장',
    });
    const place: CatalogPlace = { entityId: 'p1', name: 'A', summary, regionIds: [], placeKind: '명소' };
    const cells = placeCellsOf(place, []);
    expect(cells.category).toBe('관광명소');
    const row = {
      ...cells,
      id: 'p1',
      name: 'A',
      mapName: '',
      cleared: [],
      line: 1,
      tableLine: 1,
    };
    expect(buildPlaceEdit(row, place, [])).toBeUndefined();
    const changed = buildPlaceEdit({ ...row, category: '카페', closed: '화요일' }, place, []);
    expect(changed?.patch.placeKind).toBe('cafe');
    expect(splitPlaceSummary(changed!.patch.summary).closed).toBe('화요일');
  });

  it('예전 종류 값은 분류로 대응한다', () => {
    expect([categoryOf('명소'), categoryOf('식사'), categoryOf('bakery')]).toEqual(['sight', 'food', 'spot']);
  });
});
