# 오늘·회고 메뉴 표시 및 빈 날짜 빼기 결과 보고서

- **기준 `origin/main` 커밋**: `dbc282b` (`Merge pull request #15 from jeongjae/claude/project-thread-qjzmux`)
- **작업 브랜치**: `antigravity/d5b-today`
- **커밋 구성**:
  1. `90e3f3b` — `Feat(A): 오늘 지금·다음 카드와 회고 카드에 식사·메뉴·실행 메모 표시`
  2. `dc6d6ed` — `Feat(B): 검증 규칙 — 여행 날짜 범위 검사를 현재 계획 버전에만 적용`
  3. `1f5ed89` — `Feat(B): 빈 앞·끝 날짜 빼기 연산(remove-day)과 저장소 처리`
  4. `dd618c6` — `Feat(B): 날짜 빼기 화면과 기간 변경(전→후) 확인 추가`
  5. `a2afaeb` — `Test: A·B 단위·E2E 시험과 전후 390x844 캡처 추가`
  6. 결과 보고서 커밋 (`docs/antigravity-task-d5b-today-result.md`)

---

## 1. 바뀐 파일

| 영역 | 파일 | 변경 요약 |
| --- | --- | --- |
| A (화면·CSS) | `src/content/Journey.tsx` | `지금·다음` 카드에 `menuText`(`식사·메뉴: …`), `executionNote`(그대로) 표시. 값이 비어 있으면 줄 자체를 만들지 않음. `category` 미표시 |
| A (화면) | `src/content/Retrospective.tsx` | 회고 활동 카드(`.retro-activity-plan`)에 `menuText`(`식사·메뉴: …`) 표시. 값이 비어 있으면 줄 미생성 |
| A·B (CSS) | `src/content/content.css` | `journey.css` 대신 `content.css`에 `.next-action .action-detail-wrap`(`overflow-wrap: anywhere`), `.day-mode-tabs`, `.day-remove-confirm` 추가 |
| B (검증 규칙) | `src/contracts/v2/validate.ts` | `"여행 날짜 범위 밖입니다."` 검사를 `p.planVersionId === t.header.currentPlanVersionId`에만 적용(이전 계획 버전의 다른 검사는 그대로 유지; 다른 범위 검사 없음 확인) |
| B (연산·저장) | `src/contracts/v2/planning.ts` | `planEditOperationSchema`에만 `{ type: 'remove-day', position: 'start' | 'end', dayId }` 추가(`planOperationSchema` 제외) |
| B (연산·저장) | `src/plan-day.ts` | `REMOVE_START_DAY_BLOCKED`, `removeDayProblem`(허용·거부 조건 1~4 공통 검사) 추가 |
| B (연산·저장) | `src/storage/content-repository.ts` | `newPlan`에 조건 5(`remove-day` 1개 제한, `add-day`와 동시 사용 금지) 및 `removeDay`(기간·순번 일괄 갱신, 이전 버전 불변) 추가 |
| B (화면) | `src/content/AddDay.tsx` | `날짜 더하기` 옆에 `날짜 빼기` 탭 추가, `바뀌는 기간(전 → 후)` 확인 표시 및 거부 이유 노출 |
| 시험·캡처 | `tests/remove-day.test.ts`, `tests/e2e/d5b-today.spec.ts`, `docs/design/d5b-today/*.png` | 단위 9건, E2E 4건(PC·모바일 각 2건), 390×844 전후 캡처 6장 |

---

## 2. 전후 캡처 (`390×844`, 가상 여행)

위치: `docs/design/d5b-today/`

- `a-today-before.png` / `a-today-after.png`: `오늘` `지금·다음` 카드(`식사·메뉴:` + 실행 메모 줄바꿈 표시, 가로 넘침 없음)
- `a-retro-before.png` / `a-retro-after.png`: `회고` 활동 카드(`식사·메뉴:` 표시, 가로 넘침 없음)
- `b-dialog-before.png` / `b-dialog-after.png`: `날짜 더하기` 창 → `날짜 더하기`/`날짜 빼기` 탭 및 `바뀌는 기간` 전→후 확인 화면

---

## 3. 고치지 않은 것과 이유

- **금지 파일 무수정**: `src/content/ContentApp.tsx`, `src/content/PlanBrief.tsx`, `src/content/journey.css`, `src/content/Guide.tsx`, 장소 화면 관련 파일, `src/transfer/`, `worker/`, `.github/`, DB 판, 백업 판은 모두 손대지 않았다.
- **`ContentApp.tsx`의 `AddDayDialog` 호출부 유지**: `ContentApp.tsx`를 수정하지 않기 위해 `날짜 빼기` 진입을 `AddDay.tsx` 안의 `날짜 더하기 | 날짜 빼기` 탭으로 두었고, 빼기 성공 시 `'날짜를 더했습니다.'` 고정 토스트를 피하려고 `onSaved` 대신 `onClose()`를 호출해 창을 닫고 Dexie 실시간 조회로 화면을 갱신했다. 추후 `ContentApp.tsx` 작업과 합칠 때 `날짜 빼기` 전용 완료 토스트와 별도 메뉴 항목을 연결할 수 있다.
- **알려진 하위 호환성**: 날짜를 뺀 뒤 만든 백업 파일은 이전 계획 버전의 날짜가 줄어든 기간 밖에 남으므로, `validate.ts` 변경 이전 버전의 앱에서는 읽지 못한다(지시서 §2 알려진 결과).

---

## 4. 검사 결과

### 정적·단위·빌드 검사 (`pnpm run check`)

- `pnpm run format:check` (Prettier): **통과**
- `pnpm run lint` (ESLint `--max-warnings 0`): **통과**
- `pnpm run test` (Vitest): **78 passed | 1 skipped (79 files)**, **906 passed | 1 skipped (907 tests)** (`tests/remove-day.test.ts` 9 passed / 0 failed 포함, 기존 `tests/t01-review-packages.test.ts` 1건 skipped)
- `pnpm run build` (`tsc --noEmit && vite build`): **통과** (`964ms`)

### 전체 E2E (`pnpm run test:e2e:all`, 4묶음 순차 완주)

| 묶음 | 결과 | 통과 | 실패 | 불안정 | 건너뜀 | 소요 |
| --- | --- | --- | --- | --- | --- | --- |
| `chromium 1/3` | 통과 | 143 | 0 | 0 | 2 | 621초 |
| `chromium 2/3` | 통과 | 130 | 0 | 0 | 14 | 626초 |
| `chromium 3/3` | 통과 | 122 | 0 | 0 | 13 | 436초 |
| `webkit` | 통과 | 4 | 0 | 0 | 0 | 23초 |

- **전체 합계**: **399 passed, 0 failed, 0 flaky, 29 skipped** (기존 환경·캡처 전용 건너뜀, 신규 `tests/e2e/d5b-today.spec.ts` PC·모바일 4건 모두 통과)
