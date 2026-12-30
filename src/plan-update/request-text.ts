/** 40,000자를 넘으면 챗봇이 다루기 어려우므로 날짜 범위를 권한다. */
export const LARGE_EXPORT_LIMIT = 40000;

export const REQUEST_PLACEHOLDER = '[요청] (여기에 고칠 내용을 적으세요)';

export type RequestKind = 'free' | 'fill-blanks' | 'places';

export const REQUEST_KIND_LABEL: Record<RequestKind, string> = {
  free: '자유 요청',
  'fill-blanks': '빈 칸 채우기',
  places: '장소 만들기',
};

/** "빈 칸 채우기"를 고르면 `[요청]` 줄에 들어가는 글. 가져오기 양식·검사는 바꾸지 않는다. */
export const FILL_BLANKS_REQUEST =
  '일정의 시간·제목·순서는 바꾸지 말고, 비어 있는 메모·링크 칸만 채워 줘. ' +
  '장소 칸이 비어 있는 활동에 맞는 장소가 있으면 장소 칸에 이름을 적고, ## 장소 표에 ID 없는 새 줄로 ' +
  '지도 검색어·설명·영업시간·링크를 적어 줘. ID가 있는 장소 줄은 비어 있는 칸만 채우고 이름은 바꾸지 말아 줘. ' +
  '지역 칸이 비어 있는 장소 줄에는 지역을 채워 줘(받은 파일에 있는 지역 이름을 먼저 써 줘). ' +
  '확인되지 않은 것은 채우지 말고, 코드 블록 밖에 따로 적어 줘.';

/** "장소 만들기"의 글. 장소가 없는 일정에 장소를 채워 안내와 사진을 만들 수 있게 한다. */
export const PLACES_REQUEST =
  '일정의 시간·제목·순서·메모는 바꾸지 말고, 장소 칸이 비어 있는 활동 중 실제로 방문하는 곳이 있는 활동의 ' +
  '장소 칸에 정식 장소 이름을 적어 줘(이동만 하는 활동은 비워 둬). 그 장소는 모두 ## 장소 표에 ID 없는 새 줄로 ' +
  '넣고, 지도 검색어(영어 공식 이름(한국은 한글, 중국 본토는 중국어))와 지역 칸은 꼭 채우고 설명은 한 줄로 적어 줘. 이미 있는 장소 줄은 바꾸지 말아 줘. ' +
  '어느 곳인지 알 수 없는 활동은 비워 두고, 코드 블록 밖에서 나에게 물어봐 줘.';

/** 요청 종류에 맞는 `[요청]` 줄의 글. 자유 요청은 비워 둔다(자리 표시가 보인다). */
export function requestTextOf(kind: RequestKind) {
  if (kind === 'fill-blanks') {
    return FILL_BLANKS_REQUEST;
  }
  return kind === 'places' ? PLACES_REQUEST : '';
}

/** "AI로 수정하기"로 복사하는 글: 안내 + 요청 자리 + 내보내기 글. */
export function buildUpdateRequest(exportedText: string, request = '', emptyPlan = false) {
  const requestLine = request.trim() === '' ? REQUEST_PLACEHOLDER : `[요청] ${request.trim()}`;
  return [
    ...(emptyPlan
      ? [
          '아래는 travel-app에 저장된, 아직 활동이 없는 여행 계획이다. 내 요청대로 일정을 처음부터 채워 줘.',
          '모든 날짜를 채운 전체를 같은 형식의 markdown 코드 블록 하나로 돌려줘. 규칙은 아래 글 안에 있다.',
        ]
      : [
          '아래는 travel-app에 저장된 최신 여행 계획이다. 이것을 기준으로 내 요청대로 고쳐 줘.',
          '바뀐 부분만 같은 형식의 markdown 코드 블록 하나로 돌려줘. 규칙은 아래 글 안에 있다.',
        ]),
    '',
    requestLine,
    '',
    exportedText,
  ].join('\n');
}
