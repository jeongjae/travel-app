/**
 * 새 여행을 만들 때 활동 메모에 남긴 대괄호 표시(`[숙소 지역: …]` 등)를 읽기 좋은 글로 바꾼다.
 * 저장된 글은 그대로 두고 보이는 글만 바꾼다(계획 고치기 왕복이 저장 원문을 읽는다).
 */
export function displayMemo(memo: string) {
  return memo
    .replace(/\[(?:숙소|숙소 지역): [^\]]*\]/g, ' ')
    .replace(/\[(숙소 예약|장소): ([^\]]*)\]/g, ' $1: $2 · ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/(?: ·)+\s*$/g, '')
    .replace(/^\s+|\s+$/g, '');
}
