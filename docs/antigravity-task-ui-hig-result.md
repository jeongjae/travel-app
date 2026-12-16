# UI HIG 개선 결과 보고 (`antigravity/ui-hig`)

## 1. 단계별 커밋

- U11 `2d122b3`: 100svh·16px 입력·overflow-x clip·표/줄바꿈
- U12 `8a08c5c`: 고급 메뉴·문구 정리·체험용 바로 열기·3.5초 토스트
- U16 `a768b92`: 방문 기록 기본값(현재 시각·활동명)·여행 중 백업 알림
- U13 `a678b48`: 오늘/일정 분리·일정 안 하루·ActionMenu·현지 시간대·기록 세그먼트
- U14 `f5327d3`: 준비 탭 통합(44px 할 일·예약·회화·AI 자료)·지도 제외
- U15 `594ee0c`: 새 여행 2선택·AI 4단계(3단계 재진입)·보조 도구 접기
- U9 `67741bb`: 가이드 검색 상단·`+` 메뉴·방문/일정 부제·원천 `자세히`
- U17 `9c7394c`: rem·Apple 동적 글자(13px 이상)·다크 토큰·통일 날짜/24시 표기
- E2E·CI 보정 `d8b36a0`·`0b61732`·`ccdb2ff`: 이동된 UI 경로 반영·UTC/비동기 대기 보정

## 2. 변경 파일과 경계 확인

- UI·스타일(`src/` 32개): `styles.css`, `content.css`, `journey.css`와 `src/content/*.tsx|ts`(신규 `date-format.ts`·`display-names.ts`·`last-backup.ts`·`prep-state.ts`·`quick-time.ts`)
- 시험·캡처: 신규 `tests/e2e/ui-hig-*.spec.ts` 8개, 전후 캡처 `docs/design/u-hig/`(전·후 PC 1440×900·모바일 390×844·다크 모드)
- 데이터 경계(`contracts`·`storage`·`transfer`·`repository.ts`·`plan*`·`worker`·`.github`): 변경 없음(`git diff` 0줄)

## 3. 검증 및 CI 결과 (`ccdb2ff`)

- `pnpm run check`: Prettier·ESLint 0건, Vitest `72 passed | 1 skipped` (`873 passed | 1 skipped`), `tsc --noEmit`·`vite build` 통과
- 로컬 `pnpm run test:e2e:all`: 4묶음 전부 통과 (`chromium 1/3` 133/2, `2/3` 124/14, `3/3` 110/13, `webkit` 4/0 → 총 371 통과·0 실패·0 불안정·29 건너뜀)
- GitHub Actions CI(run `49732238948`, 7m43s): `static`·`chromium 1/3`·`2/3`·`3/3`·`webkit` 전 작업 통과

## 4. 경로를 고친 기존 E2E (48개: helper·fixture 3개 + 스펙 45개)

- 공통 helper: `helpers/nav.ts`, `helpers/trip.ts`, `fixtures/guide-fact-isolation.ts`
- 스펙(기대 건수·보존·연결 불변): `action-menu`, `add-day`, `ai-cross-origin`, `ai-d02-worker`, `ai-d03-recovery`, `ai-d05-passkeys`, `ai-v2`, `authoring`, `c06-integration`, `c07-sapporo`, `content`, `dialog-heading`, `dialog-heading-webkit`, `direct-entry`, `field-records`, `guide-facts`, `guide-select`, `guides`, `notes`, `offline-authoring`, `plan-brief`, `plan-paste`, `plan-places`, `plan-reimport`, `plan-update`, `prep-file`, `prep-library`, `request-helpers`, `restore-ux`, `retrospective`, `return-move-days`, `stays-legs`, `u4-sapporo`, `ui-c14`, `ui-c15`, `ui-u1`~`ui-u8`, `ui-u8-r1`, `ui-u9`

## 5. 지시서 밖 판단과 미구현(경계 제한)

- 지시서 밖 판단: `.toast-notice` `pointer-events: none`(하단 버튼 가림 방지), 입력칸 `max(16px, 1rem)`(동적 확대와 iOS 자동 확대 방지 공존), `ui-hig-u16` `Asia/Seoul` 고정 및 `ui-u9`/`dialog-heading` 비동기 반영 대기 보강
- 넣지 못한 항목: G4 되돌리기 토스트(delete/void 명령 필요), M3 날짜 변경(`UpdateTripMetadata` 기간 불변), S7 목적지 칸(`tripHeaderSchema` strictObject 미포함), R1 `+ 할 일`(배치 생성 kind 제한)

## 6. 사용자 iPhone Chrome 확인 목록

- 입력칸을 누른 뒤 상하좌우 스크롤 흔들림 없음 / 일정 → 날짜 → 뒤로 / 방문 기록 한 번 저장 / 준비 화면 할 일 체크 / AI 요청서 복사 → 앱 복귀 시 3단계 / 다크 모드 / 백업하기
