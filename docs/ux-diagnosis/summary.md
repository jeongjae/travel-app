# UX 진단 종합 — 재시험·개선 묶음 설계

2026-12-17 · 수행: Antigravity · 검증: Claude(예정) · 기준 `main`: `48de5f5`

## 1. 범위

- **기준 `main` 커밋**: `48de5f5` (`c5dd86b 사진 넣기 창 배치 정리` 병합, 직전 진단 기준 `c16c9c6` 이후)
- **대상 문제 수**: 누적 목록 P1 1건 · P2 24건(제외 1건 `G4-04` 제외, `G6-01` P2 포함) · P3 24건(A에서 바뀐 화면 `G2-06`·`G2-10` 재확인 포함)
- **스크립트·증거**: (B 단계 완료 후 기록)
- **기기·제약**: Playwright Chromium 390×844(밝음·어둠)·320×568, Desktop 1440×900 (`WebKit`은 Windows IndexedDB 오류로 미실행, 실기기·AI 서버 미호출)

## 2. 진단 뒤 바뀐 점 (A)

직전 기준(`c16c9c6`)에서 최신 `origin/main`(`48de5f5`)까지 반영된 변경은 PR #6(`c5dd86b`) 1건이며 `src/content/PlacePhoto.tsx`, `src/content/journey.css`, `src/styles.css` 3개 파일이 바뀌었다.

- `PlacePhoto.tsx`: 창 제목을 `사진 넣기 · {장소명}`에서 `사진 넣기` 한 줄로 분리하고 장소명을 아래 말줄임 줄(`.photo-place-name`)로 내림. 구글 이미지 복사·붙여넣기 안내를 2줄로 축약.
- `journey.css`: `.segment-control.photo-modes` 3탭 균등 너비, `.photo-search-form` 입력칸·`구글에서 찾기` 가로 맞춤, `.paste-target` 최소 높이 `88px` → `56px`, 미사용 `.photo-grid`·`.photo-license` 제거.
- `styles.css`: 모든 모달 머리말(`.dialog-heading h2` 줄바꿈 허용, `닫기` 버튼 `white-space: nowrap; flex: none`) 정리.

| 번호  | 바뀐 커밋 | 다시 볼 것                                                                          |
| ----- | --------- | ----------------------------------------------------------------------------------- |
| G1-08 | `c5dd86b` | `사진 넣기` 창 제목이 장소명 분리 뒤에도 활동 `⋯` 및 장소 맥락에서 혼동되는지       |
| G2-04 | `c5dd86b` | `journey.css` 정리 뒤 `가이드` 목록 행 앞쪽 `+ 사진` 배치 변화 여부                 |
| G2-05 | `c5dd86b` | `journey.css`·`styles.css` 정리 뒤 장소 상세 본문 아래 확인 없는 `사진 빼기` 유지   |
| G2-06 | `c5dd86b` | `PlacePhoto.tsx`·`journey.css` 개편 뒤 세그먼트 탭 높이(36px)·`<input type="file">` |
| G2-10 | `c5dd86b` | `PlacePhoto.tsx`·`styles.css` 개편 뒤 모달 `닫기`·취소·`이 사진 쓰기` 틀과 줄바꿈   |
| G1-13 | `c5dd86b` | `styles.css` `.dialog-heading button` 높이(`28px`) 44px 미만 유지 여부              |

## 3. 재시험 결과 (B)

- (진행 예정)

## 4. G4~G6 보충 (C)

- (진행 예정)

## 5. 공통 원인과 디자인 규칙 (D)

- (진행 예정)

## 6. 개선 묶음 U18~와 추천 순서 (E)

- (진행 예정)

## 7. iPhone 확인 목록 (F)

- (진행 예정)

## 8. 판단이 어려웠던 점

- (진행 예정)

## 9. 검증

- (Claude 검증 예정)
