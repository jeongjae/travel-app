# AI 도우미 최초 여행계획 수립 · 구현 결과

2026-12-29 · Claude · 브랜치 `claude/first-plan` (기준 `origin/main` `d126912`) · **구현·자동 검사 완료, 사용자 확인 대기.** main 병합·배포 안 함.

## 진입 경로

1. 새 여행 → AI로 계획 만들기: 기존 창에 추가 질문과 `[일정 작성 조건]`을 넣었다.
2. 새 여행 → 직접 만들기: 활동이 0개이면 오늘·일정 화면에 `AI로 첫 일정 만들기` 카드.
3. 기존 여행 → AI 도우미: 같은 카드를 맨 위에 표시. 날짜 메뉴에도 같은 항목.

활동이 하나라도 있으면 카드는 없고 기존 `AI로 일정 고치기`를 그대로 쓴다.
빈 계획에서도 기존 고치기 창은 남겨 두고, 그 요청서에서 "바뀐 부분만" 문구만 뺐다.

## 동작과 선택한 해석

- 흐름: 질문 → 요청서 복사 → 챗봇 → 붙여넣기 → 미리보기 → 적용. 적용 전에는 일정이 바뀌지 않는다.
- 요청서는 저장한 빈 일정(여행ID·기준계획·기준revision, 모든 날짜)을 담는다. 같은 여행에만 적용한다.
- 머리 줄이 없는 답(새 여행 형식)은 첫 일정 창에서 저장할 수 없다. 오래된 revision은 기존 검사로 거부한다.
- 모든 질문은 선택이다. 긴 답은 `미정`·`추천받기` 단추, 비우면 건너뛴 것이다.
- 자동 반영: 여행 날짜, 지역 이름(없으면 여행 이름), 저장한 숙소, 항공 예약의 제목·날짜. 예약 번호·주소·메모는 넣지 않는다.
- 질문 초안은 이 기기 localStorage에만 남는다(백업 제외). DB·백업 형식은 바꾸지 않았다.
- 새 여행 경로의 양식 안내문(`docs/plan-format-v1-prompt.md`)은 그대로다. "내가 '바뀐 부분만'이라고 해도"라는 조건부 규칙은 남아 있다.

## 주요 변경 파일

- 새 파일: `src/content/FirstPlan.tsx`, `TravelQuestions.tsx`, `Chips.tsx`, `plan-draft.ts`, `src/plan-import/first-plan.ts`
- 수정: `ContentApp.tsx`, `PlanBrief.tsx`, `PlanPaste.tsx`(`updateOnly`), `UpdateExport.tsx`, `content.css`, `export-plan.ts`, `request-text.ts`
- 시험: `tests/first-plan.test.ts`, `tests/e2e/first-plan.spec.ts`

## 검사 결과

- `pnpm run check`(포맷·ESLint·단위·빌드): 통과. 단위 954 통과, 1 건너뜀.
- `pnpm run test:e2e:all`(빌드 포함): 4묶음 모두 통과. 429 통과, 29 건너뜀(기존 건너뜀).
- 1차 전체 실행은 6건 실패(빈 여행의 기존 고치기 창을 첫 일정 창으로 바꿨던 탓). 기존 창을 유지하도록 고치고 전체를 다시 돌렸다.
- 실행 환경: 다른 작업(Antigravity)의 E2E와 겹치지 않게 별도 사본에서 포트를 4273·8887·8899로 임시 변경해 돌렸다. 포트 변경은 커밋하지 않았다. CI와 같은 기본 포트 실행은 하지 않았다.

## 시나리오

| 요청 시나리오 | 확인 |
|---|---|
| 1 신규 AI 생성 | 요청서 내용은 새 E2E, 저장은 기존 E2E |
| 2·3·6 날짜만 설정, 다시 열기, 취소·재진입 | 새 E2E |
| 4·5 일부 날짜, 기존 수정 | 새 E2E와 기존 `plan-update` |
| 7·8·10 형식 오류, 중복 방지, 승인 전후 | 새 E2E |
| 9 오래된 revision | 새 E2E |
| 11 PC·모바일 | 새 E2E를 두 화면에서 실행, 캡처 확인 |

## 화면

`docs/design/first-plan/`. 구현 전: `{desktop,mobile}-before-1-empty-trip.png`, `-before-5-helper-empty.png`.
구현 후: `-1-empty-trip` ~ `-6-new-trip-questions`.

## 미검증

- 실제 챗봇(ChatGPT·Claude 등)이 새 요청서에 양식대로 답하는지. 자동 시험은 답을 흉내 냈다.
- iPhone 실기기, WebKit에서의 첫 일정 흐름.
- 장소 표가 있는 답으로 첫 일정을 만드는 흐름(장소 단계)은 기존 화면을 재사용했고 따로 시험하지 않았다.
- `antigravity/design-n3`와 `ContentApp.tsx`를 함께 고쳐 병합 때 충돌할 수 있다.

## Codex 독립 검증 확인 사항

1. `PlanPaste.tsx`의 `updateOnly`가 새 여행 저장 단추·확인란을 모두 숨기는지.
2. `FirstPlan.tsx`의 처음 값과 저장 초안 병합(지운 값이 다시 채워지지 않는지).
3. 요청서에 비공개 예약 정보가 들어가지 않는지.
4. 현지 시간대 `미확인` 여행에 시각이 있는 답을 적용한 결과.
5. 실제 챗봇 1회 왕복.
