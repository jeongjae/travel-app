# 묶음 C — 경비 메모 결과 보고서

- **기준 `origin/main` 커밋**: `6039d40` (`Merge pull request #28 from jeongjae/claude/project-thread-vko0hr`)
- **작업 브랜치**: `antigravity/expense`
- **커밋 구성** (계약 → 저장 → 화면 분리):
  1. `2fb4dee` — `Feat(C): 계약 — 실제 기록(actual)에 선택 경비(cost) 칸 추가`
  2. `693bf70` — `Feat(C): 저장 — 경비 입력·정정·삭제 처리 및 통화별 합계 집계 추가`
  3. `ce99a83` — `Feat(C): 화면 — 기록 경비 입력·표시 및 회고 날짜별·전체 통화 합계 추가`
  4. `c0884e5` — `Test(C): 경비 메모 단위·E2E 시험과 390x844 캡처 추가`
  5. 결과 보고서 커밋 (`docs/antigravity-task-next3-expense-result.md`)

---

## 1. 바뀐 파일

| 단계 | 파일 | 변경 요약 |
| --- | --- | --- |
| 계약 | `src/contracts/v2/planning.ts` | `expenseCurrencySchema`(`KRW`, `JPY`, `USD`, `EUR`, `CNY`), `expenseCostSchema` 추가 및 `fieldRecordSchema`(`kind: 'actual'`) payload에 선택 칸 `cost` 추가 |
| 저장 | `src/storage/field-guard.ts` | `outcome === 'skipped'` 기록에 `cost` 입력 거부 |
| 저장 | `src/content/field-rules.ts` | `ActualEdits`/`actualPayload`에 `cost` 입력·정정·삭제(`null` 시 키 생략) 처리 추가 |
| 저장 | `src/content/expense-summary.ts` | `parseExpenseInput`, `formatExpenseCost`, `formatCurrencyTotals`, `summarizeExpenses`(정정 체인 최신본만 집계, 날짜별·통화별 및 전체 통화별 합계, 환율 환산 없음) |
| 화면 | `src/content/Field.tsx` | 방문·예정 외 기록 창에 `금액 (선택)`·`통화` 선택 입력, 정정·삭제, 기록 행 경비 표시 추가 |
| 화면 | `src/content/Retrospective.tsx` | `경비 합계` 영역(선택한 날 통화별 합계 + 여행 전체 통화별 합계) 및 회고 기록 카드 경비 표시 추가 |
| 화면 | `src/content/expense.css` | 경비 입력 줄 및 회고 경비 합계 카드 스타일(`journey.css` 미수정) |
| 시험·캡처 | `tests/expense.test.ts`, `tests/e2e/expense.spec.ts`, `docs/design/next3-expense/*.png` | 단위 3건, E2E 2건(PC·모바일), 390×844 캡처 2장(`expense-editor-m.png`, `expense-retro-m.png`) |

---

## 2. 고치지 않은 것과 이유 · 알려진 결과

- **금지 경로 무수정**: `ContentApp.tsx`, `ActionMenu.tsx`, `Journey.tsx`, `LegLine.tsx`, `journey.css`, `Guide.tsx`, `retime.ts`, `RetimeDialog.tsx`, `worker/`, `.github/`, DB·백업 판은 손대지 않았다.
- **범위 제외**: 환율 환산, 예산, 정산 기능은 지시서대로 넣지 않았다.
- **알려진 하위 호환성**: `cost`가 들어 있는 기록이 포함된 백업 파일은 이 변경 이전 버전의 앱에서 읽지 못한다(`strictObject` 스키마). 금액을 입력하지 않은 기록은 `cost` 키 자체를 생략하므로 기존 자료의 백업과 동일하다.

---

## 3. 검사 결과

### 정적·단위·빌드 검사 (`pnpm run check`)

- `pnpm run format:check`: **통과**
- `pnpm run lint`: **통과**
- `pnpm run test` (Vitest): **83 passed | 1 skipped (84 files)**, **940 passed | 1 skipped (941 tests)** (`tests/expense.test.ts` 3 passed / 0 failed 포함)
- `pnpm run build`: **통과** (`762ms`)

### 전체 E2E (`pnpm run test:e2e:all`, 4묶음 순차 완주)

| 묶음 | 결과 | 통과 | 실패 | 불안정 | 건너뜀 | 소요 |
| --- | --- | --- | --- | --- | --- | --- |
| `chromium 1/3` | 통과 | 148 | 0 | 0 | 2 | 733초 |
| `chromium 2/3` | 통과 | 134 | 0 | 0 | 14 | 658초 |
| `chromium 3/3` | 통과 | 129 | 0 | 0 | 13 | 475초 |
| `webkit` | 통과 | 4 | 0 | 0 | 0 | 24초 |

- **전체 합계**: **415 passed, 0 failed, 0 flaky, 29 skipped**
