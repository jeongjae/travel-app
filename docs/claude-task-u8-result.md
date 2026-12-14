# U8 결과 — AI 요청서와 여행 시작 화면

[작업 지시 v2](claude-task-u8-ai-start.md) · 기준 `main` `fc753c3` · 브랜치 `codex/u8-ai-start` (코드 커밋 `572536e`) · 상태: **구현·자체 검사 완료 / Codex 검토 대기 / 사용자 iPhone 미확인** · 병합·배포 안 함.

## 변경 파일

| 파일 | 내용 |
| --- | --- |
| `src/content/PlanBrief.tsx` | 짧은 한 줄 고지(`서버로 보내지 않습니다 · 이 기기에만 저장됩니다(백업 제외 · 챗봇 입력은 외부 전달)`) + `자세히` 접기. 여행지 칸을 맨 위로 올리고 바로 아래 한 줄(`.preset-strip`)에 `빠른 설정` 프리셋과 `지난번 답` 단추 배치. 상태·복사 실패 글·`요청서 복사`를 하단 고정 영역(`.dialog-footer`)으로 |
| `src/content/UpdateExport.tsx` | 짧은 고지 + `자세히` 접기. 범위 선택(`전체`·`날짜 범위`)이 먼저 보이고 `복사`와 상태를 하단 고정 영역으로 |
| `src/content/ContentApp.tsx` | 여행 메뉴를 세 묶음 제목(**여행** / **AI와 함께** / **파일**)으로 구성하고 순서를 맞춤(`!planId`·비활성 조건 보존). 시작 화면·목록에서 `새 여행`(주)·`가상 여행 둘러보기`(보조) 묶음과 `원천 패키지 가져오기`·`백업·복원` 독립 행 분리 |
| `src/content/journey.css` | `.brief-notice`, `.preset-strip`(한 줄 가로 스크롤·작은 단추), `.menu-group` 묶음, `.dialog-footer`(안전 영역·스크롤 여유), `.start-row` 추가 |
| `tests/e2e/ui-u8.spec.ts` | 새 시험 4개(PC·모바일 8회). `U8_CAPTURE=1`일 때만 `docs/design/u8/`에 `after-*` 캡처 저장 |

데이터 경계(`src/contracts`·`src/storage`·`src/transfer`·`src/repository.ts`·`src/plan`·`src/plan-import`·`src/plan-update`·`worker/`·`.github`) 변경 0건, 기존 시험 수정 0건. 복사되는 글과 비활성 조건, 초안·지난 답 저장 동작도 그대로다.

## 검사

- `pnpm run check`(포맷·ESLint·단위·타입검사·빌드): 통과. 단위 72파일 873 통과 · 1 건너뜀(`tests/t01-review-packages.test.ts`).
- `pnpm run test:e2e:all` 4묶음 순차(코드 커밋 `572536e`와 동일 코드): **337 통과 · 0 실패 · 9 건너뜀**
  - `chromium 1/3`: 116 통과 · 0 실패 · 2 건너뜀 (445초)
  - `chromium 2/3`: 109 통과 · 0 실패 · 4 건너뜀 (475초)
  - `chromium 3/3`: 108 통과 · 0 실패 · 3 건너뜀 (243초)
  - `webkit`: 4 통과 · 0 실패 · 0 건너뜀 (15초)
- 새 시험 확인 범위: 시작 화면 주/보조 단추·가져오기/복원 행·새 여행 열기/닫기·가상 여행·복원 진입, 여행 목록 세 묶음(`여행`·`AI와 함께`·`파일`) 제목/순서/복원 제한, 계획 만들기 첫 화면의 여행지 칸·바로 아래 한 줄 빠른 설정·`자세히` 접기·스크롤 끝/높이 520 가림 없음·지난번 답 추가 후 한 줄 유지, 수정하기 범위 선택·접기·복사 바닥 고정.

## 캡처 (`docs/design/u8/`, `-desktop`·`-mobile`)

| 화면 | 전 | 후 |
| --- | --- | --- |
| 시작 | `before-start` | `after-start` |
| 목록 | `before-list` | `after-list` |
| 만들기 | `before-create` | `after-create`, `after-create-end`(스크롤 끝) |
| 수정 | `before-update` | `after-update` |

## 별도 판단 (검토 요청)

- **여행 메뉴 세 묶음과 시작 화면 중복 회피**: 여행이 없는 첫 화면(`emptyStart`)에서는 본문(`empty-start`)에 `새 여행`·`가상 여행 둘러보기`와 `원천 패키지 가져오기`·`백업·복원`이 이미 열려 있으므로, 위쪽 `journey-library`에는 `AI와 함께` 묶음만 두어 단추 중복·파일 입력 중복(`ui-c14.spec.ts`의 `input[type="file"]` 1개 단언 및 `openStorage` 동작)을 피했다. 여행이 있거나 `백업·복원` 탭에 있을 때는 `여행`·`AI와 함께` 묶음을 표시하고, 여행이 있을 때는 `파일` 묶음(`원천 패키지 가져오기`, `백업·복원`)까지 세 묶음을 모두 표시한다.
- **`draft-notice` 문구**: 기존 시험(`tests/e2e/guide-select.spec.ts:192`)이 `draft-notice`에 `'이 기기에만 저장됩니다'` 포함을 검사하므로 `"서버로 보내지 않습니다 · 이 기기에만 저장됩니다(백업 제외 · 챗봇 입력은 외부 전달)"`로 적고 `자세히` 접기(`HelpNote`)를 나란히 두었다. `last-notice` 시험 ID는 접기 안으로 합치며 없앴다.
- **빠른 설정 한 줄(`.preset-strip`)**: 390px 폭에서 `빠른 설정` 프리셋 3개와 `지난번 답 불러오기`·`지난번 답 지우기`가 세로로 꺾이지 않도록 `flex-wrap: nowrap; overflow-x: auto` 한 줄로 두었다(단추 높이 `min-height: 36px`).
- **전 캡처**: `fc753c3`의 `src/`가 `617dea6`과 동일하므로 기존 전 캡처(`before-*.png`)를 유지하고 후 캡처(`after-*.png`)를 v2 기준으로 다시 찍었다.

## 미확인

- iPhone 실기기: 첫 화면의 여행지 칸, 가로 스크롤 빠른 설정 줄, 키보드가 올라온 상태의 하단 고정 단추, 안전 영역.
- WebKit 자동 시험은 기존 4개(`date-row-webkit`, `dialog-heading-webkit`)만 돌았으며 U8 화면은 Chromium에서만 확인했다.
- `!planId` 조건(이전 계획 버전 조회 시 `AI로 수정하기`·`메모의 장소 표시 정리` 숨김)은 기존 코드 조건 그대로 유지했으나 U8 전용 E2E에서 과거 버전 전환까지는 별도 단언하지 않았다.
