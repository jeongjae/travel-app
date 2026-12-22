import type { PlanVersion, TripDataset } from '../contracts/v2';
import { placeInOrder } from '../plan-update/place-in-order';
import type { ContentRepository } from '../repository';
import { RepositoryError } from '../storage/content-repository';
import { command, errorText } from './ui';

export const FRIENDLY_CONFLICT_MESSAGE = '방금 다른 저장이 있었습니다. 다시 눌러 주세요';

export function isConflictError(err: unknown): boolean {
  if (err instanceof RepositoryError && err.code === 'CONFLICT') {
    return true;
  }
  return err instanceof Error && /^CONFLICT:/.test(err.message);
}

/** 저장 번호 충돌 원문(`CONFLICT: ...`) 대신 사용자 안내 한 줄을 돌려준다. */
export function planErrorText(err: unknown): string {
  return isConflictError(err) ? FRIENDLY_CONFLICT_MESSAGE : errorText(err);
}

function currentPlanOf(dataset: TripDataset): PlanVersion {
  const found = dataset.plans.find((p) => p.planVersionId === dataset.header.currentPlanVersionId);
  if (!found) {
    throw new Error('현재 계획을 찾을 수 없습니다.');
  }
  return found;
}

/**
 * 저장 직전 저장소에서 최신 계획 버전·저장 번호를 다시 읽어 `ChangePlan`을 실행한다.
 * 찰나의 충돌(`CONFLICT`)이 나면 최신 상태로 한 번 자동 재시도하고, 그래도 겹치면 안내 문구로 바꾼다.
 */
export async function runFreshChangePlan(
  repo: ContentRepository,
  tripId: string,
  build: (latest: TripDataset, plan: PlanVersion) => { operations: unknown[]; reason: string } | null,
): Promise<boolean> {
  const attempt = async () => {
    const latest = await repo.get(tripId);
    const plan = currentPlanOf(latest);
    const built = build(latest, plan);
    if (!built || built.operations.length === 0) {
      return false;
    }
    await repo.execute(
      command(
        tripId,
        'ChangePlan',
        { currentPlanVersionId: plan.planVersionId, operations: built.operations, reason: built.reason },
        latest.header.domainRevision,
      ),
    );
    return true;
  };
  try {
    return await attempt();
  } catch (err) {
    if (!isConflictError(err)) {
      throw err;
    }
    try {
      return await attempt();
    } catch (retryErr) {
      if (isConflictError(retryErr)) {
        throw new Error(FRIENDLY_CONFLICT_MESSAGE);
      }
      throw retryErr;
    }
  }
}

/** 직접 수정으로 시각을 바꾼 활동을 같은 날짜 안에서 시간순 자리로 옮기는 연산을 만든다. */
export function reorderEditedActivity(
  item: PlanVersion['items'][number],
  header: TripDataset['header'],
  plan: PlanVersion,
) {
  const dayDate = plan.days.find((d) => d.dayId === item.dayId)?.date ?? '';
  return placeInOrder(
    [
      {
        key: item.activityId,
        kind: 'edit',
        entity: 'activity',
        date: dayDate,
        title: item.title,
        fields: [],
        notes: [],
        operation: { type: 'upsert-item', item },
      },
    ],
    { header, plan },
  ).operations;
}
