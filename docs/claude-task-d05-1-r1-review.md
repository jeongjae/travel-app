# T-D5-1 R1 Codex 검토 — 통과 (2026-12-08)

- 대상: `codex/d05-1-r1` `953d1ea`. [지시서](claude-task-d05-1-r1.md) · [결과](claude-task-d05-1-r1-result.md).
- **판정: 통과.** 사용자 화면 확인은 [일괄 확인 목록](batch-check-list.md)(확인 대기).

| 항목 | Codex 확인 |
|---|---|
| 변경 범위 | `plan-day.ts`(+7), `content-repository.ts`(조건 1곳), `AddDay.tsx`, `ContentApp.tsx`, 시험. 계약·`validate.ts`·`src/transfer`·`worker/`·`.github` 0건 |
| R1 | `blocksPrependDay`(종류가 `actual`·`note`인 기록이 있는가) 하나를 저장소와 화면이 같이 쓴다. 문구도 상수 하나 |
| R2 | `활동 추가`가 지금 보는 `dayId`를 넘기고, 양식은 기존 활동 → 넘겨받은 날짜 → 첫 날짜 순으로 기본값을 정한다. 숙박·이동 양식 변경 없음 |
| 시험 | 단위 +4, E2E +2(desktop·mobile). 기존 기대값 변경은 지시된 2건뿐(차단 문구, 날짜 선택 제거) |
| CI | 48001037694(`0bfa955`) 성공. `953d1ea`는 문서만 |
| 합친 트리(T-M2 포함) | 자동 병합, 포맷·ESLint·빌드 통과, 단위 812 통과(실패 6건은 검토 환경에 `.venv` 파이썬이 없어서 — main도 같음) |

## 남은 것

- **`legacy-state`(옛 자료에서 옮긴 방문·체크 표시)는 앞에 더하기를 막지 않는다.** 지시서 문구대로다. 이 기록이 있는 것은 이행한 43일 여행뿐이다. 막을지는 사용자 결정(Codex 추천: 상태가 `visited`인 것이 있으면 막는다).
- Claude 보고: 시각 순서에 기대는 다른 단언은 찾지 못함(전수 정독은 아님). `tripPrepRecords`는 `recordedAt`만으로 정렬 — 순서를 단언하는 시험은 없음.
- 로컬 전체 E2E는 Claude가 PC에서 끝까지 통과(Codex는 미실행, CI로 확인).
