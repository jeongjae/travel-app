# travel-app 현재 상태

2026-12-14 · **AI 개편 E1·P1·E2 확인 완료. E3-1·E3-2·E3-2b·E3-2c·P2-1·P2-2·D5-1 병합(확인 대기, 일괄). DB·백업 판 3 — 기존 여행 보존·새 전체 백업 사용자 확인(12/08)**

새 Codex 역할 세션은 먼저 [세션 인계](codex-session-handoff.md)를 읽는다.

## 현재 기준

- 2026-12-30 장소 확장(Jason 승인, 0~3단계) 1단계: 분류 10종, 양식 v1.5(종류·휴무일·예약 열, `장소 안내` 구역), 첫 계획 요청서의 지도 검색어 누락 수정, 장소 작성의 설명 선택화. 실제 챗봇 시험·iPhone 미확인.
- 12/30 장소 확장 2단계: 장소 화면 `일정에 넣기`, 날짜 `+ → 저장한 장소`, 분류별 시각 제안, 식사·카페 빈 자리 채우기, 휴무 요일 경고, 가이드 분류·`일정에 없는 곳` 칩. iPhone 미확인.
- 12/30 장소 확장 3단계: 장소 작성 `AI로 채우기`(Worker `POST /api/place-lookup`, 하루 20회), 참고 링크, 일정 카드 휴무 안내, 장소에서 `예약 기록 넣기`. **Worker 재배포 필요**. 실제 OpenAI 응답·iPhone 미확인.
- 12/30 Jason 지시: 장소 `일정에 연결`은 날짜→기존 활동 선택(없으면 새 활동). 지도 검색어는 해외 영어(한국 한글, 중국 본토 예외는 12/31 폐지). 영어 아닌 기존 검색어는 다시 채우고 옛 값은 둘째 별칭. AI 조회 실패는 원인을 화면에 표시(운영 실패 원인 확인 중).
- 12/31 Jason 지시: 지도 링크는 전부 Google 지도(PR 43의 중국 Apple 지도 분기 제거), 검색어는 중국 본토도 영어. Worker 재배포 대기(AI 검색어 기준). 중국 본토에서는 Google 지도에 VPN·로밍 필요.
- 2026-12-30 지도 검색어: 양식 `## 장소`에 `지도 검색어` 열(v1.4). 새 장소는 가져올 때 `aliases[0]`에 저장되고 동선·길찾기가 사용. 기존 빈 장소는 `AI로 수정하기 → 빈 칸 채우기`. 12/30 Jason 결정: 중국 본토 시간대는 Apple 지도, 빈 검색어는 Worker `POST /api/map-names`(OpenAI 웹 검색, 하루 30회·회당 12곳)가 자동 채움. **Worker 재배포 필요**(PC에서 `wrangler deploy --env production`). 배포 전에는 앱이 조용히 건너뜀.
- [실행계획](development-plan.md) → [범위](product-requirements.md) → [결정](decisions.md). 이전 상세는 [history](history/handoff-2026-11-13-g3-pending.md).
- D 단계: [종료 근거표](d-phase-closeout.md)(G-03~07 모두 "부분"으로 종료, 미검증 목록 유지) · [T-D5 결과](claude-task-d05-result.md) · [검토](claude-task-d05-review.md).
- 배포: Pages = main `e71b448`(12/14 U8, 실행 49256657652 성공, 운영 버전 일치). **Worker 운영 `https://travel-app-ai.jeongjae-kim.workers.dev` 버전 `c5bc2d69…`**(롤백 `b3720c46…`). DAILY_LIMIT 20, preview 끔. 패스키 2개(PC Chrome·iPhone).
- AI 개편: [설계서 v0.6](ai-rework-requirements-design.md)·[양식 규격 v1](plan-format-v1.md). 챗봇이 md 양식을 만들고 앱이 AI 없이 읽는다.
- 열린 항목은 [변경 목록](change-log.md) CL 표. D에서 이월: CL-20·23·25·29·32·36·37·40~45, REG-02, U4 재수행.
- 원본·verified ZIP `d1832280…bbe0`·백업 보존.

## 최근 검증·한계

- 12/29 오늘·일정 화면 편의 개선 1~3차(#38·#39와 3차): 지금·다음, 지난 일정 접기, 확인번호, 머리글 정리, 일정 탭 압축. check 통과, E2E는 CI(클라우드 로컬의 content:507·prep-library:260 실패는 main에도 있음). iPhone 확인 대기.
- 12/29 빈 여행의 [AI 첫 일정 만들기](claude-task-initial-plan-result.md): 브랜치 `claude/first-plan`, check·전체 E2E 429 통과(임시 포트). 병합·배포 전, 실제 챗봇·iPhone 미확인.
- 12/23 시간 자동 조정(순서·길이 변경 시 미리보기 후 적용, `content/retime.ts`): 단위 925 통과, E2E PC/모바일 3묶음 400 통과·실패 3건은 수정/재실행 뒤 해당 파일 통과. WebKit·사용자 확인 대기.
- 12/23 일정↔장소 링크: 카드의 장소 이름 링크·`+ 장소 연결`, 장소 화면의 AI 검색(`udm=50`)·참고 링크·이 장소의 일정. 단위 897·E2E PC/모바일 통과(클라우드, WebKit은 CI). 사용자 확인 대기.
- 12/23 일정↔장소 자동 연결: 제목·설명의 장소 이름이 분명하면 자동 연결, 불확실하면 카드에서 확인. 단위 908·E2E PC/모바일 397 통과(클라우드). 사용자 확인 대기.
- 12/23 일정 화면 버튼 정리(사용자 확정 B안): 카드 `⋯`·하루 머리 `날짜 ⋯`·아래 `+ 추가` 세 곳, 이동 줄은 눌러 수정, 좁은 화면은 아래 시트. 단위·관련 E2E 통과, 전체 E2E는 CI. 사용자 확인 대기.
- CI(11/20 변경): E2E 4작업 동시 실행, 약 7~11분. 문서만 바뀐 push는 실행 없음. main은 Pages 워크플로가 검사 후 배포.
- G3 사용자 확인: iPhone 1시간 만료 재로그인 OK, PC 평소 공간 불변.
- 미검증인 채 종료(사용자 수용): C3 미리보기 수·1회차 거절·작업 상태·이전 버전 조회, 운영 재작성 경로·429, U3·U4 일부, CL-29, CL-32(CPU 미측정).
- T-E1 변환기는 고정 자료 8개 통과. 사용자 확인 G-E1 완료.

## 다음 작업·확인 관문

1. 12/15 iPhone 수정 요청 → [U8 R1·오늘 및 U9](claude-task-u8-r1-u9-result.md) 구현·독립 검토. 작업 브랜치 codex/u8-r1-u9, 140af2e·84c9376. 단위 873·전체 E2E 353 통과, 각각 1·13 건너뜀. main `64ef4e9` 병합·Pages 배포 완료(12/15). 실기기 재확인 대기. U5~U8 전체 확인 미완료.
2. 사용자(미룸): [일괄 확인 목록](batch-check-list.md), 단계 E(복원 훈련, E-2 나머지 3항목).
3. 사용자(이월): U4 대본 v2 재수행 → CL-20. 평소 공간 파리 확인 → REG-02.

- 기존 여행 삭제 금지. pnpm 12.14.0/Node 24.13.1. `pnpm dev`=Vite+Worker(`worker/.dev.vars`, `localhost:5173`), UI 5173, 미리보기 4173, 회귀 `check:deferred`. PC 전체 E2E `pnpm run test:e2e:all`.
