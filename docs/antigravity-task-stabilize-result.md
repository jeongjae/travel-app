# UX 시험 안정화·진단 마무리 결과 보고서

- **기준 `origin/main` 커밋**: `41b378e` (`Merge pull request #14 from jeongjae/claude/project-thread-qjzmux`)
- **작업 브랜치**: `antigravity/stabilize-docs`
- **수행 규칙 준수**: `src/` 및 보호 대상 시험(`tests/e2e/record-photo.spec.ts`, `tests/record-photo.test.ts`, `tests/contracts-v2.test.ts`), `docs/design/u-hig/` 무수정. 병합·배포·PR 생성 미수행.

---

## 1. 항목별 실행 결과

### 2-1. 가끔 실패하는 시험 원인 조사 (`--repeat-each=20`)

세 후보 모두 최신 `origin/main`(`41b378e`)에서 실패가 재현되지 않았다(`0/160` 실패). 시험 쪽 단언·대기 수정이나 제품 코드 변경 없이 기록만 남긴다.

| 대상 시험                                                        | 프로젝트        | 실행 수 | 고치기 전 재현율 | 고치기 후 | 관찰·근거                                                                                       |
| ---------------------------------------------------------------- | --------------- | ------- | ---------------- | --------- | ----------------------------------------------------------------------------------------------- |
| `tests/e2e/ui-u3.spec.ts:122` (`회고:`, 구 `:108` `CONFLICT` 후보) | `desktop`, `mobile` | 각 20회 (총 40) | `0/40` (40 passed) | 수정 없음 | `PR #12`(`0edae32` U27)의 `runFreshChangePlan`이 저장 직전 최신 revision 재조회·1회 재시도 반영 |
| `tests/e2e/guides.spec.ts` (전체 5개 시험)                       | `desktop`       | 각 20회 (총 100) | `0/100` (100 passed) | 수정 없음 | 타임아웃·저장/복원 경합 미재현                                                                  |
| `tests/e2e/ai-v2.spec.ts:194` (`동의 뒤 조사 질문을 고치면...`)    | `mobile`        | 20회            | `0/20` (20 passed)  | 수정 없음 | `wrangler dev` + 가상 패스키 흐름 정상 통과(과거 U27 전체 실행 1회 지연은 부하 중 일시 기동 지연 추정) |

### 2-2. 클라우드 전용 백업·복원 시험 환경 대조

- **판정**: **재현 안 됨** (`12/12` 통과, `1.5m`)
- **사용 브라우저·환경**: Windows 11, Playwright `1.64.1`, Chromium `156.0.8078.4` (`chromium_headless_shell-1248`, `.cache/ms-playwright`)

| 시험                                                            | `desktop` | `mobile` | 결과        |
| --------------------------------------------------------------- | --------- | -------- | ----------- |
| `tests/e2e/content.spec.ts:243` (전체 ZIP 백업→빈 브라우저 복원) | 통과      | 통과     | 재현 안 됨  |
| `tests/e2e/authoring.spec.ts:176` (작성 여행 전체 백업·복원)     | 통과      | 통과     | 재현 안 됨  |
| `tests/e2e/field-records.spec.ts:322` (정정·당시 장소 복원)      | 통과      | 통과     | 재현 안 됨  |
| `tests/e2e/retrospective.spec.ts:287` (회고·여행 격리 복원)      | 통과      | 통과     | 재현 안 됨  |
| `tests/e2e/u4-sapporo.spec.ts:137` (S6 백업·빈 공간 복원)       | 통과      | 통과     | 재현 안 됨  |
| `tests/e2e/prep-library.spec.ts:86` (보관함 저장·불러오기 등)    | 통과      | 통과     | 재현 안 됨  |

### 2-3. 진단 기록 정리 (`docs/ux-diagnosis/README.md`)

- **커밋**: `e090a7e` (`Docs: UX 진단 문서 가져오기 및 누적 목록(README) 실제 상태 반영`)
- `origin/diag/ux-2026-12`의 `docs/ux-diagnosis/` 문서 14건을 작업 브랜치로 가져온 뒤, `docs/ux-diagnosis/README.md` 누적 문제 목록 50건의 `미정` 상태를 `origin/main`(`41b378e`)의 커밋(`PR #7`~`PR #14`)·소스 대조 결과로 갱신했다.
- **집계(50건)**:
  - `고침`: **42건** (`PR #7`~`PR #14`)
  - `제외`: **1건** (`G4-04`)
  - `남음`: **7건**
    - 완전 미반영(5건): `G2-03` (`할 일`→`준비` 복귀 `‹ 더보기`), `G1-10` (장소 화면 하단 탭·`‹ 일정`), `G2-08` (`회화` 아래 `여행 가이드 작성`·`자세히`), `G3-06` (195px 리플로우), `G3-08` (검토 공간 복원 배지 좁아짐)
    - 일부 고침·잔존(2건): `G1-13` (모달 닫기·숙박 수정 44px은 `PR #12` 반영, `.brand` 링크 높이 미반영), `G2-09` (`할 일 0개` 문구는 `PR #11` 수정, 회화 카드 끝 빈 구분점 `·` 남음)

### 2-4. Jason용 iPhone 확인 목록 (`docs/ux-diagnosis/iphone-checklist.md`)

- **커밋**: `b7c9f4a` (`Docs: Jason용 iPhone 확인 목록 추가`)
- 12/17 이후 병합된 `PR #4~#13`의 사용자 화면 변경을 `화면 → 할 일 → 정상 모습` 형식의 쉬운 말 13개 항목(15개 이내)으로 정리했다.

---

## 2. 최종 검사 결과

### 정적·단위·빌드 검사 (`pnpm run check`, 최종 문서 외 코드/시험 변경 없음)

- `pnpm run format:check` (Prettier): **통과**
- `pnpm run lint` (ESLint `--max-warnings 0`): **통과**
- `pnpm run test` (Vitest): **77 passed | 1 skipped (78 files)**, **897 passed | 1 skipped (898 tests)** (`15.84s`, 기존 `tests/t01-review-packages.test.ts` 1건 skipped)
- `pnpm run build` (`tsc --noEmit && vite build`): **통과** (`494ms`)

### 전체 E2E (`pnpm run test:e2e:all`, 4묶음 순차 완주)

| 묶음           | 결과 | 통과 | 실패 | 불안정 | 건너뜀 | 소요  |
| -------------- | ---- | ---- | ---- | ------ | ------ | ----- |
| `chromium 1/3` | 통과 | 137  | 0    | 0      | 2      | 483초 |
| `chromium 2/3` | 통과 | 130  | 0    | 0      | 14     | 511초 |
| `chromium 3/3` | 통과 | 120  | 0    | 0      | 13     | 295초 |
| `webkit`       | 통과 | 4    | 0    | 0      | 0      | 14초  |

- **전체 합계**: **391 passed, 0 failed, 0 flaky, 29 skipped** (기존 환경·캡처 전용 건너뜀)
