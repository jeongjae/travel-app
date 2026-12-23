# 묶음 A — 여행 요약·내보내기 결과 보고서

- **기준 `origin/main` 커밋**: `eea8028` (`Merge pull request #24 from jeongjae/claude/project-thread-hgrau2`)
- **작업 브랜치**: `antigravity/export`
- **커밋 구성**:
  1. `a9a5de5` — `Feat(A): 여행 일정 인쇄·캘린더(.ics)·여행 요약 내보내기 모듈 추가`
  2. `233cbb0` — `Feat(A): 더보기 메뉴에 내보내기 진입 버튼 연결` (`ContentApp.tsx` 최소 진입 연결 별도 커밋)
  3. `5a8c571` — `Test(A): 여행 내보내기 단위·E2E 시험과 390x844 캡처 추가`
  4. 결과 보고서 커밋 (`docs/antigravity-task-next3-export-result.md`)

---

## 1. 바뀐 파일

| 파일 | 변경 요약 |
| --- | --- |
| `src/content/trip-export.ts` | 읽기 전용 내보내기 순수 함수: `buildPrintableSchedule`(일정 인쇄), `buildTripIcs`(시각 있는 활동만 RFC 5545 `.ics` 생성 + 시간대 `TZID` 반영 + 시각 없는 활동 수 반환), `buildTripSummary`(최신 정정본 방문 기록·기록 사진 날짜별 묶음). 예약 확인번호·개인 메모 기본 제외(`includePrivate: false`) |
| `src/content/TripExport.tsx` | `더보기 → 내보내기` 화면: 3종 탭(`일정 인쇄(PDF)` / `캘린더(.ics)` / `여행 요약`), 비공개 포함 체크박스, 브라우저 인쇄(`window.print()`) 및 `.ics` 내려받기 |
| `src/content/export.css` | 내보내기 화면 스타일 및 `@media print` A4 인쇄 규칙(`journey.css` 미수정) |
| `src/content/ContentApp.tsx` | `tabs`/`moreTabs`에 `'내보내기'` 추가 및 `더보기 → 데이터` 진입 버튼 연결(9줄) |
| `tests/trip-export.test.ts` | 3일 가상 여행 기준 일정 인쇄·`.ics` 재파싱(시각·시간대)·여행 요약·비공개 기본 제외·저장 불변 단위 시험 3건 |
| `tests/e2e/trip-export.spec.ts` | PC·모바일 폭에서 3종 출력, `.ics` 다운로드 검증, A4 인쇄 폭 넘침 없음, 비공개 기본 제외 E2E 시험 2건 |
| `docs/design/next3-export/*.png` | 390×844 화면 캡처 3장(`export-schedule-m.png`, `export-ics-m.png`, `export-summary-m.png`) |

---

## 2. 고치지 않은 것과 이유

- 지시서 §0 금지 경로(`src/contracts/`, `src/storage/`, `worker/`, `.github/`, `ActionMenu.tsx`, `Journey.tsx`, `LegLine.tsx`, `journey.css`, `Guide.tsx`, `retime.ts`, `RetimeDialog.tsx`, DB·백업 판)는 손대지 않았다.
- 내보내기 전용 스타일과 A4 `@media print` 규칙은 `journey.css` 대신 새 파일 `src/content/export.css`에 두었다.

---

## 3. 검사 결과

### 정적·단위·빌드 검사 (`pnpm run check`)

- `pnpm run format:check`: **통과**
- `pnpm run lint`: **통과**
- `pnpm run test` (Vitest): **81 passed | 1 skipped (82 files)**, **920 passed | 1 skipped (921 tests)** (`tests/trip-export.test.ts` 3 passed / 0 failed 포함)
- `pnpm run build`: **통과** (`476ms`)

### 전체 E2E (`pnpm run test:e2e:all`, 4묶음 순차 완주)

| 묶음 | 결과 | 통과 | 실패 | 불안정 | 건너뜀 | 소요 |
| --- | --- | --- | --- | --- | --- | --- |
| `chromium 1/3` | 통과 | 146 | 0 | 0 | 2 | 559초 |
| `chromium 2/3` | 통과 | 131 | 0 | 0 | 14 | 572초 |
| `chromium 3/3` | 통과 | 126 | 0 | 0 | 13 | 452초 |
| `webkit` | 통과 | 4 | 0 | 0 | 0 | 24초 |

- **전체 합계**: **407 passed, 0 failed, 0 flaky, 29 skipped**
