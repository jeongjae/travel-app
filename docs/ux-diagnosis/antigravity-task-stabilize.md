# Antigravity 작업 지시서 — 시험 안정화·진단 마무리 정리

2026-12-23 · v1 · 작성: Claude(계획·검토) · 구현: Antigravity · 검토: Claude · 분량: 약 하루

진단 목록의 고침은 거의 끝났고 G7 재진단에서 새 문제는 없었다. 이번 하루는 **제품 화면을 바꾸지 않고** 시험과 기록을 정리한다.

## 1. 작업 규칙(반드시)

- 작업 브랜치 **`antigravity/stabilize-docs`**, 시작점은 최신 `origin/main`.
- 병합·배포·PR 생성은 하지 않는다. push까지만.
- **`src/`는 고치지 않는다.** 원인이 제품 코드에 있으면 고치지 말고 결과 문서에 재현 순서와 원인, 고칠 안을 적는다.
- 진행 중인 사진 첨부 작업과 겹치지 않게 `tests/e2e/record-photo.spec.ts`, `tests/record-photo.test.ts`, `tests/contracts-v2.test.ts`는 건드리지 않는다.
- 시험을 건너뛰기(`skip`)·격리하거나 단언을 약하게 바꾸지 않는다. 대기 시간만 늘려 덮지 않는다.
- 실제 여행 자료는 열지 않는다. 배포본에 접속하지 않는다.
- 같은 오류를 2번 시도해도 못 풀면 그 항목은 조사 내용만 남기고 넘어간다.

## 2. 할 일 (순서대로, 항목마다 커밋)

### 2-1. 가끔 실패하는 시험의 원인 찾기

후보: `tests/e2e/ui-u3.spec.ts:108`(저장 번호 충돌 `CONFLICT`), `guides.spec.ts` desktop 1건 타임아웃(U23·U24 결과 보고), `ai-v2.spec.ts:194` mobile 타임아웃(U27 결과 보고). 각각 `--repeat-each=20`으로 재현율을 재고, 원인이 시험 쪽이면 고친다(고치기 전·후 재현율 기록). 제품 쪽 경합이면 재현 순서를 남긴다.

### 2-2. 이 환경에서만 실패하는 백업 복원 화면 시험 조사

`content.spec.ts:243`, `authoring.spec.ts:176`, `field-records.spec.ts:322`, `retrospective.spec.ts:287`, `u4-sapporo.spec.ts` S6, `prep-library.spec.ts:86`은 Claude의 클라우드 환경에서 main도 실패하지만 CI에서는 통과한다. Antigravity 환경에서도 재현되는지 확인하고, 되면 원인(파일 저장·OPFS·브라우저 판 차이 등)을 적는다. 재현되지 않으면 "재현 안 됨"과 사용한 브라우저 판을 적는다.

### 2-3. 진단 기록 정리

- `docs/ux-diagnosis/README.md` 누적 목록의 `미정` 상태를 실제 상태(고침 PR 번호 / 남음 / 제외)로 갱신한다. main의 코드·커밋을 근거로 확인한 것만 `고침`으로 적는다.
- 문서는 작업 브랜치에서 고친다(진단 브랜치의 내용을 가져와서).

### 2-4. Jason용 iPhone 확인 목록 한 장

12/17 이후 병합된 화면 변경(PR #4~#13)을 iPhone Chrome에서 확인할 항목으로 `docs/ux-diagnosis/iphone-checklist.md`에 15개 이내로 정리한다. 한 줄에 화면 → 할 일 → 정상 모습. 쉬운 말로 쓴다.

## 3. 검사와 보고

- 마지막에 `pnpm run check`, 빌드 뒤 `pnpm run test:e2e:all`.
- 결과 문서 `docs/antigravity-task-stabilize-result.md`: 항목별 결과·근거·남긴 것.
- 보고(짧게): 브랜치·커밋 해시, 기준 main, 재현율 표, 전체 E2E 결과.
