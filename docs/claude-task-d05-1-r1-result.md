# T-D5-1 R1 결과 — 앞에 더하기 조건, 활동 날짜 기본값

- 브랜치 `codex/d05-1-r1`(main `8ecded5` 기준). R1 `4a10944`, R2 `b66b028`.
- 상태: 구현 · 자체 검사 통과 / Codex 검토 전 / 사용자 미확인.

## 바꾼 파일

- R1: `src/plan-day.ts`(`blocksPrependDay`, 문구 상수), `src/storage/content-repository.ts`(`addDay` 조건 한 곳), `src/content/AddDay.tsx`(`hasRecords` → `startBlocked`), `src/content/ContentApp.tsx`.
- R2: `src/content/ContentApp.tsx`(`활동 추가`가 지금 보는 `dayId`를 넘김).
- 시험: `tests/add-day.test.ts`, `tests/e2e/add-day.spec.ts`, `tests/e2e/helpers/trip.ts`(`importTrip` 인자 타입만 넓힘).
- 계약·`validate.ts`·`src/transfer`·`worker/`·`.github`·DB·백업 판 변경 0건.

## 검사

- `pnpm run check`: 시험 파일 70 통과·1 건너뜀, 818 통과·1 건너뜀.
- `pnpm run test:e2e:all`(PC, 한 번에 끝까지): chromium 105·107·99 통과(건너뜀 2·4·3), webkit 4 통과. 실패·불안정 0.
- 단위 +4: `task-state`만·`legacy-state`만 → 앞 허용, `actual`·`note` → 거부, 끝은 모두 허용.
- E2E +2(desktop·mobile): 준비물만 체크한 여행의 앞 더하기, 둘째 날 활동 추가 기본값·기존 활동 수정 날짜.
- 기존 기대값 변경은 지시된 것만: 차단 문구, "새 날짜에 활동 추가"의 날짜 선택 제거.
- CI 통과: 실행 48001037694(`0bfa955`) — static, e2e chromium 1~3, webkit.

## 캡처 (`docs/design/d05-1-r1/`)

- 준비물만 체크한 더하기 창: `task-only-pc.png`, `task-only-m.png`
- 둘째 날에서 연 활동 추가: `activity-default-day-pc.png`, `activity-default-day-m.png`
- 방문 기록 뒤 차단 문구: `start-disabled-pc.png`, `start-disabled-m.png`

## 지시서 밖 판단·확인 필요

- **`legacy-state` 기록은 앞 더하기를 막지 않는다**(지시서의 "`actual`·`note`일 때만"을 그대로 따름). 이 종류에는 옛 자료의 방문(`visited`) 표시도 있으므로, 막아야 하는지는 Codex·사용자 판단이 필요하다.
- 활동 추가 진입 경로는 일정 화면의 날짜 보기 한 곳뿐이다. 날짜를 알 수 없는 경로는 없다.

## 시각 순서에 기대는 다른 단언 (목록만)

- `tests/`에서 더 찾지 못했다(`createdAt`·`updatedAt`·`recordedAt`·가짜 시계 검색 기준, 전수 정독은 아님).
- 참고(시험 아님): `src/storage/prep-library.ts`의 `tripPrepRecords`는 `recordedAt`만으로 정렬한다. 두 건의 순서를 단언하는 시험은 찾지 못했다.
