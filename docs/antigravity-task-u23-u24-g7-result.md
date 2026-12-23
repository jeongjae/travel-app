# UX 진단 남은 개선 U23 · U24 + 재진단 G7 결과 보고서

- **기준 `main` 커밋**: `6ea923c` (PR #9·#10·#11 포함, `antigravity/u27-u20-u22` 미병합 상태)
- **작업 브랜치**: `antigravity/u23-u24-g7`
- **커밋 구성**:
  1. `d517262` — `Feat(U23): 오늘에서 연 준비 화면 ‹ 오늘 복귀와 회화·가이드 분리`
  2. `fe28a63` — `Feat(U24): 195px 리플로우·머리말 배지 분리·44px 터치 영역 보강`
  3. `cbeb8eb` — `Fix(U24): 배지 줄바꿈 시 --journey-topbar-height 동기화 및 U14 단언 갱신`
  4. 문서·전후/재진단 PNG 커밋 (`docs/antigravity-task-u23-u24-g7-result.md`, `docs/ux-diagnosis/G7-regression.md`, `docs/design/u23-u24-g7/*.png`)
- **재진단 G7 보고서**: [`docs/ux-diagnosis/G7-regression.md`](./ux-diagnosis/G7-regression.md)

---

## 1. 1부 수정 내용 및 해 본 결과 (`U23` · `U24`)

모든 전후 비교 화면(`390×844` 밝음·`195×422` 리플로우)은 `docs/design/u23-u24-g7/`에 저장했다(가상 여행 자료만 사용).

### U23 남은 것 (`d517262`)

| 번호  | 고친 내용 (한 줄)                                                                                                                                                               | 바뀐 파일                    | 해 본 결과 (근거)                                                                                                                                                                                                                               |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G2-08 | `준비`의 `회화` 섹션을 `회화`(회화집·빈 안내)와 `가이드`(`여행 가이드 작성`·`여행 자료`·`<summary>참고 가이드</summary>`) 두 섹션으로 분리                                      | `src/content/ContentApp.tsx` | `u23-prep-guides-before.png`(`["할 일","예약","가상 코드 예약","회화","AI 준비 자료"]`, summary `"자세히"`) → `u23-prep-guides-after.png`(`["할 일","예약","가상 코드 예약","회화","가이드","AI 준비 자료"]`, summary `"참고 가이드"`)          |
| G2-03 | `오늘`의 `할 일 n개 남음`/`준비 보기` 진입 경로를 `prepReturnTab` 상태로 기억해 뒤로 링크(`‹ 오늘`), 하단 탭 강조(`오늘`), 브라우저 뒤로 가기(`browserBack`) 모두 `오늘`로 유지 | `src/content/ContentApp.tsx` | `u23-prep-from-today-before.png`(`activeTab: "더보기"`, `"‹ 더보기"`) → `u23-prep-from-today-after.png`(`activeTab: "오늘"`, `"‹ 오늘"`), E2E `u23-u24.spec.ts`·`g7-audit`에서 뒤로 가기(`goBack`) 복귀 확인(`더보기 > 준비`는 `‹ 더보기` 유지) |

### U24 (`fe28a63`, `cbeb8eb`)

| 번호  | 고친 내용 (한 줄)                                                                                                                                                                                                                          | 바뀐 파일                                               | 해 본 결과 (근거)                                                                                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G3-06 | `195px`(`390px` 200% 확대, `@media (max-width: 300px)`)에서 `.journey-location`·`.journey-topbar-badges`를 아래 줄로 내리고 `.journey-bottomnav`를 `min-width: 44px; white-space: nowrap; overflow-x: auto`로 두어 2줄 겹침·글자 잘림 해소 | `src/content/journey.css`                               | `u24-reflow-195-before.png`(`tripSwitch` 폭 `26px`, 하단 탭 `36px` 2줄 줄바꿈) → `u24-reflow-195-after.png`(`tripSwitch` 폭 `170×44px`, 하단 탭 `44~55×56px` 1줄, `scrollWidth === 195`, 가로 넘침 없음) |
| G3-08 | `체험용`·`검토 공간` 배지를 `.journey-topbar-badges`로 묶어 `700px` 이하에서 여행 이름 아래 작은 줄로 내리고, `ResizeObserver` + CSS fallback으로 `--journey-topbar-height`를 실제 머리말 높이에 동기화                                    | `src/content/ContentApp.tsx`, `src/content/journey.css` | `u24-topbar-badges-before.png`(`location` 폭 `139px`) → `u24-topbar-badges-after.png`(`location` 폭 `287px`, `tripSwitch` `170px` 잘림 없음), `ui-u4.spec.ts` 기록 날짜 머리 sticky 간격 0px(≤ 1px) 통과 |
| G1-13 | `::after` 포함 실측 결과 `닫기`(70×44)는 이미 충족해 두고, 44px 미만이던 `.journey-topbar .brand`(`22px`→`44px`)와 숙박 `.text-button`(`36px`→`44×44px`), `.record-segment-control button`(`min-width: 44px`)만 보강                       | `src/content/journey.css`                               | `u24-day-stay-before.png`(`brand 71×22`, `stayEdit 44×36`) → `u24-day-stay-after.png`(`brand 71×44`, `stayEdit 44×44`)                                                                                   |

### 이미 반영된 항목 직접 확인 결과 (`src/` 무수정)

| 번호  | 확인 결과 (한 줄)                                                                                                                                                                           | 근거                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| G3-05 | **이미 반영됨**: 백업 저장 뒤 `파일이 저장되지 않았으면 여기를 누르세요`가 `.file-button-link` 보조 단추(`306×44px`)로 표시됨                                                               | `g7-backup-after-m.png`, `.cache/diag/g7-audit.json` |
| G4-06 | **이미 반영됨**: AI 계획 1~4단계 탭(`1 요청서`·`2 챗봇`·`3 붙여넣기`·`4 미리보기`)이 `390×844`에서 모두 1줄(`h: 44px`)로 표시됨(`320px`에서는 `keep-all` 번호 뒤 줄바꿈으로 `47px`, 넘침 0) | `g7-brief-steps-m.png`, `.cache/diag/g7-audit.json`  |
| G5-04 | **이미 반영됨**: 기록 화면 상단 제목이 `"여행 기록"`이고 `회고` 내 ISO 날짜 노출 0건(`6월 1일 (화)` 한국어 표기)                                                                            | `g7-retro-m.png`, `.cache/diag/g7-audit.json`        |
| G5-05 | **이미 반영됨**: `기록`/`회고` 세그먼트 탭이 `56×44px`이고 `회고` 화면 오른쪽 위에 `여행 메모` 단추가 바로 노출됨                                                                           | `g7-retro-m.png`, `.cache/diag/g7-audit.json`        |

---

## 2. 2부 — 재진단 G7 요약

- **상세 문서**: [`docs/ux-diagnosis/G7-regression.md`](./ux-diagnosis/G7-regression.md)
- **결과**: 17개 화면(`390×844` 밝음·어두움, `320×568`, `1440×900`) 및 `195×422` 리플로우 전수 측정 결과 가로 넘침 0건, 16px 미만 입력칸 0건, 44px 미만 터치 대상(`::after` 포함) 0건, `axe-core` critical/serious/전체 위반 0건.
- **새로 찾은 문제**: **없음** (P1 0 · P2 0 · P3 0). 기존 보류 항목 `G6-05`(`1440×900` `.trip-item.selected` 왼쪽 테두리 반원 잘림, `g7-trip-list-pc.png`)와 미병합 브랜치 `antigravity/u27-u20-u22` 몫은 제외했다.

---

## 3. 고치지 않은 것과 이유

- **저장·계약 경계**: `src/contracts/`, `src/storage/`, `src/repository.ts`, 백업 파일 형식은 수정하지 않았다.
- **`ContentApp.tsx` 큰 구조·중복 영역 회피**: `Field.tsx`·`Recovery.tsx`는 수정하지 않았고, `ContentApp.tsx`는 `G2-03` 상태/분기와 `G2-08` 섹션 분리, `G3-08` 배지 래퍼 및 `--journey-topbar-height` `ResizeObserver` 동기화만 최소 범위로 반영했다.
- **`G6-05`**: 앞선 `antigravity/u27-u20-u22`에서 병합 후 후속 진행으로 보류한 기존 항목이므로 이 작업에서 건드리지 않았다.

---

## 4. 검사 결과 (`cbeb8eb` 기준)

- **`pnpm run check`**: 통과
  - `prettier --check`: 통과
  - `eslint . --max-warnings 0`: 통과
  - `vitest run`: 75개 파일 통과, 1개(`tests/t01-review-packages.test.ts`) 사전 건너뜀 / 892개 시험 통과, 1개 건너뜀
  - `tsc --noEmit` + `vite build`: 통과
- **지시서 지정 E2E (개별 + 전체)**:
  - `u23-u24.spec.ts` 4 통과, `prep-library`·`prep-file` 17 통과(1 건너뜀), `ui-hig-u14`·`ui-u4` 8 통과(2 캡처 건너뜀), `dialog-heading`·`dialog-heading-webkit`·`modal-cancel`·`quick4-trip-delete`·`ui-hig-u15`·`ui-hig-u17`·`ui-hig-u12`·`ui-u1` 모두 통과. (`guides.spec.ts` 1차 실행 중 desktop 309번 1건 타임아웃 후 단건 `guides.spec.ts --project=desktop` 5/5 통과, 이후 전체 실행 통과.)
- **`pnpm run test:e2e:all` (최종 코드 커밋 `cbeb8eb` 전체 1회 완주)**:
  - `chromium 1/3`: **140 passed**, 0 failed, 0 flaky, 2 skipped (543초)
  - `chromium 2/3`: **126 passed**, 0 failed, 0 flaky, 14 skipped (472초)
  - `chromium 3/3`: **119 passed**, 0 failed, 0 flaky, 13 skipped (317초)
  - `webkit`: **4 passed**, 0 failed, 0 flaky, 0 skipped (16초)
  - **결과**: 4개 묶음 모두 통과 (총 **389 passed · 0 failed · 29 skipped**).

---

## 5. 바꾼·추가한 시험 및 단언 목록

- `tests/e2e/u23-u24.spec.ts` (신규):
  - `G2-03`: 오늘 `할 일 1개 남음`→`준비` 진입 시 하단 `오늘` 활성·`‹ 오늘` 뒤로 링크·복귀, `더보기 > 준비`는 `‹ 더보기` 유지 검증.
  - `G2-08`: `준비`의 `회화`·`가이드` 분리 및 `참고 가이드` 접기 제목 검증.
  - `G3-08`·`G1-13`·`G3-06`: 390px 배지 분리·안 잘린 `trip-switch`, `.brand`/숙박 `수정` ≥ 44px, 195px 리플로우 가로 넘침 0·1줄 하단 탭 ≥ 44px 검증.
- `tests/e2e/ui-hig-u14.spec.ts` (수정, 74~76행):
  - `G2-08` 섹션 분리에 맞춰 `.prep-page h3.prep-group-heading` 기대 목록을 `['할 일', '예약', '회화', 'AI 준비 자료']` → `['할 일', '예약', '회화', '가이드', 'AI 준비 자료']`로 갱신.
