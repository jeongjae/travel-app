import type { ContentRevision } from '../contracts/v2';

type RegionInput = Omit<Extract<ContentRevision, { kind: 'region' }>, 'commitSeq' | 'recordedAt' | 'actor'>;

const NOT_A_PLACE = new Set(['여행', '가족여행', '자유여행', '겨울', '여름', '봄', '가을', '휴가', '출장']);

/**
 * 새 여행의 기본 지역 이름(Q3): 여행 이름에서 날짜·숫자·`여행` 같은 말을 뺀 첫 단어.
 * 예: `하코다테 2026 겨울 여행` → `하코다테`. 고를 말이 없으면 `기본 지역`.
 */
export function defaultRegionName(tripName: string) {
  const words = tripName
    .replace(/[()[\]·,/|~-]/g, ' ')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word !== '' && !/\d/.test(word) && !NOT_A_PLACE.has(word));
  return words[0]?.replace(/여행$/, '') || '기본 지역';
}

/** 지역 콘텐츠 하나(이름만). `CreateContentBatch`의 `create`에 넣는다. */
export function newRegionContent(tripId: string, name: string): RegionInput {
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2,
    sourceRefs: [],
    kind: 'region',
    payload: { name: name.trim(), guideIds: [], assetRefs: [] },
  };
}
