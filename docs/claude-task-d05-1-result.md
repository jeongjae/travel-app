# T-D5-1 결과 — 여행 날짜 더하기 (끝·앞)

- 브랜치 `codex/d05-1-add-day`(origin/main `abf7f3d` 기준. T-E3-2c는 미병합이라 그 앞 main). 지시서: [claude-task-d05-1-add-day.md](claude-task-d05-1-add-day.md). **main 미병합.**
- 상태: 구현 / 자동 검사 통과(아래) / Codex 검토 전 / 사용자 확인 **확인 대기**(캡처·화면).
- **더하기만** 만들었다. 빼기는 만들지 않았다.
- 멈춤 조건 확인: DB 판·백업 판 그대로(새 표·새 칸 없음). `validate.ts`·`src/transfer`·`worker/`·`.github` 변경 **0건**. 명령 영수증(`command_receipts`)은 종류·지문·결과만 남기고 연산 내용을 저장하지 않아, 새 연산이 백업에 남지 않는다. 기존 시험 기대값 변경 0건. 실제 여행 자료 미사용.

## 커밋

1. `6a45070` 경계: `add-day` 연산과 저장소 처리, 날짜 만들기 함수 분리, 단위 시험.
2. 화면: 날짜 더하기 창, E2E, 캡처, 이 문서.

## 바꾼 파일

| 파일 | 내용 |
|---|---|
| `src/contracts/v2/planning.ts` | `planEditOperationSchema`에만 `{ type: 'add-day', position: 'start' \| 'end', dayId }`. `planOperationSchema`(변경안·AI 경계)에는 없음 |
| `src/storage/content-repository.ts` | `newPlan`: 한 `ChangePlan`에 `add-day` 2개 이상 거부. `addDay()`: 같은 dayId·날짜 한도 초과·지금 계획 날짜가 기간과 어긋남(첫 날짜≠시작일 또는 끝 날짜≠종료일)·`start`인데 `records` 1건 이상이면 거부. `end`는 종료일+1·최대 순번+1, `start`는 시작일−1·순번 1·새 버전의 기존 순번 +1. 같은 저장 안에서 `header.endDate`/`startDate` 변경 |
| `src/plan-day.ts` (새 파일) | `MAX_TRIP_DAYS`, `emptyPlanDay()`, `shiftDate()`. **위치 판단**: 저장소가 `src/content`를 가져오지 않도록 `src/` 바로 아래에 둠 |
| `src/content/trip-factory.ts` | 빈 날짜를 `emptyPlanDay()`로 만듦. `MAX_TRIP_DAYS`는 다시 내보내 기존 가져오기 코드 그대로 |
| `src/content/AddDay.tsx` (새 파일) | 창: `뒤에 하루 더하기 (새 종료일 …)` / `앞에 하루 더하기 (새 시작일 …)` → `날짜 더하기 저장`. 기록이 있으면 앞 선택지 꺼짐 + "기록이 있는 여행은 앞에 날짜를 더할 수 없습니다." |
| `src/content/ContentApp.tsx` | `날짜 정보 수정` 옆 `날짜 더하기` 단추(지난 계획 버전 보기 중 꺼짐). 저장 뒤 새 날짜로 이동, 알림 "날짜를 더했습니다." |
| `tests/add-day.test.ts` | 단위 8건 |
| `tests/e2e/add-day.spec.ts` | E2E 4건 × desktop·mobile |

## 시험

- `pnpm run check`: 포맷·ESLint·단위 812 통과(1 skip)·빌드 통과.
- 단위 8건: 끝 더하기(일자·순번·기간·빈 날짜 모양·기존 날짜·이전 버전 불변·`validateTripDataset`) / 앞 더하기(순번 밀기·이전 버전 불변·검증) / 거부: 같은 dayId·한 번에 둘·3660일 초과 / 기록 있으면 앞 거부·끝 허용 / 기간 어긋남 거부(고치지 않음) / `planOperationSchema` 거부 / 전체 백업 → 빈 공간 복원 왕복 / AI 내보내기·수정(아래).
- E2E `add-day.spec.ts` desktop·mobile 8건 통과: 뒤에 더하기 → 새 날짜 선택·3일차·기간 표시 → 새 날짜에 활동 추가 → 새로 고침 뒤 그대로 / 앞에 더하기 → 새 날짜 1일차·기존 첫날 2일차 / 방문 기록 뒤 앞 선택지 꺼짐·이유 표시·뒤 더하기는 됨 / 지난 계획 버전 보기 중 단추 꺼짐.
- `pnpm run test:e2e:all`: **로컬 미실행.** 앞 작업(T-E3-2c)에서 시스템 메모리 부족으로 중단돼 다시 돌리지 않았다. CI로 대신 확인했다: `travel-app checks` run 47078270427 (`c7777ee`) **통과** — static, e2e chromium 1/3·2/3·3/3, webkit 모두 success.

## 확인해서 보고 (AI 경로)

- 더한 날짜는 `export-plan.ts` 내보내기 글에 빈 날짜(제목 = 일자)로 나온다(`counts.days` 4).
- 그 글의 새 날짜에 활동 줄을 넣어 `computeUpdate` → `buildSelection` → `ChangePlan`으로 적용하면 새 날짜에 활동이 저장된다. 고친 것 없음.

## 캡처 `docs/design/d05-1/` (PC `-pc`·390px `-m`)

- `dialog`: 더하기 창 / `strip-after`: 뒤에 더한 뒤 날짜 띠(새 날짜 선택) / `start-disabled`: 기록이 있어 앞에 더하기가 꺼진 창.

## 지시서 밖에서 판단한 것 (Codex 확인 필요)

1. 공통 함수 위치 `src/plan-day.ts`(위 표).
2. 거부 문구: "같은 날짜 ID가 이미 있습니다." / "날짜 더하기는 한 번에 하루만 할 수 있습니다." / "여행 날짜 수 한도는 3660일입니다." / "지금 계획의 날짜가 여행 기간과 맞지 않아 날짜를 더할 수 없습니다." 오류 종류는 모두 `INVALID_INPUT`.
3. 저장 이유: "사용자 날짜 더하기: 뒤에 하루" / "… 앞에 하루".
4. 좁은 화면에서도 두 단추가 한 줄에 들어가 `⋯` 메뉴로 옮기지 않았다(가로 넘침 검사 통과).
5. 발견만 함(이전부터의 동작): 활동 추가 양식의 `계획 날짜` 기본값은 지금 보는 날이 아니라 계획의 첫 날짜다. 더한 날짜에 활동을 넣으려면 양식에서 날짜를 골라야 한다. E2E는 날짜를 골라 넣는다.

## 하지 않은 것

- 날짜 빼기, 여러 날 한 번에 더하기, AI 경계(`planOperationSchema`)·가져오기 양식 변경, 기간이 어긋난 자료 고치기.
