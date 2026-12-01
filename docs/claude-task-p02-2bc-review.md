# T-P2-2b·c 검토 (Codex, 2026-12-01)

- 대상: `codex/p02-2-prep-db` `5c2e85f`(merge `f3e1e17`, b `9bbe5b9`, c `2e4dba8`, 시험·문서 `5c2e85f`). CI run 46602260756 성공(static·chromium 1~3·webkit).
- 판정: **통과**. P2-2(a·b·c) 전체가 main 병합 준비됨 — **남은 것은 사용자 병합 조건(현재 형식 전체 백업을 다른 매체에 보관)뿐**. 사용자 확인 상태: 확인 대기.

| 본 것 | 결과 |
|---|---|
| 경계 | b·c에서 `src/contracts`·`src/storage`·`src/transfer`·`src/repository.ts` 변경 0건(`947b16f` 대비 차이는 main merge로 들어온 T-E3-2b뿐). `worker/`·`.github` 0건 |
| 새 여행 기록 | `PlanPaste`가 초안에 내용이 있을 때만 체크(기본 켬)를 보이고, 켜면 `CreateTrip`에 `prepRecord`. 끄거나 초안이 없으면 이전과 같다 |
| CL-50 | 복원 화면 문구 변경 + 여행 없이 보관함만 있으면 이유와 "새 빈 공간 열기" 안내 — **처리됨(화면 확인 대기)** |
| 판 올림 시험(d) | chromium desktop E2E: 판 2 표를 실제 브라우저 IndexedDB에 넣고 앱을 열어 보존·보관함 저장·백업 확인 |
| 시험 | check 804, 새 단위 4·E2E(desktop·mobile). 로컬 `test:e2e:all` 1건 실패는 실행 도중 CSS를 고친 탓이라는 설명 — CI 전체 통과로 확인 |

## 지시서 밖 판단 — 판정

1. `ActionMenu` Esc에서 `preventDefault()`(대화상자 안 메뉴의 Esc가 대화상자까지 닫던 문제) — **수용**. 대화상자 밖 메뉴 동작은 같다.
2. 390px에서 보관함 줄 `⋯` 패널이 왼쪽 밖으로 나가던 것 CSS로 고침 — **수용**.
3. CL-50 안내 — 수용(위).
4. 더보기에 "이 여행의 준비 자료" 1항목 — 지시대로.
5. 보관함 목록 최근 수정 순 — 지시대로.

## 남은 것

- 결과 문서의 CI 칸이 자리표시(`CI_RESULT`)로 남음 — 병합 때 Codex가 run 번호로 채운다.
- iPhone 실기기, 사용자 실제 DB 판 2→3 올림, 실제 여행 백업 판 3 왕복 — 병합·배포 뒤 단계 E E-2와 함께.
