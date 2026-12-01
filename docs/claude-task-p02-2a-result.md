# T-P2-2a 결과 — 준비 자료 DB 저장: 저장 계약·DB 판 3·백업 판 3 (화면 없음)

- 브랜치 `codex/p02-2-prep-db`(origin/main `c2ea672` 기준). 지시서: [claude-task-p02-2a-storage.md](claude-task-p02-2a-storage.md). **main 미병합.**
- 상태: 구현 / 자동 검사 통과(아래) / Codex 검토 전 / 사용자 확인 대상 화면 없음. 병합 조건(현재 형식 전체 백업을 다른 매체에 보관)은 그대로 남음.

## 판 번호

| 대상 | 전 | 후 |
|---|---|---|
| Dexie DB | 2 | **3** (`prep_library`, `trip_prep_records` 추가만, 업그레이드 함수 없음) |
| 전체 백업 매니페스트 | 2 | **3** (판 2·3 모두 읽음) |
| 이행 패키지 매니페스트 | 2 | **2 그대로** |
| 명령 `commandVersion` | 2 | 2 그대로(선택 칸 추가) |
| 작업공간 `dbContractVersion` | 2 | 2 그대로 |

## 바뀐 파일

| 파일 | 내용 |
|---|---|
| `src/contracts/v2/prep.ts`(새) | `prepLibraryEntrySchema`, `tripPrepRecordSchema`(+입력형 `tripPrepRecordInputSchema`), 취향 8칸·답 전체·고른 것·가이드 원문 스키마. 한도: 가이드 200,000자·3,000줄, 고른 것 200개(가이드 항목 상한과 같음) |
| `src/contracts/v2/exchange.ts` | `coreCollections`(기존 15) / `exchangeCollections`(+`trip_prep_records`) / `spaceCollections`(`prep_library`) / `archiveCollections`. 백업 `version 2\|3`, 패키지 `version 2`. `requiredCollections`·`allowedCollections`(판별 허용 표). `ImportNewTrip`·`CreateTrip` 입력에 선택 칸 `prepRecord` |
| `src/storage/schema.ts`, `src/repository.ts` | `storesV3 = { ...storesV2, prep_library, trip_prep_records }`, `this.version(3).stores(storesV3)` |
| `src/storage/prep-library.ts`(새) | 보관함 저장·덮어쓰기·이름 바꾸기·삭제(각 1 트랜잭션, 판 비교 → `CONFLICT`), 한 건·목록(목적지·이름·updatedAt·항목 수·고른 것 수), 준비 기록 읽기/같은 트랜잭션 쓰기 |
| `src/storage/content-repository.ts` | 위 함수를 `ContentRepository` 메서드로 노출. `execute` 트랜잭션 표를 `storesV3`로. `ImportNewTrip`/`CreateTrip`의 `prepRecord`와 패키지에 담겨 온 기록을 여행 저장과 같은 트랜잭션에 저장. `prepareImport`에 선택 인자 `prepRecords` |
| `src/transfer/backup.ts` | 판 3 매니페스트로 쓰기, 두 표 검사(계약·중복 키·`spaceId` 금지·여행 참조), 지문은 새 표가 비면 넣지 않음(판 2 자료 지문 불변) |
| `src/transfer/package.ts` | 필수 표를 판별로 확인. 패키지는 준비 기록이 **있을 때만** 파일 추가, `readPackage`가 `prepRecords` 반환 |
| `src/storage/recovery.ts` | 백업 기준 고정 트랜잭션에서 `prep_library`도 읽음, 복원 준비·활성화·정리에 두 표 포함, **보관함이 있는 공간은 빈 공간으로 보지 않음** |
| `src/content/ContentApp.tsx` | 패키지 가져오기에서 `p.prepRecords`를 `prepareImport`로 넘기는 인자 1개(화면 변화 없음) |
| `tests/prep-storage.test.ts`(새), `tests/content-repository.test.ts`(1줄) | 아래 |

`worker/`·`.github` 변경 0건. 화면 변경 0건.

## 지시서와 다르게/더 판단한 점 (Codex 확인 필요)

1. **`CreateTrip`에도 `prepRecord`를 더했다.** 코드 확인 결과 "AI 결과 붙여넣기 → 새 여행"(`PlanPaste.tsx:230`)은 `ImportNewTrip`이 아니라 `CreateTrip`을 쓴다. `ImportNewTrip`은 원천 패키지 가져오기 경로다. 지시대로 `ImportNewTrip`에 넣고, 같은 선택 칸·같은 원자성 규칙을 `CreateTrip`에도 넣었다. T-P2-2c는 `CreateTrip` 쪽을 쓰게 될 것이다.
2. **기존 시험 1줄 수정**: `tests/content-repository.test.ts`의 `db.tables` 개수 21 → 23. 지시서가 요구한 표 2개 추가의 직접 결과이며 기대 자료값은 아니다. 기존 백업·복원·이행 시험(`recovery`·`transfer`·`exchange-limits`·`reimport*` 등)은 수정 없이 통과.
3. **여행 삭제·비활성화**: v2 저장소에는 여행 삭제·비활성화 명령이 없다(`DeactivateContent`는 콘텐츠 단위). 그래서 준비 기록 삭제 경로도 없다. 복원 작업 정리(`discardTransfer`)는 그 공간의 두 표 행도 지운다.
4. **복원 빈 공간 조건에 보관함 포함**: 복원은 새 공간으로 바꾸므로, 여행은 없고 보관함만 있는 공간에 복원하면 보관함이 보이지 않게 된다. 그래서 이 경우 복원을 거부한다(시험 있음).
5. **패키지 판은 올리지 않았다.** 준비 기록 파일은 기록이 있을 때만 넣으므로 기록 없는 패키지는 이전과 같은 파일 목록이다. 다만 **기록이 든 패키지는 이전 앱이 읽지 못한다**(모르는 collection으로 거부). 지금 앱 안에 "여행 1건 보내기" 기능은 없고 `buildPackage`는 시험·스크립트에서만 쓴다. 판을 올릴지 Codex가 정한다.
6. 재가져오기(`ApplyReimport`)는 패키지의 준비 기록을 쓰지 않는다(여행이 이미 있음).
7. 계약 선택지 목록은 화면 모듈(`?raw` 문서를 끌어옴)을 계약에 넣지 않으려고 `prep.ts`에 다시 적고, 같은지 시험한다. 보관함 `destination`은 빈 글 불가(색인 키), 준비 기록 `destination`은 빈 글 허용.
8. 보관함 오류는 `PrepStoreError`(`CONFLICT`/`NOT_FOUND`/`NOT_READY`, 메시지 형식은 `RepositoryError`와 같은 `코드: 설명`).

## 시험

| 검사 | 결과 |
|---|---|
| 새 단위 `tests/prep-storage.test.ts` | 21건 통과 — A 계약 허용·거부 5 / B 판 2 DB(가져온 여행 2건+기록·영수증·첨부)를 판 3으로 열어 모든 표 행 동일 1 / C 보관함 CRUD·오래된 판 거부·잘못된 입력·같은 목적지 여러 건·목록 3 / C2 원자성(기록 있음·없음, 기록 검증 실패→여행 없음, 기록 저장 실패→여행·영수증·순번 없음, 여행 실패→기록 없음, `CreateTrip`) 5 / D 판 3 왕복·판 2 읽기·복원, 변조·판 불일치·누락·잘못된 행 9종 거부, 보관함 있는 공간 복원 거부 4 / D4 패키지 파일 목록·가져오기 저장·거부 3 |
| `pnpm run check` | 통과(789 통과·1 건너뜀, 포맷·lint·빌드 포함) |
| `pnpm run test:e2e:all` | 통과 — 4묶음 99·89·93·4건(합 285 통과·7 건너뜀·실패 0) |
| CI | 통과 — run 46591747158(`1357637`): static·chromium 1~3·webkit 모두 success |

## 미확인

- 실제 브라우저(사용자 PC·iPhone)에서 판 2 → 3 업그레이드. 시험은 `fake-indexeddb`.
- 실제 여행 자료 백업으로의 판 3 왕복(병합 조건의 백업 보관 뒤 사용자 확인 대상).
