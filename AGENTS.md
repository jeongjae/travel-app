# travel-app 협업 지침

- 한국어로 간결하게 설명한다. 원래 프로젝트 지침은 `PROJECT_INSTRUCTIONS.md`, 첫 인계 배경은 `SESSION_HANDOFF.md`에 있다.
- 현재 상태는 `docs/handoff.md`에서 확인한 뒤 `docs/development-plan.md` → `docs/product-requirements.md` → `docs/decisions.md` 순서로 실행계획·범위·결정을 읽는다. 제안·가정을 사용자 합의로 기록하지 않는다.
- 현재 작업공간은 `jeongjae/travel-app`의 로컬 저장소다. `trave-app`은 최초 메시지의 오타로 확인됐다. SP-FR-guidebook은 별도 읽기 참고 원본이다.
- 명시적 요청 없이 worktree 생성·공개 배포를 하지 않는다. 실제 여행 데이터·백업·예약·비밀값을 커밋하지 않는다.
- 사용자 지시(2026-10-23): 작업을 검토 가능한 단위로 나누어 로컬 커밋 후 GitHub에 push한다. 결정·계획 문서와 기능 구현을 구분하고, 기능 단위는 관련 검증을 통과한 뒤 올린다. 각 보고에 커밋·push 결과를 남긴다. 이 지시는 앱 공개 배포나 실제 여행 데이터 공개의 승인이 아니다.
- 사용자 지시(2026-10-27): Codex는 개발계획·작업 지시와 결과 독립 검증을 맡고, 앱 구현은 Claude에게 맡긴다. 현재 Claude Sonnet 설정에 맞춰 작업을 나눈다. Codex가 앱 결함을 발견하면 수정 지시를 작성해 Claude에게 돌린다. 계획·검증 문서는 Codex가 관리하며 Claude 자체 검사·Codex 검토·사용자 확인을 구분한다.
- 사용자 자원 배분 지시(2026-10-27): Codex의 계획·검증 토큰 사용을 최소화하고 Claude Sonnet이 필요한 상세 조사·구현·전체 검사·증거 정리를 최대한 자율 수행한다. Codex는 짧은 요약·증거 색인·변경 diff의 위험 부분부터 읽고 필요한 독립 검사만 실행한다. Sonnet은 세부 단계마다 확인을 요구하지 않고 위임 범위를 끝까지 처리한다. 저장/보존·보안·충돌 등 핵심 판정 책임과 사용자 확인 관문은 유지한다. 정확한 구독별 한도를 검증한 것으로 기록하지 않는다.
- 계획 버전·실제 기록·변경안은 분리한다. 저장 명령은 `src/repository.ts`의 트랜잭션과 검증을 거치고 오래된 revision을 덮어쓰지 않는다.
- AI 컨텍스트/JSON 교환만 구현된 상태를 자동 AI 실행 완료로 보고하지 않는다. 사용자 확정: 개인용·모바일 우선, 오프라인 일정 조회·현장 기록·백업, 앱 내부 OpenAI API 실행, 모든 변경안 확인 후 적용. 2026-10-25 사용자 요청으로 프런트엔드는 GitHub Pages에 공개했다. AI 서버의 호스팅·인증·공개 범위는 미정이다.
- 패키지 관리자는 pnpm이며 package.json의 packageManager 버전과 pnpm-lock.yaml을 따른다. 프로젝트 내부 의존성, `.cache/`의 캐시·테스트 브라우저를 사용한다. 개발 5173, 프로덕션 미리보기 4173을 쓴다.
- 의미 있는 변경 후 `pnpm run check`, UI/저장 흐름 변경 후 빌드와 `pnpm run test:e2e:all`(PC 전체 E2E, CI와 같은 4묶음을 순서대로)을 실행한다. 중단되면 `pnpm run test:e2e:all --from=N`으로 이어 돌리고, 일부 실행은 전체 통과로 보고하지 않는다. 검증 결과와 미검증 외부 연동을 `docs/handoff.md`에 구분한다.
- 이전 세션의 동작 중인 서버·로컬 데이터·권한이 그대로 있다고 가정하지 않는다. `git status`와 실제 프로세스를 먼저 확인한다.

## Agent Behavioral Guidelines: Token & Resource Guardrails

Codex·Antigravity·OpenClaw 등 이 저장소의 모든 에이전트 세션에 적용한다. 이 문서의 다른 지침과 충돌하면 다른 지침(필수 검증·보고 항목 포함)을 우선한다.

### 1. Tool Call Restraints

- **No Wildcard Scans:** Do not execute broad directory listings (`ls -R`, `find .`) or open-ended searches. Use specific paths.
- **Selective Diffs:** When checking git history, run `git diff --stat` first. Inspect individual file diffs only when necessary.
- **Fail-Fast Loop:** If an error is not resolved within 2 attempts, STOP immediately. Do not generate repetitive trial-and-error commands. State the exact bottleneck in 2 sentences and request user intervention.

### 2. Terminal Output Handling

- Never allow commands to print unbounded stdout/stderr into the session buffer.
- Always truncate large command outputs:
  - Good: `cat error.log | grep -i "error" | head -n 30`
  - Bad: `cat error.log`
- Suppress progress bars and spinners in package managers and build tools.

### 3. Output Format

- Deliver outputs strictly in concise Markdown.
- Structure responses as: `[Status] -> [Applied Edits] -> [Next Action]`.
- Max response length: Under 150 words unless writing implementation code.

## I-7 · 사람이 유지보수할 수 있는 코드

- 직접 관리하는 소스의 압축 작성을 금지한다. 여러 문장·분기·함수·JSX를 한 줄에 몰아넣지 않는다. 의미 있는 이름과 읽을 수 있는 제어 흐름을 사용한다. 빌드 생성물·외부 라이브러리는 이 규칙의 대상에서 제외한다.
- Prettier를 필수 포매터로 사용하고 `printWidth: 120`으로 맞춘다. 줄바꿈할 수 없는 URL·문자열·JSX 본문 등은 예외로 구분하며, 예외나 ignore를 압축 코드 유지 수단으로 쓰지 않는다. `pnpm run check`에 연결된 포맷 검사와 ESLint(중괄호 필수·한 줄 다중 문장 금지)로 재발을 검사한다. 로컬·CI가 같은 명령을 사용한다.
- Prettier 포맷, ESLint 자동 수정, 구조 리팩터링은 별도 변경·커밋으로 분리한다. 포맷 변경에 기능 변경을 섞지 않는다. Phase 0에서 대표 소스의 전후 비교와 실제 코드를 사용자가 확인한 뒤 후속 단계에 진입한다.

## 단계별 사용자 확인

- 2026-10-23 사용자 후속 지시: 남은 구현은 배치별 확인을 기다리지 않고 이어가며 테스트·사용자 화면 확인은 후속 일괄 단계로 모은다. 미검증 작업도 작업 단위별 커밋·push하되 `구현 / 변환 중 검사 / 테스트 미실행 / 사용자 미확인`을 구분한다. 기존 완료 기록은 유지하고 새 단계를 검증·확인 완료로 표시하지 않는다. 공개 배포·실기기 접속·유료 API 호출의 미결정 범위를 자동 승인으로 해석하지 않는다.
- 각 단계는 자동 검사와 함께 사용자가 직접 볼 수 있는 실제 산출물을 완료 조건으로 둔다. 단계 보고서에 산출물 위치·확인 동작·검사 결과·미검증 항목·사용자 확인 상태를 기록한다.
- 사용자 확인 상태는 `검토 준비 / 확인 대기 / 수정 요청 / 확인 완료`로 구분한다. 보고서 작성·테스트 통과·사용자 무응답을 확인 완료로 간주하지 않는다. 다음 단계는 해당 산출물에 대한 사용자 확인 후 진행한다. Phase 1은 PC 브라우저의 실제 표본 화면 확인이 필수다.
- 개발 단계 산출물 확인과 앱 안의 여행 변경안 적용 승인은 별개다. 어느 쪽도 다른 쪽의 승인을 대신하지 않는다.

## I-3 · 현재 상태 handoff 1쪽

- `docs/handoff.md`에는 현재 상태·최근 검증·다음 작업과 확인 관문·실행 명령만 남긴다. 1쪽의 운영 기준은 제목·공백 포함 50줄 및 2,500자 이내다. 긴 한 줄이나 과도한 표로 제한을 우회하지 않는다.
- 갱신할 때 현재 요약을 교체하고 과거의 ‘최신’ 절을 계속 앞에 쌓지 않는다. 과거 기록은 `docs/history/`, 단계별 상세·판단 근거는 해당 보고서에 보존하고 handoff에서는 링크한다.
