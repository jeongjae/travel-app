# T-B1 결과 — 직접 수정 보완 묶음

- 지시서: [claude-task-b01-direct-edit-bundle.md](claude-task-b01-direct-edit-bundle.md). 브랜치 `codex/b01-direct-edit-bundle`(origin/main `ae5640d` 기준).
- 상태 요약: **0 완료 · 1 완료 · 2 멈춤 · 3 멈춤.** Claude 자체 검사만 했다. Codex 검토 전, 사용자 확인 **확인 대기**.
- 계약(`src/contracts`)·`validate.ts`·`src/transfer`·DB 판·백업 판·`worker/`·`.github` 변경 0건. 시험은 가상 여행만 썼다.

| 항목 | 상태 | 커밋 |
| --- | --- | --- |
| 0 옛 방문 표시 | 완료 | `b16ae85` |
| 1 CL-13 종료 시각 | 완료 | `cd437ca` |
| 2 CL-09 퇴실 시간대 | **멈춤**(커밋 없음) | — |
| 3 CL-11 가이드 섹션 | **멈춤**(커밋 없음) | — |

## 0. 옛 방문 표시가 있으면 앞에 날짜 더하기를 막는다 — 완료

- 바꾼 파일: `src/plan-day.ts`(`blocksPrependDay`: `legacy-state`이고 `state === 'visited'`이면 막음, 인자 타입을 기록 전체로 넓힘), `tests/add-day.test.ts`.
- 시험: 단위 `legacy-state` 1행 → 4행(`visited` 거부, `not-visited`·`checked`·`unchecked` 허용). 지시서가 요구한 기대값 변경만 했다. 문구 `PREPEND_DAY_BLOCKED` 그대로.
- 캡처: 없음. 날짜 더하기 창의 모양·문구가 바뀌지 않았다(꺼짐 화면은 기존 `add-day.spec.ts` 캡처와 같다).

## 1. CL-13 실제 기록·정정의 종료 시각 — 완료

- 바꾼 파일
  - `src/content/end-time.ts`(새): `clockOfTime`·`endIsBeforeStart`·`endTimeSpec`. 활동 양식의 종료 계산을 그대로 옮겼다.
  - `src/content/ContentApp.tsx`: 활동 양식이 위 함수를 쓰도록 바꿈(동작 그대로, `clockOfEnd` 삭제).
  - `src/content/field-rules.ts`: `ActualEdits.end` — 없으면 원래 종료 보존, `null`이면 지움, 값이면 바꿈.
  - `src/content/Field.tsx`: `종료 시각 (선택)` 칸, 시각이 없으면 꺼짐, 종료가 시작보다 이르면 `다음 날 확인`(활동 양식과 같은 문구·단추). `새 장소 먼저 저장`으로 돌아와도 손댄 종료 값이 남는다.
- 시험: 단위 +6(`tests/field-records.test.ts` — 종료만 변경·삭제·시작만 변경 시 보존·새 기록 자정 넘김·규칙 함수 2). 기존 "메모만 정정하면 종료 보존"은 그대로 통과. `guardActualRecord` 변경 없음. E2E +1×2(desktop·mobile, `field-records.spec.ts` `CL-13:` — 새 기록 종료 입력 → 정정 창에서 확인 → 종료만 변경 → 메모만 정정해도 종료 유지 → 종료 지움 → 22:00~01:30 다음 날 저장).
- 캡처 `docs/design/b01/`(PC `-pc`, 390px `-m`): `cl13-new-record`, `cl13-next-day`, `cl13-correction-groups`.
- 종료 시각이 **안 보이는 곳**(지시대로 보이게 하지 않음): 기록 탭 행(`Field.tsx` 행의 `결과 · 시각`), 정정 단계 접기 안의 각 단계 시각(`Field.tsx`), 일정 타임라인의 기록 표시(`TimelineRecords.tsx`), 날짜별 회고(`Retrospective.tsx`). 모두 시작만 쓴다. 종료는 정정 창을 열어야 보인다.
- CL-13 뒷부분(보고만): `cl13-correction-groups`. 정정에서 시작 날짜를 6/1 → 6/2로 바꾸면 체인 전체가 최신 정정본의 날짜(6/2) 아래 한 행으로 옮겨지고, 원문(6/1)은 그 행의 `정정 1회 · 원문 보기` 접기 안에만 있다. 6/1 머리 아래에는 남지 않는다.
- 지시서 밖 판단
  - **12시간 상한**: 활동 양식(`PlanEditor`)에는 12시간 상한 검사가 없다(상한은 AI 제안 검사 `ai-v2-semantics.ts`와 표 붙여넣기 `time-cell.ts`에만 있다). "새 규칙을 만들지 않는다"에 따라 공용 함수에 상한을 넣지 않았다. 두 양식 모두 다음 날 확인만 하고 자정 넘김 길이는 묻지 않는다. 상한을 넣을지는 결정이 필요하다.
  - 시작을 `시각 미정`으로 바꾸고 종료 칸을 건드리지 않으면 원래 종료가 보존된다(지금 동작 유지). 종료 칸을 건드린 뒤 시작 시각을 지우면 저장 시 활동 양식과 같은 오류 문구가 뜬다.
  - 시작이 `정확한 시점(instant)`이어도 종료는 활동 양식과 같이 `현지 시각`으로 저장된다.

## 2. CL-09 숙박 퇴실 시간대 — 멈춤

- 이유: **저장 명령이 입실·퇴실의 서로 다른 시간대를 거부한다.** `validate.ts`가 아니라 계획 저장 쪽이다.
  - `src/storage/content-repository.ts:910-911` — 숙박 저장(`ChangePlan`의 숙박 추가·수정)이 `stayRange(op.stay)`가 문제를 돌려주면 `INVALID_INPUT`으로 거부.
  - `src/plan/manual-stays.ts:35-40` — 입실·퇴실 둘 다 시간대가 있고 서로 다르면 "입실(…)과 퇴실(…)의 시간대가 달라 날짜 대응이 모호합니다. 같은 시간대로 맞추거나 날짜만 입력하세요."
- 지시에 따라 화면도 저장소도 고치지 않았다. 진행하려면 `manual-stays.ts`의 이 규칙(날짜 대응을 어느 시간대로 볼지)을 바꿀지 먼저 정해야 한다.

## 3. CL-11 기존 가이드 섹션 추가·삭제·순서 — 멈춤

- 이유: **섹션 구조를 바꿔 저장할 명령이 없다.**
  - `EditContentSection`(`content-repository.ts:1030-1055`)은 이미 있는 `key`의 섹션 하나만 바꾼다. 추가·삭제·순서 변경 불가.
  - `UpdateContent`는 가이드의 `sections`·`factBindings`·`assetRefs`가 바뀌면 거부한다(`src/storage/content-update.ts:44-52`, C-03 규칙 "섹션은 EditContentSection이 맡는다"). 기존 시험 `tests/guide-authoring.test.ts:486`("제목 수정은 섹션…을 바꾸지 못한다")이 이 규칙을 지킨다.
- 길은 둘인데 둘 다 이 지시의 범위 밖이다: (가) 새 저장 명령 — `src/contracts/v2/exchange.ts` 명령 목록 변경(멈춤 조건: 계약). (나) `guardContentUpdate`를 섹션 순서·추가·삭제에 한해 풀기 — 저장 안전 규칙(C-03) 변경이라 Codex·사용자 판정이 필요. 어느 쪽인지 정해지면 이어서 할 수 있다.

## 시험

- `pnpm run check`: 통과(단위 827 통과·1 건너뜀, 포맷·ESLint·빌드 통과).
- `pnpm run test:e2e:all`: **완료 못 함.** 묶음 1(chromium 1/3) 106 통과, 묶음 2(chromium 2/3) 108 통과. 묶음 3 도중 PC 메모리 부족으로 Claude Code가 실행을 중지시켰다(실패 아님, 결과 없음). 묶음 3·4(`--from=3`)는 로컬에서 미실행 — CI 결과로 대신 확인한다. 일부만 돈 결과라 로컬 전체 통과로 기록하지 않는다.
- push·CI: `1a12e9e` push, CI run `48027611034` **통과**(static, e2e chromium 1/3·2/3·3/3, webkit 모두 success). 로컬에서 못 돈 묶음 3·4는 CI에서 통과했다.

## 일괄 확인 목록에 넣을 확인 동작 초안

- **0**: 가상 여행에 옛 방문 체크(`visited`)만 있는 자료를 가져와 `날짜 더하기`를 연다 → `앞에 하루 더하기`가 꺼져 있고 이유 문구가 보인다. 옛 체크가 `미방문`뿐이면 켜져 있다.
- **1-a**: 기록 탭 `예정 외 활동 기록` → 시각 10:00, `종료 시각` 11:30 저장 → `정정`을 열어 11:30이 보이는지, 종료만 12:15로 바꿔 저장 후 다시 열어 12:15인지 본다.
- **1-b**: 시각 22:00, 종료 01:30으로 저장 → `다음 날로 저장`을 묻는지 본다. 시각을 비우면 종료 칸이 꺼지는지 본다.
- **2·3**: 멈춤 — 위 결정 후 새 지시로.
