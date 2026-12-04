# T-E3-2c 결과 — 활동 칸의 카드 표시 마무리

- 브랜치 `codex/e03-2c-activity-display`(origin/main `abf7f3d` 기준). 지시서: [claude-task-e03-2c-activity-display.md](claude-task-e03-2c-activity-display.md). **main 미병합.**
- 상태: 구현 / 자동 검사 통과(아래) / Codex 검토 전 / 사용자 확인 **확인 대기**(캡처·화면).
- 데이터 경계(`src/contracts`·`src/storage`·`src/transfer`·`src/repository.ts`)·`worker/`·`.github` 변경 **0건**. DB·백업 판 그대로.
- 0절 확인: 카드에 설명·`식사·메뉴`·`예약 안내`·`선택 활동`이 이미 보였다(지시서와 같음). 멈춤 조건 없음.

## 바꾼 파일

| 파일 | 내용 |
|---|---|
| `src/content/activity-details.ts` | `visibleActivityCategory(category)` — `ACTIVITY_CATEGORIES` 안의 값만 돌려주고 `기타`·목록 밖 값(`activity`·`hotel`·`legacy`·`숙박` 등)·없는 값은 `undefined` |
| `src/content/ContentApp.tsx` | 활동 카드의 시각 줄 아래·제목 위에 `<p className="muted activity-category">종류</p>` 한 줄. 조건은 위 함수만 부름 |
| `tests/direct-entry.test.ts` | 단위 1건: 목록 안 값 표시, `기타`·목록 밖 5종·`undefined` 숨김 |
| `tests/e2e/direct-entry.spec.ts` | 활동 칸 시험에 단언 추가: 저장 뒤 카드의 설명·식사·예약 안내·선택 활동·종류 / 비워 저장하면 두 줄과 선택 활동이 사라지고 종류는 남음 / 기본값 `기타`로 만든 두 번째 활동 카드에 종류 글 없음 |
| `docs/design/e03-2c/` | 캡처 4장(아래) |

## 시험

- `pnpm run check`: 포맷·ESLint·단위 805 통과(1 skip)·빌드 통과.
- `direct-entry.spec.ts` desktop·mobile 8건 통과.
- `pnpm run test:e2e:all`: 로컬 실행이 **시스템 메모리 부족으로 중단**됐다(시험 실패 아님). 중단 전 4묶음 중 1·2묶음 103·97건 통과, 3묶음 62건 통과·실패 0, 4묶음 미실행. 지시서의 대체 규칙에 따라 CI로 대신 확인한다
- CI `travel-app checks` run 47076607476 (`aa4a797`): **통과** — static, e2e chromium 1/3·2/3·3/3, webkit 모두 success.

## 캡처 `docs/design/e03-2c/`

- `card-category-pc.png`·`card-category-m.png`: 종류 `식사`가 시각 줄 아래 한 줄로 보이는 카드(390px에서도 줄바꿈 없음).
- `card-default-pc.png`·`card-default-m.png`: 종류 `기타` 카드 — 종류 글 없음.

## 1-3 다른 화면 조사 (고치지 않음)

| 화면 | 설명 `summary` | 식사·메뉴 | 예약 안내 | 종류 |
|---|---|---|---|---|
| 요약·오늘 — 다음 일정 (`Journey.tsx` 118·160줄) | 안 보임(제목만) | 안 보임 | 안 보임 | 안 보임. `hotel`이면 다음 일정 후보에서 뺌(판단에만 씀) |
| 요약·오늘 — 오늘 예약 (`Journey.tsx` `DayBookings`) | 안 보임 | 안 보임 | **보임**(없고 예약 연결만 있으면 대체 문구) | 안 보임 |
| 회고 (`Retrospective.tsx` 156~175줄) | 안 보임(제목·시각·당시 장소 본문) | 안 보임 | 안 보임(353줄은 변경안의 `예약 영향`이지 활동 칸이 아님) | 안 보임 |
| 방문 기록(카드 안 `RecordBadge`·`TimelineRecords.tsx`) | 안 보임 | 안 보임 | 안 보임 | 안 보임 |

## 지시서 밖에서 판단한 것 (Codex 확인 필요)

1. 종류 줄에 `activity-category` 클래스를 붙였다(시험의 위치 지정용). 별도 CSS는 없고 `muted` 그대로다.
2. 발견만 함: 설명의 줄바꿈이 카드에서 공백으로 합쳐져 한 줄로 보인다(`아침 시장을 둘러본다. 두 번째 줄`). 설명이 빈 글이면 빈 `<p>`가 남는다. 둘 다 이전부터의 동작이라 고치지 않았다.

## 하지 않은 것

- 활동 상세 화면, 카드 배치 변경, 기존 종류 값 변경, `category`에 기대는 코드(`Journey.tsx`의 `hotel`) 변경, AI 내보내기·가져오기 양식 변경.
- 1-3 표의 화면 수정.
