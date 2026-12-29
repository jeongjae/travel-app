# 애플 HIG 디자인 개선 3차 묶음 (N6·N7·N10·N11) 결과 보고서

- **기준 `origin/main` 커밋**: `de8a2c1` (`Merge pull request #34 from jeongjae/claude/project-thread-qjzmux`)
- **작업 브랜치**: `antigravity/design-n3`
- **CI 링크**: https://github.com/jeongjae/travel-app/actions?query=branch%3Aantigravity%2Fdesign-n3
- **커밋 구성**:
  1. `add3f66` — `Feat(N6): 장소 화면 링크 4버튼 통일·빈 사진 한 줄 축소·본문 목차 구분 단추`
  2. `b037c81` — `Feat(N7): 메뉴·시트 행 통일, 아래 시트 취소 추가, 삭제 분리, 불편 메모 중복 닫기 제거`
  3. `05f237c` — `Feat(N10): 하단 탭 5개 아이콘 선 굵기·더보기 점 무게 통일 및 활성 상태 정리`
  4. `f9c0fa6` — `Test(N6·N7·N10): design-n3 E2E 시험, CSS 우선순위 보완, 밝음·어둠 전후 캡처 추가`
  5. 결과 보고서 커밋 (`docs/antigravity-task-design-hig-result.md`)

---

## 1. 항목별 한 일 / 하지 못한 일

| 항목 | 상태 | 요약 |
| --- | --- | --- |
| **N6. 장소 화면** | **완료** | `Guide.tsx` + `design-n3.css`: `AI 검색으로 자세히 보기` / `지도` / `길찾기` / `링크 저장·바꾸기`(+ `저장한 링크 보기`) 4개 링크를 아이콘+글자 버튼(넓은 폭 4열, 560px 이하 2×2, 44px 이상)으로 통일(`PlaceMapLinks.tsx` 무수정, `::before` SVG 마스크 적용). 빈 사진 칸(`.place-photo-empty`)을 높이 48px(44~56px) 한 줄로 축소(사진 있는 장소는 그대로). `GuideBody` 본문 목차(`.guide-toc`)에 선택 상태(`aria-current="location"`)와 segmented control 스타일 적용. |
| **N7. 메뉴와 창** | **완료** | `ActionMenu.tsx` + `AppFeedback.tsx` + `design-n3.css`: 뜬 메뉴와 아래 시트 행 모양(44px 이상, 왼쪽 정렬, 구분선, 글자 크기) 통일, 모바일 아래 시트 맨 아래 `취소` 행 추가(닫기 + `⋯` 버튼 초점 복귀), 삭제류(`danger`) 항목 빨간 글자 + 상단 구분선 자동 분리(`.menu-danger-group`), `AppFeedback.tsx` 하단 중복 `닫기` 버튼 제거(`Modal` 머리말 `닫기` 이름 유지). |
| **N10. 아이콘** | **완료** | `Journey.tsx` + `design-n3.css`: 하단 탭 5개 SVG 아이콘 선 굵기(`1.8`) 통일, `더보기` 점 3개를 같은 시각 무게의 원(`<circle r="1.75">`) 3개로 변경, 선택 탭 위쪽 선(`box-shadow`) 제거 및 강조색 + 굵은 아이콘(`stroke-width: 2.25`) 적용. 일정 카드 `📍`는 건드리지 않음. |
| **N11. 디자인 토큰** | **대기** | `git fetch origin main` 확인 결과 `origin/main`(`de8a2c1`)에 Claude의 1·2차 디자인 PR(`claude/project-thread-koigg6`)이 아직 병합되지 않아 지시서 규칙대로 시작하지 않고 `대기`로 남김. |

---

## 2. 바꾼 파일 및 미수정 확인

- **바꾼 파일**:
  - `src/content/Guide.tsx`
  - `src/content/ActionMenu.tsx`
  - `src/content/AppFeedback.tsx`
  - `src/content/Journey.tsx`
  - `src/content/design-n3.css` (신규)
  - `tests/e2e/design-n3.spec.ts` (신규)
  - `docs/design/design-n3/*.png` (390×844 밝음·어둠 전후 16장)
  - `docs/antigravity-task-design-hig-result.md`
- **금지 파일 무수정**: `ContentApp.tsx`, `journey.css`, `content.css`, `styles.css`, `DayOuting.tsx`, `Recovery.tsx`, `Workflows.tsx`, `src/contracts`, `src/storage`, `src/transfer`, `src/repository.ts`, `src/plan*`, `worker/`, `.github/`, `docs/design/u-hig/`.

---

## 3. 캡처 위치 (`390×844`, 가상 여행 `pilotTrip`)

위치: `docs/design/design-n3/` (총 16장 — 각 화면 `before`/`after` × `light`/`dark`)

- `n6-place-{before,after}-{light,dark}.png`: 장소 화면(4링크 버튼, 빈 사진 한 줄, 본문 목차 구분 단추)
- `n7-sheet-{before,after}-{light,dark}.png`: 활동 `⋯` 아래 시트(행 통일, 삭제 분리, `취소` 행)
- `n7-feedback-{before,after}-{light,dark}.png`: `앱 불편 메모` 창(중복 `닫기` 제거)
- `n10-nav-{before,after}-{light,dark}.png`: 하단 탭 5개(아이콘 무게 통일, 위쪽 선 제거)

---

## 4. 실행한 명령과 결과

1. `pnpm install --frozen-lockfile`: **통과** (`Already up to date`)
2. `pnpm run check` (`format:check && lint && test && build`): **통과**
   - Prettier: 통과 / ESLint(`--max-warnings 0`): 통과
   - Vitest: **85 passed | 1 skipped (86 files)**, **948 passed | 1 skipped (949 tests)** (실패 0)
   - Build(`tsc --noEmit && vite build`): 통과 (`656ms`)
3. `pnpm run test:e2e -- tests/e2e/design-n3.spec.ts`: **2 passed, 0 failed** (`desktop`, `mobile`)
4. `pnpm run test:e2e:all` (동일 커밋 `f9c0fa6`):
   - **1차 전체 실행**:
     - `chromium 1/3`: 통과 (150 passed, 0 failed, 2 skipped, 605초)
     - `chromium 2/3`: 통과 (137 passed, 0 failed, 14 skipped, 618초)
     - `chromium 3/3`: 실패 2건 (130 passed, 2 failed, 13 skipped, 996초 — 시작 여유 메모리 `2033MB`에서 `plan-update.spec.ts:203`·`stays-legs.spec.ts:111` `Tearing down "context" exceeded the test timeout of 30000ms`)
     - `webkit`: 통과 (4 passed, 0 failed, 0 skipped, 31초)
   - **2차 이어 돌리기 (`pnpm run test:e2e:all --from=3`, 동일 커밋 `f9c0fa6`)**:
     - `chromium 3/3`: 통과 (**132 passed, 0 failed, 0 flaky, 13 skipped**, 552초, 여유 메모리 `3250→3076MB`)
     - `webkit`: 통과 (**4 passed, 0 failed, 0 flaky, 0 skipped**, 26초)
- **확인 안 함**: 실기기 iPhone Safari/Chrome 동작 및 push 뒤 GitHub Actions `webkit-iphone` CI 실행 결과(push 직후 CI에서 판정 예정).
