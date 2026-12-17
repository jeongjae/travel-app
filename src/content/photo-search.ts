/**
 * 장소 사진 검색: 구글 이미지 검색 결과 페이지 주소를 만든다.
 * 구글 공식 검색 API(Custom Search JSON API)는 신규 가입이 막혀 2027-01-01에 끝나므로,
 * 앱은 검색 페이지를 새 탭으로 열고 사용자가 고른 사진을 복사해 붙여 넣게 한다. 검색어 외에는 보내지 않는다.
 */
export function googleImagesUrl(term: string) {
  const search = new URLSearchParams({ q: term.trim(), udm: '2' });
  return `https://www.google.com/search?${search.toString()}`;
}
