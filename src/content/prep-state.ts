import { useState } from 'react';
import { browserStorage, clearDraft, EMPTY_PREP, loadDraft, saveDraft, type PrepState } from '../guide-import/draft';
import { reviewWorkspace } from '../storage/workspace-name';

export type AiFlowStep = 1 | 2 | 3 | 4;

function aiFlowStepKey(search: string) {
  return `travel-app:ai-flow-step:${reviewWorkspace(search) ?? 'normal'}`;
}

/** AI로 계획 만들기 창을 닫았다가 다시 열었을 때 이어갈 단계(1 또는 3). */
export function readAiFlowStep(search: string): 1 | 3 {
  const storage = browserStorage();
  if (!storage) {
    return 1;
  }
  try {
    return storage.getItem(aiFlowStepKey(search)) === '3' ? 3 : 1;
  } catch {
    return 1;
  }
}

export function writeAiFlowStep(search: string, step: 1 | 3): void {
  const storage = browserStorage();
  if (!storage) {
    return;
  }
  try {
    if (step === 3) {
      storage.setItem(aiFlowStepKey(search), '3');
    } else {
      storage.removeItem(aiFlowStepKey(search));
    }
  } catch {
    // 저장소에 쓸 수 없어도 현재 화면 전환은 계속한다.
  }
}

/**
 * 준비 초안(조건·취향 답, 가이드, 고른 상태)의 화면 상태. 바꿀 때마다 이 기기의 localStorage에 저장한다.
 * 저장이 막히면 `saveFailed`로 알리고 메모리 상태로 계속한다.
 */
export function usePrepState() {
  const [loaded] = useState(() => loadDraft(browserStorage()));
  const [prep, setPrepState] = useState<PrepState>(loaded.state);
  const [saveFailed, setSaveFailed] = useState(false);
  const [discardedNotice] = useState(loaded.discarded ?? '');

  function setPrep(next: PrepState) {
    setPrepState(next);
    setSaveFailed(!saveDraft(browserStorage(), next));
  }

  function discard() {
    clearDraft(browserStorage());
    setPrepState(EMPTY_PREP);
    setSaveFailed(false);
  }

  return { prep, setPrep, discard, saveFailed, discardedNotice };
}

/** 붙여넣기 화면용: 저장된 초안을 한 번 읽는다. */
export function readPrepDraft(): PrepState | undefined {
  const loaded = loadDraft(browserStorage());
  return loaded.found ? loaded.state : undefined;
}
