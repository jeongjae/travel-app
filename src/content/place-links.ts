/**
 * 장소의 자세한 정보 검색: 구글 AI 모드(`udm=50`) 검색 결과 페이지 주소를 만든다.
 * 앱은 검색 페이지를 새 탭으로 열 뿐이며 검색어(장소 이름·지역) 외에는 보내지 않는다.
 */
export function googleAiSearchUrl(term: string) {
  const search = new URLSearchParams({ q: term.trim(), udm: '50' });
  return `https://www.google.com/search?${search.toString()}`;
}
