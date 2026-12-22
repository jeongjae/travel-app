# UX 진단 U27 · U20 · U30 · U22 실행 결과 보고서

- **기준 `main` 커밋**: `e783dbb`
- **작업 브랜치**: `antigravity/u27-u20-u22`
- **커밋 구성**:
  1. `0edae32` — `Feat(U27): 시간순 정렬·전체일정/날짜표기·44px 터치·이동 자세히·CONFLICT 복구`
  2. `3be7c03` — `Feat(U20): 방문창 간소화·예정 외 기록 통일·오늘 메뉴·시간대·지금다음 중복 축소`
  3. `ab338b0` — `Feat(U30): 여행 정보 모달 취소 단추 추가 및 더보기 열림 기준 정리`
  4. `055d0a1` — `Feat(U22): 첫 화면 새 여행 바로 열기 및 빈 상태 복원 카드 우선 배치`
  5. `cc39f4c` — `Fix(U22): 빈 상태 복원 카드 초기 렌더 순서(!tripId) 즉시 반영`
  6. `69a873f` — `Test: U20·U27 변경에 맞춰 E2E 단언 보완`
  7. 문서·전후 PNG 커밋 (`docs/antigravity-task-u27-u20-u22-result.md`, `docs/design/u27-u20-u22/*.png`)

---

## 1. 묶음별 수정 내용 및 해 본 결과

모든 전후 비교 화면은 390×844 밝은 테마(`docs/design/u27-u20-u22/`)에서 가상 여행(`가상 도쿄 산책`, `Asia/Tokyo`, 2032-06-01~06-02) 기준으로 촬영·계측했다.

### U27 · 일정 수정 완성 (`0edae32`)

| 번호  | 고친 내용 (한 줄)                                                                                                                                                                               | 바뀐 파일                                                                                                                                       | 해 본 결과 (근거)                                                                                                                                                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G4-02 | 같은 날 활동을 직접 수정할 때 `placeInOrder`를 감싼 `reorderEditedActivity`로 시간순 배치(시각 없는 항목 위치 유지)                                                                             | `src/content/plan-save.ts`, `src/content/ContentApp.tsx`                                                                                        | E2E `u27-plan-edit.spec.ts`에서 `아침 산책(09:00)`·`점심 식당(12:00)`·`자유 시간(미정)`·`오후 미술관(15:00)` 중 `오후 미술관`을 `11:00`으로 고치자 목록 순서가 `['아침 산책', '오후 미술관', '점심 식당', '자유 시간']`으로 재정렬됨(단위 시험 `tests/plan-save.test.ts` 동시 검증) |
| G4-05 | 전체 일정 카드에서 `cityText`가 비거나 `title === cityText`이면 중복 `title` 숨김, `AddDay` 새 시작·종료일을 `formatLongDate`로 통일                                                            | `src/content/Journey.tsx`, `src/content/AddDay.tsx`                                                                                             | `u27-overview-before.png`(`"6월 1일 (화)\n›\n2032-06-01\n\n2032-06-01"`) → `u27-overview-after.png`(`"6월 1일 (화)\n›\n2032-06-01"`). `u27-add-day-before.png`(`새 종료일 2032-06-03`) → `u27-add-day-after.png`(`새 종료일 6월 3일 (목)`, `새 시작일 5월 31일 (월)`)               |
| G4-07 | 숙박 `수정` 단추(`.day-stay .text-button`), `공식 안내` 링크(`.official-link`), 순서 편집 `▲`/`▼`(`.drag-step-buttons button`) 최소 44×44px 확보                                                | `src/content/ContentApp.tsx`, `src/content/journey.css`                                                                                         | `공식 안내` 높이 `20px → 44px`, 편집 위/아래 단추 `40×40px → 44×44px`(`u27-reorder-before/after.png`), E2E에서 숙박 `수정` 44×44px 이상 확인                                                                                                                                        |
| G4-08 | `+ 이동`(`LegEditor`)의 `변경 이유` 칸을 `<details><summary>자세히</summary>` 안에 접어 폼 높이 축소(`StayEditor`는 유지)                                                                       | `src/content/StayLegEditors.tsx`                                                                                                                | `u27-add-leg-before.png`(`변경 이유` 노출 `true`) → `u27-add-leg-after.png`(숨김 `false`, `자세히` 펼치면 접근 가능)                                                                                                                                                                |
| G1-14 | `runFreshChangePlan`이 저장 직전 최신 revision을 다시 읽고 1회 자동 재시도, 실패 시 `FRIENDLY_CONFLICT_MESSAGE`(`"방금 다른 저장이 있었습니다. 다시 눌러 주세요"`) 안내 + `busy` 중복 제출 방지 | `src/content/plan-save.ts`, `src/content/AddDay.tsx`, `src/content/DayInfo.tsx`, `src/content/StayLegEditors.tsx`, `src/content/ContentApp.tsx` | `u27-plan-edit.spec.ts` 및 `after` 스냅샷 스크립트에서 대기 시간 없이 활동 3~4건을 연속 추가·저장할 때 `CONFLICT` 오류 없이 모두 저장됨(변경 전에는 `700ms` 대기 없이는 `CONFLICT` 재현)                                                                                            |

### U20 · 현장 기록·오늘 다듬기 (`3be7c03`)

| 번호  | 고친 내용 (한 줄)                                                                                                                                                           | 바뀐 파일                                                                                                         | 해 본 결과 (근거)                                                                                                                                                                                                          |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1-05 | `오늘` 탭(`!showBackToSchedule && !historical`)의 `nextDayActivity`와 일치하는 타임라인 행을 `.timeline-current`로 축소하고 `"지금·다음 카드에 표시 중"` 표기               | `src/content/Journey.tsx`, `src/content/ContentApp.tsx`, `src/content/journey.css`                                | 상단 `지금·다음` 카드(`방문 기록`·`장소 안내`·`공식 안내`·설명)가 있는 동안 첫 번째 타임라인 행에서 중복 사진·설명·주 단추를 접어 높이 `134px → 130px`(`u20-today-menu-after.png`), `일정` 탭 하루 화면에서는 전체 행 유지 |
| G1-06 | 계획 연계 기록 창(`!original && linkedToPlan`)에서 `활동 이름`·`실행 결과`·`종료 시각`·`날짜`를 `자세히` 안으로 접고 `시각 (선택)` + `기록 메모`만 먼저 노출                | `src/content/TimeFields.tsx`, `src/content/Field.tsx`                                                             | `u20-visit-modal-before.png`(저장 단추 `top 749, bottom 793 / 844`) → `u20-visit-modal-after.png`(`top 571, bottom 615 / 844`, 여유 `229px`)                                                                               |
| G1-07 | `+ 기록`·`실제 활동 기록`·`<option value="unplanned">` 명칭을 `예정 외 기록`으로 통일하고 새 장소 안내를 한 줄로 축약                                                       | `src/content/ContentApp.tsx`, `src/content/Field.tsx`                                                             | `u20-unplanned-modal-before.png`(`"실제 활동 기록"`) → `u20-unplanned-modal-after.png`(`"예정 외 기록"`). E2E `u20-mobile-field.spec.ts`에서 단추·제목·선택 항목 모두 `예정 외 기록` 확인                                  |
| G1-08 | 장소 사진 넣기·바꾸기 단추와 메뉴 명칭을 `장소 사진 넣기` / `장소 사진 바꾸기`로 구분해 기록 사진과 혼동되지 않게 정리                                                      | `src/content/Guide.tsx`, `src/content/GuideList.tsx`, `src/content/PlacePhoto.tsx`, `src/content/ContentApp.tsx`  | 빈 장소는 `+ 장소 사진 넣기`·`장소 사진 넣기`, 사진이 있으면 `장소 사진 바꾸기`로 표시                                                                                                                                     |
| G1-09 | `오늘` 탭 활동 `⋯` 메뉴에서는 `일정 수정`·`위로`·`아래로`·`일정에서 제거`를 빼고 현장 기록/메모/사진·지도만 남김(`일정` 탭에는 유지)                                        | `src/content/ContentApp.tsx`                                                                                      | `u20-today-menu-before.png`(7개 항목) → `u20-today-menu-after.png`(3개 항목: `건너뜀 기록`, `메모`, `장소 사진 넣기`, 지도 링크 있으면 포함)                                                                               |
| G1-12 | `zoneDisplayLabel`/`resolveTimeZoneInput`으로 입력·라벨·보조 문구의 `Asia/Tokyo` 원문을 `"도쿄 시각"` 등 한국어 표기로 바꾸고, `기록` 탭에서 여행 기본 시간대와 같으면 생략 | `src/content/date-format.ts`, `src/content/TimeFields.tsx`, `src/content/Field.tsx`, `src/content/ContentApp.tsx` | `u20-records-tz-before.png`(`"현지 시각 · Asia/Tokyo"`) → `u20-records-tz-after.png`(`"현지 시각"`). 다른 시간대(`서울`) 입력 시 E2E에서 `"서울 시각"` 확인                                                                |

### U30 · 더보기 열림 방식 통일 (`ab338b0`)

| 번호  | 고친 내용 (한 줄)                                                                                                   | 바뀐 파일                    | 해 본 결과 (근거)                                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G3-03 | `여행 정보`(`TripRename`) 모달은 한 칸 이름 수정 기준에 맞춰 모달로 유지하고 `이름 저장` 옆에 `취소` 보조 단추 추가 | `src/content/TripRename.tsx` | `u30-trip-rename-before.png`(`["닫기", "이름 저장"]`) → `u30-trip-rename-after.png`(`["닫기", "취소", "이름 저장"]`). `direct-entry.spec.ts`에서 `취소` 클릭 시 변경 없이 닫힘 확인 |

### U22 · 시작 화면 정리 (`055d0a1`, `cc39f4c`)

| 번호  | 고친 내용 (한 줄)                                                                                                                        | 바뀐 파일                    | 해 본 결과 (근거)                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G6-02 | 여행이 0개인 시작 화면(`EmptyStart`)의 `새 여행`이 AI 선택 2단계 모달을 거치지 않고 `TripCreator`(`setNewTrip(true)`)를 바로 열도록 변경 | `src/content/ContentApp.tsx` | 가장 작은 변경 선택: 시작 화면에 이미 `AI로 계획 만들기`와 `AI 결과 붙여넣기` 단추가 별도로 노출되어 있어 주 단추 `새 여행`만 2선택 창을 생략함(목록 시트의 `+ 새 여행`은 기존 2선택 유지). `u22-empty-start-after.png` 및 `ui-hig-u15.spec.ts` 검증 |
| G6-03 | 여행이 없는 상태(`loaded ? headers.length === 0 : !tripId`)에서 `백업·복원` 화면의 `복원하기` 카드를 `백업하기`보다 위에 배치            | `src/content/Recovery.tsx`   | `u22-start-restore-before.png`(`["백업하기", "복원하기", ""]`) → `u22-start-restore-after.png`(`["복원하기", "백업하기", ""]`), 비동기 로딩 전(`!tripId`)에도 순서 뒤바뀜 없이 즉시 `복원하기` 우선 표시                                             |

---

## 2. 고치지 않은 것과 이유

- **G6-05 (`1440×900` `.trip-item` 선택 행 왼쪽 테두리 잘림)**: `src/content/journey.css`의 `.trip-*` 규칙은 Claude가 `G6-01`과 함께 수정 중이므로 지시서 겹침 금지 원칙에 따라 건드리지 않았다. Claude 변경이 `main`에 병합된 뒤 후속으로 진행한다.
- **저장·계약 경계**: `src/contracts/`, `src/storage/`, `src/repository.ts`, 백업 ZIP/manifest 스키마는 수정하지 않았다.
- **기록 사진 첨부 확장(`G1-07`/`G1-08` 범위 밖)**: 현장 기록 자체에 사진을 붙이는 새 저장 필드는 도입하지 않고, 기존 장소 사진 기능의 단추·제목 문구만 명확히 구분했다.

---

## 3. 검사 결과

- **정적·단위·빌드 검사 (`pnpm run check`, 최종 코드 커밋 `055d0a1`·`cc39f4c`·`69a873f` 기준)**:
  - `prettier --check`: 통과
  - `eslint --max-warnings 0`: 통과
  - `vitest run`: 76개 파일 통과, 1개 파일(`tests/t01-review-packages.test.ts`) 사전 건너뜀 / 894개 시험 통과, 1개 건너뜀
  - `tsc --noEmit` + `vite build`: 통과
- **전체 E2E (`pnpm run test:e2e:all`, 커밋 `69a873f` 기준)**:
  - 1차 전체 실행(`pnpm run test:e2e:all`):
    - `chromium 1/3`: **140 passed**, 0 failed, 2 skipped (693초)
    - `chromium 2/3`: 125 passed, 1 failed, 14 skipped (`[mobile] tests/e2e/ai-v2.spec.ts:194` `waiting for getByLabel('1회 등록 코드')` 타임아웃)
    - `chromium 3/3`: **119 passed**, 0 failed, 13 skipped (427초)
    - `webkit`: **4 passed**, 0 failed, 0 skipped (23초)
  - 단건 재확인(`pnpm run test:e2e -- tests/e2e/ai-v2.spec.ts --project=mobile`): **7 passed**, 0 failed
  - 이어 돌리기(`pnpm run test:e2e:all --from=2`, 동일 커밋 `69a873f`):
    - `chromium 2/3`: **126 passed**, 0 failed, 14 skipped (619초)
    - `chromium 3/3`: **119 passed**, 0 failed, 13 skipped (422초)
    - `webkit`: **4 passed**, 0 failed, 0 skipped (25초)

---

## 4. 바꾼·추가한 시험 및 단언 목록

- **새로 추가한 시험**:
  - `tests/plan-save.test.ts`: `reorderEditedActivity` 시간순 재배치, `CONFLICT` 1회 재시도 후 `FRIENDLY_CONFLICT_MESSAGE` 반환 검증
  - `tests/e2e/u27-plan-edit.spec.ts`: G4-02, G4-05, G4-07(44px), G4-08, G1-14 무대기 연속 저장 E2E 검증
  - `tests/e2e/u20-mobile-field.spec.ts`: 390×844에서 G1-05, G1-06, G1-07, G1-09, G1-12 E2E 검증
- **의도된 UI·동작 변경에 맞춰 수정한 기존 E2E 단언**:
  - `tests/e2e/add-day.spec.ts`: `AddDay` 라벨을 `새 종료일 6월 3일 (목)` / `새 시작일 5월 31일 (월)`로 갱신
  - `tests/e2e/c07-sapporo.spec.ts`: `addLeg` 및 `setLocalTime`/`setDateOnly`가 `자세히` 접기 내부의 `변경 이유`·`날짜`를 필요 시 펼치도록 수정
  - `tests/e2e/helpers/nav.ts`: `openUnplannedRecord` 인라인 단추 선택자를 `'+ 기록'` → `'예정 외 기록'`으로 갱신
  - `tests/e2e/field-records.spec.ts`: 예정 외 기록 모달 제목 단언을 `'실제 활동 기록'` → `'예정 외 기록'`으로 갱신
  - `tests/e2e/ui-hig-u13.spec.ts`: 오늘 탭 여행 중 단추 단언을 `'+ 기록'` → `'예정 외 기록'`으로 갱신
  - `tests/e2e/quick4-region-photo.spec.ts`: 장소 사진 단추 단언을 `'+ 사진 넣기'` → `'+ 장소 사진 넣기'`로 갱신
  - `tests/e2e/ui-hig-u16.spec.ts`: 오늘 탭의 현재 다음 활동 방문 기록을 `.timeline-stop` 대신 `지금·다음 일정` 카드(`section.next-card`)에서 누르도록 갱신(`일정` 탭 행 검증은 유지)
  - `tests/e2e/pre-trip-fixes.spec.ts`: `지금·다음` 전환 후 완료 활동 행에 `방문 기록` 없음 + `지금·다음` 카드 1개 유지로 단언 갱신
  - `tests/e2e/retrospective.spec.ts` / `tests/e2e/ui-u7.spec.ts`: 계획 연계 기록 창(`건너뜀 기록`)에서 `날짜`가 접혀 있으면 `자세히`를 먼저 열도록 `clearDate`/`saveRecord` 보완
  - `tests/e2e/u4-sapporo.spec.ts` / `tests/e2e/ui-u2.spec.ts`: 시간대 라벨·보조 문구를 `'시간대 (예: 도쿄)'`, `'시간대: 도쿄 시각 (여행 기본)'`, `'현지 시각'`(기본 시간대 일치 시 `Asia/Tokyo` 미표기 확인 포함)으로 갱신
  - `tests/e2e/direct-entry.spec.ts`: `여행 정보`(`TripRename`) 모달의 `취소` 단추 동작 검증 추가
  - `tests/e2e/ui-hig-u15.spec.ts`: S6 시작 화면 `새 여행`이 2선택 모달 없이 `새 여행 만들기`를 바로 여는지 검증하도록 갱신
  - `tests/e2e/ui-hig-u9.spec.ts` / `tests/e2e/ui-u8.spec.ts`: 시작 화면 `새 여행` 직통 열기 반영 + `ui-u8.spec.ts`에서 빈 상태 `['복원하기', '백업하기']` 및 여행 보유 상태 `['백업하기', '복원하기']` 카드 순서 검증 추가
  - `tests/e2e/*.spec.ts` (31개 파일의 `createTrip`/`newTrip` 헬퍼): 빈 공간 시작 화면(`G6-02`)에서는 `새 여행 만들기`가 바로 열리고 여행 보유 상태 메뉴(`#trip-library`)에서는 2선택 모달이 열리는 동작 모두를 안정적으로 통과하도록 `직접 만들기` 또는 `여행 이름`을 기다린 뒤 있을 때만 `직접 만들기`를 누르도록 통일
  - `tests/e2e/u27-plan-edit.spec.ts`: 저장 직후 `useLiveQuery` 반영 대기를 위해 `.allInnerTexts()` 대신 자동 대기 단언 `expect(...).toHaveText(...)` 적용
