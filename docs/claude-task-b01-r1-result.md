# T-B1 R1 결과 — 자정 넘김 12시간 상한, 로컬 E2E 묶음 3·4

- 지시서: [claude-task-b01-r1-overnight-cap.md](claude-task-b01-r1-overnight-cap.md). 브랜치 `codex/b01-r1-overnight-cap`(origin/main `4fa1dfc` 기준).
- 상태: A 완료(통과) · B 완료. Claude 자체 검사만 했다. Codex 검토 전, 사용자 확인 **확인 대기**.
- `src/contracts`·`src/storage`·`src/transfer`·`validate.ts`·`worker/`·`.github` 변경 0건. DB·백업 판 불변. 가상 여행만 썼다.

## A. 로컬 E2E 묶음 3·4 재실행 (main `4fa1dfc`, 코드 변경 없음)

- 실행 전 여유 메모리 1,823MB(전체 16,067MB). 사용자에게 확인을 받았고, 사용자가 Chrome(약 2.1GB)·ChatGPT(약 1.0GB)·Otter(약 0.4GB)를 닫았다. 닫은 뒤 여유 메모리 5,782MB.
- 남겨 둔 프로그램(작업 메모리 상위): Claude Code 1,772MB, msedgewebview2 1,093MB, msedge 290MB, Discord 239MB, ekrn(보안) 306MB, vmmem 298MB, MCP 서버용 node 282MB.
- `pnpm run test:e2e:all --from=3` 한 번 실행, 종료 코드 0. 출력 그대로:

```
===== [3/4] chromium 3/3 · 시작 여유 메모리 6006MB =====
  99 passed (3.5m)
===== [4/4] webkit · 시작 여유 메모리 6224MB =====
  4 passed (13.8s)
chromium 3/3: 통과 · 통과 99 · 실패 0 · 불안정 0 · 건너뜀 3 · 213초 · 여유 메모리 6006→6224MB
webkit: 통과 · 통과 4 · 실패 0 · 불안정 0 · 건너뜀 0 · 14초 · 여유 메모리 6224→6173MB
돌린 묶음 2개는 통과, 안 돌린 묶음 2개. 전체 E2E 통과가 아닙니다.
```

- 묶음 1·2는 T-B1(12/08, 같은 코드 이전 단계)에서 통과(106·108)했다. 같은 커밋으로 네 묶음을 한 번에 돈 것은 아니다.

## B. 자정 넘김 12시간 상한

- 바꾼 파일
  - `src/content/end-time.ts`: `overnightProblem(startClock, endClock, endTouched)`, 문구 `OVERNIGHT_TOO_LONG`. 종료가 시작보다 이를 때만 다음 날로 보고 길이가 12시간을 넘으면 문구를 돌려준다. 종료 칸을 건드리지 않았거나 시각이 없으면 검사하지 않는다.
  - 12시간 값은 `src/plan-import/time-cell.ts`의 `MAX_SPAN_MINUTES`를 가져다 썼다(새 상수 없음). `time-cell.ts`는 이미 `content/quick-time`을 가져오지만 `end-time`은 가져오지 않아 순환은 없다.
  - `src/content/ContentApp.tsx`(활동 양식)·`src/content/Field.tsx`(기록 양식): 종료 칸 바로 아래에 문구를 보이고, 문구가 있으면 저장을 누르면 "다음 날로 저장"을 묻지 않고 멈춘다.
- 시험
  - 단위 +1개(`tests/field-records.test.ts`): 22:00→09:00 통과, 22:00→10:00(딱 12시간) 통과, 22:00→10:01 거부, 10:00→09:00 거부, 08:00→22:00 통과, 손대지 않은 종료는 검사 안 함, 시각 없음은 검사 안 함.
  - E2E +1개×2(desktop·mobile, `field-records.spec.ts` `T-B1 R1:`): 활동 양식 10:00~09:00 거부 → 22:00~09:00 확인 뒤 저장. 기록 양식 22:00~10:01 거부 → 22:00~10:00 확인 뒤 저장.
  - 관련 E2E `field-records`·`ui-u2`·`u4-sapporo`(desktop·mobile) 32개 통과. 기존 자정 넘김 시험(23:30~00:30)은 기대값을 바꾸지 않았다.
- 캡처 `docs/design/b01/`(PC `-pc`, 390px `-m`): `r1-activity-too-long`, `r1-record-too-long`.
- 지시서 밖 판단
  - 정확히 12시간(22:00→10:00)은 허용한다. AI 제안 검사와 같이 "12시간 **초과**"만 막는다.
  - 문구는 입력하는 동안 바로 보인다(저장을 누르기 전에도 보임). 시작 시각을 바꿔 12시간 이내가 되면 사라진다.
  - 활동 양식에서 날짜를 다른 날로 옮겨도 검사는 시각만 본다(날짜는 계획 날짜 칸이 정한다).

## 시험·push

- `pnpm run check`: 통과(단위 828 통과·1 건너뜀, 포맷·ESLint·빌드 통과).
- push·CI: `6272a01` push, CI run `48251268980` **통과**(static, e2e chromium 1/3·2/3·3/3, webkit 모두 success).

## 일괄 확인 목록에 넣을 확인 동작 초안

- 활동 추가에서 시각 10:00, 종료 09:00 → 종료 칸 아래에 "자정을 넘는 일정은 12시간 이내여야 합니다…"가 보이고 `계획 저장`을 눌러도 저장되지 않는다. 시각을 22:00으로 바꾸면 문구가 사라지고 `다음 날로 저장`을 묻는다.
- 기록 탭 `예정 외 활동 기록`에서 22:00~10:01은 막히고 22:00~10:00은 확인 뒤 저장된다.
- 이미 저장된 긴 자정 넘김 활동은 종료 칸을 건드리지 않으면 제목 등 다른 칸을 고쳐 저장할 수 있다.
