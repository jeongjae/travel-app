import { useEffect, useMemo, useRef } from 'react';
import type { PlanVersion } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { hasOpenDialog } from './browser-back';
import { autoLinkOperations, type NamedPlace } from './place-match';
import { runFreshChangePlan } from './plan-save';

/** 앱이 한 번 자동으로 이은 활동. 사용자가 연결을 지우면 다시 잇지 않는다(기기 설정값). */
const storageKey = (tripId: string) => `travel-app:auto-place-link:${tripId}`;

function readDone(tripId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey(tripId)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function writeDone(tripId: string, done: ReadonlySet<string>) {
  try {
    localStorage.setItem(storageKey(tripId), JSON.stringify([...done]));
  } catch {
    // 저장소를 못 쓰면 다음에 다시 이을 수 있을 뿐이다.
  }
}

/**
 * 일정을 보는 동안, 장소 이름이 분명하게 적힌 활동을 그 장소에 자동으로 잇는다.
 * 창이 열려 있으면 그 창이 잡아 둔 여행 판이 어긋나지 않도록 닫힌 뒤에 한다.
 */
export function useAutoPlaceLink({
  repo,
  tripId,
  plan,
  places,
  enabled,
  onLinked,
}: {
  repo: ContentRepository;
  tripId: string;
  plan: PlanVersion | undefined;
  places: NamedPlace[];
  enabled: boolean;
  onLinked: (count: number) => void;
}) {
  const running = useRef(false);
  const failed = useRef('');
  const placeKey = places.map((place) => `${place.entityId}:${place.payload.name}`).join('|');
  const operations = useMemo(
    () => (enabled && plan ? autoLinkOperations(plan, places, readDone(tripId)) : []),
    // `places`는 렌더마다 새 배열이라 내용 열쇠로 비교한다.
    [enabled, plan, placeKey, tripId],
  );
  // 창이 닫힌 것은 값의 변화로 알 수 없어 화면을 그릴 때마다 확인한다.
  useEffect(() => {
    if (!operations.length || running.current || failed.current === plan?.planVersionId || hasOpenDialog()) {
      return;
    }
    running.current = true;
    const done = readDone(tripId);
    let linked: string[] = [];
    void runFreshChangePlan(repo, tripId, (_latest, latestPlan) => {
      const built = autoLinkOperations(latestPlan, places, done);
      linked = built.map((operation) => operation.item.activityId);
      return { operations: built, reason: `장소 자동 연결: 활동 ${built.length}개` };
    })
      .then((changed) => {
        if (changed) {
          writeDone(tripId, new Set([...done, ...linked]));
          onLinked(linked.length);
        }
      })
      .catch(() => {
        // 실패하면 이 판에서는 다시 시도하지 않는다. 카드의 장소 확인으로 직접 이을 수 있다.
        failed.current = plan?.planVersionId ?? '';
      })
      .finally(() => {
        running.current = false;
      });
  });
}
