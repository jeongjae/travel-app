# Antigravity 작업 지시: 애플 HIG 디자인 개선 3차 묶음 (N6·N7·N10·N11)

## 0. 이 지시의 범위
- 저장소 `jeongjae/travel-app`, 기준은 **최신 `origin/main`**, 작업 브랜치는 **`antigravity/design-n3`**.
- 배경: 디자인 점검에서 나온 11건 중 1·2차(N1·N2·N3·N4·N5·N8·N9)는 Claude가 동시에 구현합니다. 이 지시는 3차만 다룹니다.
- **병합·배포하지 않습니다.** 브랜치에 push하고 CI 결과와 결과 문서를 남기면 끝입니다.
- 먼저 `AGENTS.md`를 읽고 따릅니다.

## 1. 파일 범위 (충돌 방지, 꼭 지켜 주세요)
수정 가능:
- `src/content/Guide.tsx` (장소 화면)
- `src/content/ActionMenu.tsx`
- `src/content/ui.tsx`의 `Modal`
- `src/content/AppFeedback.tsx`
- `src/content/Journey.tsx`의 아이콘 부분
- 새 CSS 파일 `src/content/design-n3.css` (기존 규칙을 덮어쓸 때도 여기에 씁니다. `Guide.tsx`나 `Journey.tsx`에서 import)
- `tests/e2e/design-n3.spec.ts`(새 파일), 그리고 이 작업 때문에 깨지는 기존 시험

수정 금지(Claude 작업 중): `ContentApp.tsx`, `journey.css`, `content.css`, `styles.css`, `DayOuting.tsx`, `Recovery.tsx`, `Workflows.tsx`
데이터 경계(수정 금지): `src/contracts`, `src/storage`, `src/transfer`, `src/repository.ts`, `src/plan*`, `worker/`, `.github`

금지 파일을 꼭 바꿔야 하면 바꾸지 말고 결과 문서에 적어 주세요.

## 2. 할 일 (390×844 화면 기준)

### N6. 장소 화면 (`Guide.tsx`)
지금: 링크 3개는 밑줄 글자, 1개는 테두리 버튼. 빈 사진 칸(약 270px)이 본문을 밀어냄. '왜 가는가' 등 본문 구분이 누를 수 있게 안 보임.
바꿀 것:
- 'AI 검색으로 자세히 보기 / 지도 / 길찾기 / 링크 저장·바꾸기'를 같은 모양의 아이콘+글자 버튼 4개 한 줄로. 좁으면 2×2.
- 사진이 없을 때 '+ 장소 사진 넣기'는 높이 44~56px의 낮은 한 줄로.
- 본문 구분은 선택 상태가 보이는 구분 단추(segmented control) 모양으로. 기록/회고 전환과 같은 모양.
수용 기준: 링크 동작·새 탭 동작 그대로, 모든 대상 44px 이상, 390px 가로 넘침 0, 사진이 있는 장소는 지금과 같게.

### N7. 메뉴와 창 (`ActionMenu.tsx`, `Modal`, `AppFeedback.tsx`)
지금: 활동 ⋯는 아래 시트, 기록 +는 뜬 메뉴. 시트에 '취소'가 없음. 불편 메모 창에 '닫기'가 2개.
바꿀 것:
- 뜬 메뉴와 아래 시트의 행 모양(높이 44px 이상, 왼쪽 정렬, 구분선, 글자 크기)을 통일.
- 아래 시트 맨 아래에 '취소' 행 추가.
- 삭제류 항목은 빨간 글자 + 다른 항목과 분리(`danger` 같은 선택 속성 추가. 기존 속성 이름·의미는 바꾸지 않음).
- 불편 메모 창은 아래쪽 중복 '닫기'를 없앰.
- 창 머리의 '닫기' 버튼 이름은 **바꾸지 않습니다**(기존 시험과 안내 문서가 씀).
수용 기준: 메뉴 열기·닫기(바깥 누름, Esc, 브라우저 뒤로)와 초점 이동이 지금과 같음.

### N10. 아이콘 (`Journey.tsx`)
- 하단 탭 5개를 같은 선 굵기의 아이콘으로 맞춤. '더보기'의 점 세 개가 다른 아이콘과 같은 크기·무게로 보이게.
- 선택된 탭은 위쪽 선 대신 강조색 + 굵은(또는 채운) 아이콘. `design-n3.css`에서 덮어씀.
- 새 아이콘 라이브러리를 설치하지 않고 지금처럼 SVG path 사용. 애플 SF Symbols 도형은 복사하지 않음.
- 일정 카드의 📍는 Claude가 처리하니 건드리지 않습니다.
수용 기준: 탭 이름과 `aria-current` 등 접근성 속성 그대로.

### N11. 디자인 토큰 (**Claude의 PR이 main에 병합된 뒤에만 시작**)
- 시작 전에 `git fetch origin main && git merge origin/main`. 병합 전이면 N11은 하지 말고 N6·N7·N10만 끝낸 뒤 결과 문서에 '대기'라고 적습니다.
- 이 단계에서는 모든 CSS 파일을 수정할 수 있습니다.
- `:root`에 글자 5단계, 모서리 3종(8·12·20px, 알약·원형은 별도), 굵기 3종(400·600·700) 변수를 만들고 CSS가 이를 쓰게 합니다.
- 본문은 **15px 유지**(사용자 결정), 입력칸 글자는 16px 이상(iOS 자동 확대 방지), 터치 대상 44px 유지.
- 색, 배치, 문구는 바꾸지 않습니다. 인쇄(내보내기) 화면이 깨지지 않는지 print 에뮬레이션으로 확인합니다.

## 3. 검증
```
pnpm install --frozen-lockfile
pnpm run format:check && pnpm run lint && pnpm run test && pnpm run build
pnpm run test:e2e -- --project=desktop --project=mobile
```
- Windows에서 안 되는 `webkit-iphone`은 push 뒤 CI로 판정합니다.
- 단언을 지우거나 약하게 바꾸거나 시험을 skip 하지 않습니다.
- 밝은·어두운 모드에서 바꾼 화면의 전후 캡처를 `docs/design/design-n3/`에 남깁니다. 체험용·가상 여행만 사용하고 실제 여행 자료는 커밋하지 않습니다.

## 4. 결과 문서
`docs/antigravity-task-design-hig-result.md`에 항목별 한 일, 하지 못한 일, 실행한 명령과 결과(실패 수 포함), 바꾼 파일, 캡처 위치, CI 링크를 적습니다. 직접 해 보지 않은 동작은 '확인 안 함'으로 적습니다.
