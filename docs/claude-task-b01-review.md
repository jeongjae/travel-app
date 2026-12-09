# T-B1 Codex 검토 — 0·1 통과, 2·3 멈춤 확인 (2026-12-09)

- 대상: `codex/b01-direct-edit-bundle` `8bd57e2`(main `ae5640d` 기준). [지시서](claude-task-b01-direct-edit-bundle.md) · [결과](claude-task-b01-result.md).
- **판정: 항목 0·1 통과 → main 병합. 항목 2·3은 멈춤이 맞다**(Claude가 지시대로 커밋하지 않음). 사용자 화면 확인은 [일괄 확인 목록](batch-check-list.md)(확인 대기).

## 0·1 — Codex가 직접 확인한 것

| 항목 | 결과 |
|---|---|
| 변경 범위 | `plan-day.ts`, `end-time.ts`(신규), `field-rules.ts`, `Field.tsx`, `ContentApp.tsx`, 시험. `src/contracts`·`src/storage`·`src/transfer`·`worker/`·`.github` 0건 |
| 0 옛 방문 표시 | `blocksPrependDay`가 `legacy-state`의 `visited`만 더 막는다. 다른 상태만 있으면 허용. 문구 그대로 |
| 1 종료 시각 | 활동 양식의 종료 규칙을 `end-time.ts`로 옮겨 두 양식이 같이 쓴다(활동 양식의 동작은 그대로). `actualPayload`: 손대지 않으면 원래 종료 보존, 비우면 삭제, 값이면 교체 |
| 시험 | 단위 827 중 검토 환경 통과 821(실패 6건은 `.venv` 파이썬이 없어서 — main도 같음), 해당 시험 파일 32건 통과. 포맷·ESLint·빌드 통과 |
| CI | 48027611034(`1a12e9e`) 전 작업 성공. `8bd57e2`는 문서만 |

## 2·3 — 멈춤 사유(Codex 코드 확인)

- **2 CL-09**: `src/plan/manual-stays.ts`의 `stayRange`가 입실·퇴실 시간대가 서로 다르면 "날짜 대응이 모호"하다며 문제를 돌려주고, 계획 저장(`content-repository.ts`의 `upsert-stay`)이 이를 `INVALID_INPUT`으로 거부한다. 화면만 고쳐서는 저장되지 않는다.
- **3 CL-11**: 기존 가이드의 섹션은 `EditContentSection`(이미 있는 섹션 하나의 내용만)으로만 바뀌고, `UpdateContent`는 `sections`가 달라지면 거부한다(`src/storage/content-update.ts`, C-03 저장 안전 규칙). 섹션 추가·삭제·순서 변경을 저장할 명령이 없다.
- **Codex의 지시서 오류**: 12/08 지시서는 "세 항목 모두 지금 스키마에 칸이 있어 계약·검증 불변으로 가능"이라고 전제했다. 스키마만 보고 저장 규칙(`manual-stays.ts`, `content-update.ts`)을 확인하지 않은 Codex의 잘못이다. Claude의 멈춤과 보고가 정확했다.

## 남은 것

- 종료 시각은 기록 목록·타임라인·회고에 보이지 않는다(정정 창에서만 보임) — 지시대로 보고만.
- 자정 넘김 12시간 상한은 활동·기록 양식 어디에도 없다(AI 제안 검사와 표 붙여넣기에만 있음) — 사용자 결정 필요.
- 정정에서 시작 날짜를 바꾸면 기록 묶음 전체가 새 날짜 아래로 옮겨지고 원문은 접기 안에만 남는다 — 보고만.
- 로컬 전체 E2E는 묶음 3 도중 메모리 부족으로 중단(12/03에 이어 두 번째). CI로 대신 확인.
