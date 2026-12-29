/**
 * 질문 작성 중 닫았다가 다시 열어도 이어 쓰도록 이 기기(localStorage)에만 남기는 초안.
 * 앱 DB와 백업에는 들어가지 않는다. 저장이 막히면 화면 안에서만 유지한다.
 */
import { browserStorage } from '../guide-import/draft';
import type { PlanDetails } from '../plan-import/first-plan';
import type { TravelAnswers } from '../plan-import/travel-brief';
import { reviewWorkspace } from '../storage/workspace-name';

export type FirstPlanDraft = {
  answers: TravelAnswers;
  details: PlanDetails;
  step: 1 | 3;
};

/** 새 여행 만들기 흐름의 추가 질문이 쓰는 이름. */
export const NEW_TRIP_DRAFT = 'new';

function draftKey(scope: string) {
  return `travel-app:first-plan:${reviewWorkspace(location.search) ?? 'normal'}:${scope}`;
}

export function readPlanDraft(scope: string): Partial<FirstPlanDraft> {
  try {
    const stored = browserStorage()?.getItem(draftKey(scope));
    const value: unknown = stored ? JSON.parse(stored) : undefined;
    return value && typeof value === 'object' ? (value as Partial<FirstPlanDraft>) : {};
  } catch {
    return {};
  }
}

export function writePlanDraft(scope: string, draft: Partial<FirstPlanDraft>): void {
  try {
    browserStorage()?.setItem(draftKey(scope), JSON.stringify(draft));
  } catch {
    // 저장소에 쓸 수 없어도 작성은 계속한다.
  }
}

export function clearPlanDraft(scope: string): void {
  try {
    browserStorage()?.removeItem(draftKey(scope));
  } catch {
    // 지우지 못해도 화면 흐름은 막지 않는다.
  }
}
