/**
 * 장소 분류. 저장 칸(`placeKind`)은 자유 글 그대로이며, 여기서 정한 코드로 읽고 쓴다.
 * 예전 값('명소'·'관광'·'식사' 등)은 저장값을 바꾸지 않고 읽을 때 대응시킨다.
 */
export const PLACE_KINDS = [
  'sight',
  'food',
  'cafe',
  'museum',
  'gallery',
  'performance',
  'shopping',
  'lodging',
  'transport',
  'spot',
] as const;

export type PlaceKindCode = (typeof PLACE_KINDS)[number];

export const PLACE_KIND_LABEL: Record<PlaceKindCode, string> = {
  sight: '관광명소',
  food: '식당',
  cafe: '카페',
  museum: '박물관',
  gallery: '미술관',
  performance: '공연장',
  shopping: '쇼핑',
  lodging: '숙소',
  transport: '교통',
  spot: '기타',
};

const WORDS: Record<PlaceKindCode, readonly string[]> = {
  sight: ['관광', '명소'],
  food: ['식사', '맛집', '음식점', 'restaurant'],
  cafe: ['디저트', '베이커리', 'coffee'],
  museum: ['전시관', '기념관', '과학관'],
  gallery: ['갤러리', '아트센터'],
  performance: ['극장', '콘서트홀', '오페라하우스', 'theater'],
  shopping: ['상점', '시장'],
  lodging: ['숙박', '호텔'],
  transport: ['이동', '역', '공항'],
  spot: [],
};

/** 분류 이름·코드·흔한 낱말 하나를 분류로 읽는다. 모르는 글이면 값이 없다. */
export function parsePlaceKind(value: string | undefined): PlaceKindCode | undefined {
  const text = (value ?? '').trim().toLowerCase();
  if (text === '') {
    return undefined;
  }
  return PLACE_KINDS.find((kind) => kind === text || PLACE_KIND_LABEL[kind] === text || WORDS[kind].includes(text));
}

/** 저장된 `placeKind`의 분류. 모르는 값은 '기타'다. */
export function categoryOf(placeKind: string | undefined): PlaceKindCode {
  return parsePlaceKind(placeKind) ?? 'spot';
}
