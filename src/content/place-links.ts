/**
 * 장소의 자세한 정보 검색: 구글 AI 모드(`udm=50`) 검색 결과 페이지 주소를 만든다.
 * 앱은 검색 페이지를 새 탭으로 열 뿐이며 검색어(장소 이름·지역) 외에는 보내지 않는다.
 */
export function googleAiSearchUrl(term: string) {
  const search = new URLSearchParams({ q: term.trim(), udm: '50' });
  return `https://www.google.com/search?${search.toString()}`;
}

type NamedPlace = { entityId: string; payload: { name: string; aliases: string[] } };

/**
 * 연결이 없는 활동의 제목에 장소 이름(또는 별칭)이 들어 있으면 그 장소를 후보로 돌려준다.
 * 여럿이면 가장 긴 이름이 이긴다. 저장은 사용자가 확인한 뒤에만 한다.
 */
export function suggestPlace<T extends NamedPlace>(title: string, places: readonly T[]): T | undefined {
  let best: { place: T; length: number } | undefined;
  for (const place of places) {
    for (const raw of [place.payload.name, ...place.payload.aliases]) {
      const name = raw.trim();
      if (name.length >= 2 && title.includes(name) && name.length > (best?.length ?? 0)) {
        best = { place, length: name.length };
      }
    }
  }
  return best?.place;
}
