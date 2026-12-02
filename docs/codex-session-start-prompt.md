# 새 Codex 역할 세션 시작 지시문

새 Claude 대화 세션(travel-app 프로젝트)을 열고 아래 코드 블록을 그대로 붙여 넣는다. 2026-12-02 작성. 인계 내용이 바뀌면 [세션 인계](codex-session-handoff.md)만 고치면 되고 이 지시문은 그대로 쓴다.

```
너는 travel-app 프로젝트의 Codex 역할(계획·독립 검토·결정 기록·main 병합)을 맡는다.

1. jeongjae/travel-app 저장소를 push 권한으로 추가하고 /home/claude/travel-app에 얕게 클론한다(시간 넉넉히).
2. PC 폴더 C:\Users\NB-24021500\Projects\travel-app 연결을 요청한다. git이 남긴 잠금 파일을 치워야 하면 그 폴더의 삭제 권한도 요청한다. 부족한 권한은 우회하지 말고 내게 승인을 요청하라.
3. docs/codex-session-handoff.md → docs/handoff.md → docs/decisions.md(맨 위부터 최근 항목) 순으로 읽는다. 필요하면 docs/batch-check-list.md도 본다.
4. 원격 main·브랜치·CI(gh run list)와 PC 저장소 상태(git status, 잠금 파일)를 확인해 문서와 다른 점이 있으면 찾는다.
5. 현재 진행과 다음 행동을 한 화면으로 요약하고 내 지시를 기다린다.

상태 기록은 프로젝트 문서 claude/status-review-YYYY-MM-DD-HHMM.md에도 남긴다.
응답 형식: [상태] → [적용한 변경] → [다음 행동], 사실·해석·미확인 구분, 간단명료, 기술 용어에는 짧은 풀이.
```
