# 장소 사진 일괄 넣기

2026-12-23 · 사용자 요청: AI 계획에서 장소 사진을 함께 찾고, 구글 이미지 검색의 첫 사진을 기본으로 쓴다. 방식은 사용자 선택(검색 API 연동).

## 동작

- AI 계획의 장소를 저장한 뒤, 사진 없는 장소가 있으면 "장소 사진 일괄 넣기" 창이 열린다(요청서 화면에서 끌 수 있음).
- 같은 창은 가이드 화면의 + 메뉴와 더보기 > 고급에서도 연다.
- 서버(Worker)가 `장소 이름 + 지역`으로 Serper 이미지 검색을 하고 첫 결과를 받는다. 원본이 막히면 같은 결과의 축소판을 쓴다. 다음 순위 사진으로 바꾸지 않는다.
- 미리보기에서 고른 것만 저장한다. 이미 사진이 있는 장소는 덮지 않는다.
- 패스키 로그인이 필요하다. 하루 200회. 검색 키가 없으면 자동 창과 검색 단추가 나오지 않는다.

## 운영 설정(배포 때 한 번)

1. serper.dev에서 API 키를 만든다.
2. Cloudflare 대시보드 > Workers & Pages > `travel-app-ai` > Settings > Variables and Secrets에서 Secret `SERPER_API_KEY`를 추가한다. 키는 저장소·대화에 남기지 않는다.
3. `pnpm exec wrangler deploy --config worker/wrangler.toml --env production`으로 Worker를 올린다.
4. 앱(Pages)은 main 병합으로 배포된다.

## 미확인

- 실제 Serper 호출, 실제 사진 사이트의 차단 비율, iPhone Chrome에서의 동작.
