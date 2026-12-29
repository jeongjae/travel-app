/** 개발용 항목을 보일지 정한다. 공개 배포(GitHub Pages)에서는 숨기고 로컬·시험 실행에서는 보인다. */
export function showDevTools(hostname: string = globalThis.location?.hostname ?? '') {
  return !hostname.endsWith('.github.io');
}
