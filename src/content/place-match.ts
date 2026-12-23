import type { PlanVersion } from '../contracts/v2';
import { PLACE_MARK } from '../plan-update/cells';

/**
 * 일정 활동의 제목·설명에 적힌 장소 이름을 이미 있는 장소와 맞춘다.
 * 확실한 것은 앱이 바로 연결하고, 여럿이거나 불확실한 것만 사용자에게 묻는다.
 */
type Item = PlanVersion['items'][number];
export type NamedPlace = { entityId: string; payload: { name: string; aliases: string[] } };

export type PlaceMatch<T> = { sure: T } | { candidates: T[] } | undefined;

/** 장소에 머무는 일정이 아니라 이동일 수 있다. 이름이 나와도 바로 잇지 않는다. */
const MOVING = /이동|출발|→|->|✈/;
/** 이름 바로 뒤에 오면 그곳이 이 활동의 장소가 아닐 수 있다. */
const NOT_HERE =
  /^(근처|주변|옆|인근|맞은편|뒤편|에서(출발|이동|도보|차로)|까지|대신|으로이동|로이동)|^.{0,8}(전에|후에|이후|뒤에|방문후|관람후)/;

const squash = (text: string) => text.replace(/\s+/g, '').toLowerCase();

/** 이름, 별칭, 괄호를 뺀 이름과 괄호 안의 이름. 띄어쓰기와 대소문자는 무시한다. */
function keysOf(place: NamedPlace) {
  const names = [place.payload.name, ...place.payload.aliases].flatMap((name) => [
    name,
    name.replace(/[（(][^)）]*[)）]/g, ''),
    ...[...name.matchAll(/[（(]([^)）]*)[)）]/g)].map((match) => match[1]),
  ]);
  return [...new Set(names.map(squash).filter((name) => name.length >= 2))];
}

type Hit<T> = { place: T; start: number; end: number };

/** 글에서 장소 이름을 찾는다. 겹치면 긴 이름이 이긴다(`청두`보다 `청두 판다기지`). */
function find<T extends NamedPlace>(text: string, places: readonly T[]): Hit<T>[] {
  const hay = squash(text);
  const all: Hit<T>[] = [];
  for (const place of places) {
    for (const key of keysOf(place)) {
      for (let at = hay.indexOf(key); at >= 0; at = hay.indexOf(key, at + 1)) {
        all.push({ place, start: at, end: at + key.length });
      }
    }
  }
  const kept: Hit<T>[] = [];
  for (const hit of all.sort((a, b) => b.end - b.start - (a.end - a.start))) {
    // 같은 자리를 다른 장소가 똑같이 차지하면(같은 이름의 장소 둘) 둘 다 후보로 남긴다.
    const covered = kept.some(
      (other) =>
        hit.start < other.end && other.start < hit.end && !(hit.start === other.start && hit.end === other.end),
    );
    if (!covered) {
      kept.push(hit);
    }
  }
  return kept;
}

const unique = <T extends NamedPlace>(hits: Hit<T>[]) => [
  ...new Map(hits.map((h) => [h.place.entityId, h.place])).values(),
];

export function matchPlace<T extends NamedPlace>(item: Item, places: readonly T[]): PlaceMatch<T> {
  const marked = PLACE_MARK.exec(item.summary.trim());
  if (marked) {
    // 가져온 글의 장소 칸이 남은 것. 이름이 똑같은 장소 하나만 확실하다.
    const same = places.filter((place) => keysOf(place).includes(squash(marked[1])));
    if (same.length) {
      return same.length === 1 ? { sure: same[0] } : { candidates: same };
    }
  }
  const inTitle = find(item.title, places);
  const details = [marked ? marked[2] : item.summary, item.executionNote, item.reservationText, item.menuText]
    .filter(Boolean)
    .join(' / ');
  const inDetails = find(details, places);
  const titled = unique(inTitle);
  const candidates = unique([...inTitle, ...inDetails]);
  if (!candidates.length) {
    return undefined;
  }
  const moving = MOVING.test(`${item.category} ${item.title}`);
  if (!moving && titled.length === 1 && !NOT_HERE.test(squash(item.title).slice(inTitle[0].end))) {
    return { sure: titled[0] };
  }
  if (!moving && !titled.length && candidates.length === 1) {
    const hay = squash(details);
    if (inDetails.some((hit) => !NOT_HERE.test(hay.slice(hit.end)))) {
      return { sure: candidates[0] };
    }
  }
  return { candidates };
}

/** 연결이 없는 활동 중 확실한 것을 잇는 `upsert-item` 연산. `skip`의 활동은 건드리지 않는다. */
export function autoLinkOperations(plan: PlanVersion, places: readonly NamedPlace[], skip: ReadonlySet<string>) {
  return plan.items.flatMap((item) => {
    if (item.placeLinks.length || skip.has(item.activityId)) {
      return [];
    }
    const match = matchPlace(item, places);
    if (!match || !('sure' in match)) {
      return [];
    }
    const next: Item = { ...item, placeLinks: [{ placeId: match.sure.entityId, relation: 'visit' }] };
    const marked = PLACE_MARK.exec(item.summary.trim());
    if (marked && keysOf(match.sure).includes(squash(marked[1]))) {
      next.summary = (marked[2] ?? '').trim();
    }
    return [{ type: 'upsert-item' as const, item: next }];
  });
}
