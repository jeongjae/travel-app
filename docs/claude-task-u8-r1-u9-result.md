# iPhone 수정과 U9 가이드 검증 · 2026-12-15

[지시서](claude-task-u8-r1-u9.md) · 기준 main 95a51f9 · 브랜치 codex/u8-r1-u9. 사용자 iPhone 피드백은 수정 요청으로 기록했다. 수정본은 실기기 재확인 대기다.

## 140af2e · U8 R1과 오늘

- [이 날](design/u8-r1/after-day-menu-mobile.png), [AI로 수정하기](design/u8-r1/after-update-mobile.png), [더보기 → 변경안](design/u8-r1/after-proposals-mobile.png)에서 기존 AI 결과 붙여넣기로 연결했다. 수정 창은 닫고 전환한다. 복사 전에도 가능하다. 과거 버전에서는 새 진입점을 비활성화한다.
- [오늘](design/u8-r1/after-today-mobile.png) 활동 ⋯를 오른쪽에 두고 [열린 메뉴](design/u8-r1/after-activity-menu-mobile.png)가 화면 폭 안에 표시되게 했다.
- Claude 표적 검사 119 통과·4 건너뜀. PC·모바일에서 진입, 미리보기 취소 후 원래 일정, 과거 버전 제한, 긴 제목과 44px 이상 터치 영역을 검사했다. [전후 20장](design/u8-r1/). 변경안 캡처에는 AI 도구 로딩 문구가 남았다.

## 84c9376 · U9

- 장소 대표 사진을 방문 요약·회화·목차 다음으로 옮겼다. [이전](design/u9/before-place-photo-mobile.png)과 [이후](design/u9/after-place-photo-mobile.png). 기존 편집 메뉴, 사진 없는 장소와 지역 화면의 순서는 유지한다. 저장된 dontMiss 필드는 새로 노출하지 않는다.
- 긴 일정의 8번째 활동에서 장소를 열고 돌아온 모습은 [이전](design/u9/before-return-mobile.png)과 [이후](design/u9/after-return-mobile.png)에서 비교한다. 누른 버튼의 위치와 포커스를 복원한다. 사진 지연에 따른 보정은 최대 1.5초이고 사용자가 조작하면 멈춘다.
- Claude 관련 시험 62 통과·6 건너뜀. [전후 16장](design/u9/). 사진 비교용 이전 화면은 기존 배치를 일시 복원해 촬영했다.

## 독립 검토

- Claude의 합본 pnpm run check 보고는 단위 873 통과·1 건너뜀, 빌드 포함 통과다. 표적 검사 건수는 전체에 더하지 않는다.
- Codex는 변경 파일, 메뉴 조건과 모달 전환, 복귀 코드, 신규 단언, 대표 캡처를 검토했다. 저장·전송·데이터 경계, Worker, CI, 기존 시험 변경 없음.
- Codex가 pnpm run test:e2e:all로 재빌드 후 4묶음을 순차 실행했다. Chromium 121·114·114, WebKit 4, 총 353 통과·0 실패·0 불안정·13 건너뜀(캡처 전용 4 포함).
- 신규 경로 자동 시험은 Chromium에서 실행했다. WebKit 기존 4개는 해당 경로를 다루지 않는다. 그날 가이드 복귀와 붙여넣기 닫은 뒤 포커스는 별도 미검증이다.
- iPhone에서 가상 여행으로 세 경로의 붙여넣기와 취소, 키보드가 뜬 상태의 하단 버튼, 활동 ⋯ 여백, 장소에서 원래 활동으로 복귀를 확인한다. 실기기·유료 API·운영 배포는 수행하지 않았다.
