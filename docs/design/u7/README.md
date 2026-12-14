# U7 화면 증거 · 2026-12-14

- 대상: `http://127.0.0.1:4173/?workspace=content&review=u7-<project>`의 독립 검토 공간, 가상 여행만 사용.
- 흐름: 가상 여행·활동 3개 → 방문 2건·건너뜀 1건·예정 외 1건·방문 정정 1회 → 여행 종료 뒤 회고 → 날짜·과거 버전 선택.
- 환경: Playwright Chromium desktop 1504×1040, mobile 390×844(CSS 픽셀; 기기 배율 적용 PNG). 실제 iPhone 검증 아님.
- Browser 경로: Browser plugin not available. 저장소 `pnpm run test:e2e` 사용.
- 변경 전: main `3df9651` 소스 빌드에서 `UI_U7_BEFORE=1 UI_U7_SHOTS=1`로 캡처. 변경 후: U7 소스 빌드에서 `UI_U7_SHOTS=1`.

| 화면 | 변경 전 | 변경 후 |
|---|---|---|
| 회고 첫 화면·요약 | `before-first-{desktop,mobile}.png` | `after-first-{desktop,mobile}.png` |
| 활동 목록·계획/실제 | `before-activities-{desktop,mobile}.png` | `after-activities-{desktop,mobile}.png` |
| 방문 활동 | `before-visited-{desktop,mobile}.png` | `after-visited-{desktop,mobile}.png` |
| 기록 없는 활동 | `before-missing-{desktop,mobile}.png` | `after-missing-{desktop,mobile}.png` |
| 한 활동 두 기록 | `before-two-records-{desktop,mobile}.png` | `after-two-records-{desktop,mobile}.png` |
| 예정 외 기록 | `before-outside-{desktop,mobile}.png` | `after-outside-{desktop,mobile}.png` |
| 과거 계획 비교 | `before-past-plan-{desktop,mobile}.png` | `after-past-plan-{desktop,mobile}.png` |
| 기록 탭 행 | `before-records-{desktop,mobile}.png` | `after-records-{desktop,mobile}.png` |

재현: 빌드 후 `UI_U7_SHOTS=1 pnpm run test:e2e tests/e2e/ui-u7.spec.ts --project=desktop --project=mobile`.
전후 앱 동작 단언은 U7 시험 및 기존 회고·삿포로 시험에 있으며, 최종 검사 결과는 [U7 결과](../../claude-task-u7-result.md)에 기록한다.


## 화면 검증 근거

| 항목 | 근거 |
|---|---|
| 페이지 식별·빈 화면 아님 | U7 시험의 문서 제목·여행 제목·회고 영역 단언 |
| 오류 화면 없음 | PC·모바일 전후 캡처 직접 확인; 프레임워크 오류 화면 없음 |
| 브라우저 오류 | U7 시험에서 pageerror·console error 0건 단언(경고는 집계하지 않음) |
| 실제 상호작용 | 날짜·과거 버전 선택, 정정 원문 접기, 대표 기록 4건·정정 1건 단언 |
| 반응형 | mobile 1열·desktop 2열, 가로 넘침 없음, 첫 화면 요약·첫 행 위치 단언 |
| 한계 | 별도 독립 검토·실제 iPhone·운영 API는 미검증, 사용자 확인 대기 |
