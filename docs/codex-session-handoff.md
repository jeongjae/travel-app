# Codex 역할 세션 인계 · 2026-12-02

Codex 역할(계획·독립 검토·결정 기록·main 병합)을 이어받는 세션이 읽는 문서다. 11/18 인계([history](history/codex-session-handoff-2026-11-18.md))를 대체한다. 현재 상태는 [handoff.md](handoff.md), 결정은 [decisions.md](decisions.md) 맨 위부터 읽는다. 새 세션을 여는 지시문은 [시작 지시문](codex-session-start-prompt.md).

## 1. 역할

- **Codex 역할 세션(Claude 대화 세션)**: 지시서 작성, Claude Code 결과 독립 검토(`docs/claude-task-<id>-review.md`), 결정 기록, handoff 관리, **main 병합·push·CI/Pages 확인·PC 원격 참조 갱신**. git 명령은 이 세션이 직접 한다(사용자에게 push를 넘기지 않는다).
- **Claude Code(사용자 PC, Sonnet)**: 구현·시험·캡처·결과 문서, `codex/<id>` 브랜치 push. main에는 병합하지 않는다.
- **사용자(Jason)**: 결정, Claude Code에 전달 문구 붙이기, 화면·실기기 확인. 보고를 이 대화에 붙여 넣는다.
- 앱 결함은 Codex가 고치지 않고 수정 지시(R)로 돌린다. 문서는 직접 고친다.
- 확인 상태 `검토 준비 / 확인 대기 / 수정 요청 / 확인 완료`. 제안·가정·Codex가 정한 세부를 사용자 합의로 적지 않는다(지시서·결정 기록에 "Codex가 정했다"를 밝힌다).
- 권한이 모자라면 우회하거나 멈추지 말고 바로 사용자 승인을 요청한다(사용자 지시 11/09).
- 응답: `[상태] → [적용한 변경] → [다음 행동]`, 사실·해석·미확인 구분, 간단명료, 기술 용어에 짧은 풀이, Claude Code 전달 문구는 코드 블록. 결정이 필요하면 추천안을 먼저 두고 묻는다.

## 2. 한 사이클

1. 범위가 크면 범위안·설계서를 먼저 써서 사용자 승인(예: [E3-2b 목록안](e3-2-direct-entry-proposal.md), [P2 설계 §10](p2-design.md)). 승인 뒤 지시서를 main에 push → 전달 문구 제공. Claude는 `git show origin/main:docs/<지시서>`로 읽게 한다.
2. 보고를 받으면 **Claude 보고를 기다리지 말고 CI·브랜치를 직접 본다**: `git fetch -q --depth=20 origin refs/heads/X:refs/remotes/origin/X` → `git log`·`git diff --stat` → 데이터 경계(`src/contracts`·`src/storage`·`src/transfer`·`src/repository.ts`)·`worker/`·`.github` 변경 여부 → `gh run list --branch X`/`gh run view <id> --json jobs` → 위험한 diff 정독 → 결과 문서의 "지시서 밖 판단"을 하나씩 판정.
3. 검토 문서 작성(통과/조건부). 조건부면 지시서 끝에 "추가 지시 R…"을 덧붙여 push.
4. 통과: `git checkout -B main origin/main` → `git merge --no-ff origin/X` → 결정·handoff·[일괄 확인 목록](batch-check-list.md) 갱신 → push → Pages 실행을 30초 간격으로 확인(약 8~10분) → PC `git fetch` 후 잠금 정리.
5. 프로젝트 문서 `claude/status-review-YYYY-MM-DD-HHMM.md`(사실/해석/미확인/다음 행동)와 지시서 사본 `claude/claude-task-…-YYYY-MM-DD.md`를 남긴다.

## 3. 환경과 함정

| 항목 | 내용 |
|---|---|
| 세션 시작 | `add_repo jeongjae/travel-app`(push) → `git clone --depth 1 … /home/claude/travel-app`(시간 넉넉히) → `register_repo_root`. PC 폴더 `C:\Users\NB-24021500\Projects\travel-app` 연결 요청(`device_bash` 경로 `$HOME/mnt/travel-app`) |
| 얕은 클론 | 병합 전 `git fetch --depth=20` 이상으로 main·브랜치를 함께 받는다(병합 기준 커밋이 있어야 함). `--unshallow` 쓰지 않음 |
| 커밋 | `-c user.name="Jason-jeongjae" -c user.email="jeongjae.kim@bankwareglobal.com"`, 메시지 끝에 세션 attribution 두 줄. push는 `git -c push.negotiate=true push origin HEAD:main` |
| PC git | `git fetch`가 `.git/objects/maintenance.lock`·`tmp_obj_*`를 남긴다(삭제 권한 없음). **세션마다 `device_request_delete_permission`으로 폴더 삭제 권한을 받아** `rm`/`find … -mmin +1 -delete`로 정리. 실행 중인 git이 없는지(`pgrep -a git`) 먼저 본다. 작업 트리·체크아웃 브랜치는 건드리지 않는다 |
| 접근 불가 | `github.io`(배포 화면). 배포는 워크플로 성공까지만 확인하고 그렇게 적는다 |
| CI | 브랜치 `travel-app checks`(static·chromium 1~3·webkit), main은 `Publish travel-app to GitHub Pages`(같은 검사 + build·deploy). **문서만 바뀐 push는 브랜치 CI 실행 없음**. 같은 브랜치 새 push는 앞 실행을 취소 |
| 자동 시험의 한계 | iPhone Safari 실기기 화면은 Playwright로 재현되지 않는다 — 사용자 확인이 기준. Claude PC의 WebKit은 IndexedDB 오류로 못 돌 때가 있다(CI webkit은 돈다) |
| 문서 | LF. 파이썬으로 고치고 `assert`로 치환을 확인. `docs`는 Prettier 검사 대상 아님. `handoff.md`는 50줄·2,500자(`wc -lm`) |
| 금지 | 실제 여행 데이터·백업·비밀값 커밋, 기존 여행 삭제, PC 평소 공간 DB 조작·"Clear site data", 사용자 승인 없는 공개 배포 범위 변경 |

## 4. 현재 진행 (12/02 13:40)

| 항목 | 상태 | 다음 |
|---|---|---|
| AI 개편 E1·P1·E2 | 확인 완료(11/17~20) | — |
| E3-1, E3-2(장소 내용 수정), P2-1(준비 자료 파일), E4 정리 | 병합·배포. **사용자 확인 대기(일괄)** | 일괄 확인 |
| **E3-2b 직접 입력 보완**(D1 활동 칸·D2 날짜 제목·도시·D3 여행 이름·D4 CL-45·R0 ⋯ 메뉴 위로 열기) | 통과·병합 `84ac2b0`, 배포 12/01([검토](claude-task-e03-2b-review.md)). 확인 대기. 카드는 설명·식사·예약 안내를 이미 보여 주고 종류만 안 보인다(12/02 코드 확인) | 일괄 확인. [T-E3-2c](claude-task-e03-2c-activity-display.md) |
| **P2-2 준비 자료 DB 저장**(보관함·여행의 준비 기록, **DB·백업 판 3**) | a·b·c 통과([a](claude-task-p02-2a-review.md)·[b·c](claude-task-p02-2bc-review.md)) → 사용자 병합 조건(판 2 전체 백업을 다른 매체에 보관, 12/01 18:15 "백업 완료") 충족 → 병합 `8fbdb94`, 배포 성공(run 46614773931). **되돌릴 수 없음** | 사용자 **E-2** |
| 단계 E | 11/24 미룸. E-1 중 "다른 매체 보관"만 완료(12/01), 빈 공간 복원 훈련 미실행. 판 3 뒤 기존 여행 보존·새 전체 백업은 사용자 확인(12/08). E-2 나머지 3항목·G4 미판정 | 사용자 |
| 실사용 점검 | 미룸(11/24). G-01·G-03~07 재판정 근거 | 사용자 |
| 이월 | U4 재수행(CL-20)·REG-02, CL-49(패키지 판)·CL-50(복원 안내, 처리됨·확인 대기) 등 | [change-log](change-log.md) |
| Claude Code | T-B1 0·1·R1 병합(12/09, [R1 검토](claude-task-b01-r1-review.md)). 진행 중인 지시 없음 | CL-09 접음, CL-11·날짜 빼기는 미룸 |
| **UI 개선계획** | 사용자 지시 12/09 16:53. 질문 4건 답 대기 → `docs/ui-improvement-plan.md` 작성 → 승인 | 승인 전 Claude 지시서 없음 |

다음 개발(사용자 결정 12/02 14:58): 실행계획서 0절 개정(완료, v1.25) → T-E3-2c → T-D5-1(D5 범위 승인 12/02 15:40, 더하기만 지시 — 빼기는 검증 규칙과 부딪혀 결정 대기). 남은 후보(미결정): CL-13·CL-09·CL-11. 사용자는 E-2·일괄 확인을 나중으로 미뤘다(12/02).

## 5. 최근 판단과 교훈

- E3-2b·P2-2는 사용자 "모두 추천대로"(11/27 13:33)로 범위 확정. 세부(연산 `update-day`, 표 `prep_library`·`trip_prep_records`, 새 활동 기본 종류 `기타`, 준비 기록 체크 기본 켬)는 Codex가 정했다.
- ① **지시서 착오를 의심한다**: "AI 결과 붙여넣기 → 새 여행"은 `ImportNewTrip`이 아니라 `CreateTrip`이었다(Claude가 바로잡음). 경로는 코드로 확인하고 쓴다. ② 시험이 새로 깨지면 기존 결함이 드러난 것인지 본다(⋯ 메뉴가 하단 탭 줄 밑에서 열림 → 메뉴 쪽을 고침). ③ Claude 보고가 늦게 올 수 있다 — CI가 끝나면 먼저 검토하고, 뒤늦은 보고에는 이미 처리한 것을 알린다. ④ 되돌릴 수 없는 배포(DB 판 올림)는 사용자 병합 조건을 세우고 충족 보고를 받은 뒤에만 병합한다. ⑤ 기존 시험 기대값 변경은 "지시가 직접 요구한 것"(화면 칸 목록, 표 개수)만 수용하고 이유를 남긴다.
