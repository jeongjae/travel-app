# 묶음 B — 장소 본문 채우기 결과 보고서

- **기준 `origin/main` 커밋**: `49cbf0a` (`Merge pull request #25 from jeongjae/claude/project-thread-lrpiv5`)
- **작업 브랜치**: `antigravity/place-body`
- **커밋 구성**:
  1. `c339836` — `Feat(B): 장소 본문 채우기 요청·파싱·미리보기·저장 모듈 추가`
  2. `dcb3cc9` — `Feat(B): 가이드 + 메뉴에 장소 본문 채우기 진입 연결` (`ContentApp.tsx` 최소 진입 연결 별도 커밋)
  3. `9b4a9ea` — `Test(B): 장소 본문 채우기 단위·E2E 시험과 390x844 캡처 추가`
  4. 결과 보고서 커밋 (`docs/antigravity-task-next3-place-body-result.md`)

---

## 1. 바뀐 파일

| 파일 | 변경 요약 |
| --- | --- |
| `src/content/place-body-fill.ts` | 본문 없는 장소 필터(`placesWithoutBody`, `placeHasBody`), 최대 15곳 요청 글 생성(`buildPlaceBodyRequest`, 지어내지 말라는 규칙·`확인 필요` 안내 포함), 응답 파싱·검증(`parsePlaceBodyResponse`, 잘못된 형식·모르는 장소 ID·중복 ID·이미 본문이 있는 장소 거부), 기존 `CreateContentBatch` 페이로드 조립(`buildPlaceBodyBatchPayload`: `place-guide` 필수 3섹션 `why_go`/`deep`/`practical` + 확인일·출처 링크 저장) |
| `src/content/PlaceBodyFill.tsx` | `가이드 → + → 장소 본문 채우기` 모달: 최대 15곳 선택·요청 글 복사 → 답변 붙여넣기·미리보기 → 고른 장소만 저장 |
| `src/content/place-body-fill.css` | 장소 본문 채우기 모달 전용 스타일(`journey.css` 미수정) |
| `src/content/ContentApp.tsx` | `가이드 추가` `+` 메뉴에 `장소 본문 채우기` 항목 및 모달 연결(18줄) |
| `tests/place-body-fill.test.ts` | 최대 15곳 제한·요청 글, 4종 오류 거부, 3곳 응답 중 2곳 선택 저장·기존 본문 보존 단위 시험 3건 |
| `tests/e2e/place-body-fill.spec.ts` | PC·모바일 폭에서 3곳 왕복(요청 복사 → 오류 거부 → 미리보기 선택 저장 → 장소 화면 확인) E2E 시험 2건 |
| `docs/design/next3-place-body/*.png` | 390×844 화면 캡처 3장(`place-body-modal-m.png`, `place-body-preview-m.png`, `place-body-detail-m.png`) |

---

## 2. 고치지 않은 것과 이유

- 지시서 §0 금지 경로(`src/contracts/`, `src/storage/`, `worker/`, `.github/`, `ActionMenu.tsx`, `Journey.tsx`, `LegLine.tsx`, `journey.css`, `Guide.tsx`, `retime.ts`, `RetimeDialog.tsx`, DB·백업 판)는 손대지 않았다.
- 기존 `CreateContentBatch` 명령과 `place-guide`(`why_go`, `deep`, `practical`) 형식을 그대로 사용해 새 저장 형식을 도입하지 않았다.

---

## 3. 검사 결과

### 정적·단위·빌드 검사 (`pnpm run check`)

- `pnpm run format:check`: **통과**
- `pnpm run lint`: **통과**
- `pnpm run test` (Vitest): **82 passed | 1 skipped (83 files)**, **933 passed | 1 skipped (934 tests)** (`tests/place-body-fill.test.ts` 3 passed / 0 failed 포함)
- `pnpm run build`: **통과** (`811ms`)

### 전체 E2E (`pnpm run test:e2e:all`, 4묶음 순차 완주)

| 묶음 | 결과 | 통과 | 실패 | 불안정 | 건너뜀 | 소요 |
| --- | --- | --- | --- | --- | --- | --- |
| `chromium 1/3` | 통과 | 143 | 0 | 0 | 2 | 698초 |
| `chromium 2/3` | 통과 | 135 | 0 | 0 | 14 | 673초 |
| `chromium 3/3` | 통과 | 127 | 0 | 0 | 13 | 460초 |
| `webkit` | 통과 | 4 | 0 | 0 | 0 | 24초 |

- **전체 합계**: **409 passed, 0 failed, 0 flaky, 29 skipped**
