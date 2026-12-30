import { useRef, useState } from 'react';
import type { ContentRevision, PlanVersion, TripDataset } from '../contracts/v2';
import { buildPlaceContent, placeKindOf } from '../plan-update';
import type { ContentRepository } from '../repository';
import { planTimeLabel } from './today-view';
import { matchPlace } from './place-match';
import { planErrorText, runFreshChangePlan } from './plan-save';
import { command, ErrorText, Modal } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;
type Item = PlanVersion['items'][number];

const NEW_PLACE = 'new';

/** 일정 활동 하나를 장소에 연결한다. 기존 장소를 고르거나, 이름만 적어 새 장소를 만들어 바로 연결한다. */
export function PlaceLinkDialog({
  repo,
  header,
  item,
  places,
  regions,
  dayRegionId,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  item: Item;
  places: Place[];
  regions: Region[];
  /** 그날의 지역. 새 장소를 이 지역에 넣는다. */
  dayRegionId?: string;
  onClose: () => void;
  onSaved: (placeName: string) => void;
}) {
  const match = matchPlace(item, places);
  const suggested = match ? ('sure' in match ? [match.sure] : match.candidates) : [];
  const [placeId, setPlaceId] = useState(suggested[0]?.entityId ?? NEW_PLACE),
    [name, setName] = useState(item.title),
    [mapName, setMapName] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  /** 장소는 만들었는데 연결이 실패한 경우, 다시 눌러도 장소를 두 번 만들지 않는다. */
  const created = useRef<{ entityId: string; name: string }>(undefined);
  // 일정 글에 이름이 나온 장소를 목록 맨 앞에 둔다.
  const sorted = [
    ...suggested,
    ...places
      .filter((place) => !suggested.includes(place))
      .toSorted((a, b) => a.payload.name.localeCompare(b.payload.name, 'ko')),
  ];

  async function createPlace() {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('장소 이름을 입력하세요.');
    }
    if (created.current?.name === trimmed) {
      return created.current;
    }
    const same = places.find((place) => place.payload.name.trim() === trimmed);
    if (same) {
      return { entityId: same.entityId, name: trimmed };
    }
    const latest = (await repo.list()).find((row) => row.tripId === header.tripId);
    if (!latest) {
      throw new Error('여행을 찾을 수 없습니다.');
    }
    const region = regions.find((candidate) => candidate.entityId === dayRegionId);
    const content = buildPlaceContent(
      header.tripId,
      {
        name: trimmed,
        kind: placeKindOf(item.category),
        mapName: mapName.trim(),
        region: region?.payload.name ?? '',
        description: '',
        hours: '',
        link: '',
        usedBy: 1,
        fromTable: false,
        warnings: [],
      },
      regions.map((candidate) => ({ entityId: candidate.entityId, name: candidate.payload.name })),
    );
    await repo.execute(
      command(header.tripId, 'CreateContentBatch', { create: [content], updateOwners: [] }, latest.domainRevision),
    );
    created.current = { entityId: content.entityId, name: trimmed };
    return created.current;
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const target =
        placeId === NEW_PLACE
          ? await createPlace()
          : { entityId: placeId, name: places.find((place) => place.entityId === placeId)?.payload.name ?? '' };
      await runFreshChangePlan(repo, header.tripId, (_latest, plan) => {
        const current = plan.items.find((candidate) => candidate.activityId === item.activityId);
        if (!current) {
          throw new Error('그사이 일정이 바뀌었습니다. 창을 닫고 다시 여세요.');
        }
        const next: Item = {
          ...current,
          planVersionId: plan.planVersionId,
          placeLinks: [
            { placeId: target.entityId, relation: 'visit' },
            ...current.placeLinks.filter((link) => link.placeId !== target.entityId),
          ],
        };
        return { operations: [{ type: 'upsert-item', item: next }], reason: `장소 연결: ${target.name}` };
      });
      onSaved(target.name);
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="장소 연결" onClose={onClose}>
      <form
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) {
            void save();
          }
        }}
      >
        <p className="muted">
          {planTimeLabel(item.time)} · {item.title}
        </p>
        <label>
          연결할 장소
          <select value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
            <option value={NEW_PLACE}>새 장소 만들기</option>
            {sorted.map((place) => (
              <option key={place.entityId} value={place.entityId}>
                {place.payload.name}
              </option>
            ))}
          </select>
        </label>
        {placeId === NEW_PLACE ? (
          <>
            <label>
              새 장소 이름
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label>
              지도 검색어 (선택 · 해외는 영어)
              <input value={mapName} onChange={(event) => setMapName(event.target.value)} />
            </label>
          </>
        ) : null}
        <ErrorText error={error} />
        <button className="primary" disabled={busy}>
          장소 연결
        </button>
      </form>
    </Modal>
  );
}

/** 장소 화면에서 그 장소가 들어 있는 일정으로 돌아가는 목록. */
export function PlaceSchedule({
  plan,
  placeId,
  onOpenDay,
}: {
  plan: PlanVersion;
  placeId: string;
  onOpenDay: (dayId: string) => void;
}) {
  const rows = plan.days
    .toSorted((a, b) => a.ordinal - b.ordinal)
    .flatMap((day, index) =>
      plan.items
        .filter((item) => item.dayId === day.dayId && item.placeLinks.some((link) => link.placeId === placeId))
        .toSorted((a, b) => a.order - b.order)
        .map((item) => ({ day, dayNumber: index + 1, item })),
    );
  if (!rows.length) {
    return null;
  }
  return (
    <section className="place-schedule" aria-label="이 장소의 일정">
      <h3>이 장소의 일정</h3>
      <ul>
        {rows.map(({ day, dayNumber, item }) => (
          <li key={item.activityId}>
            <button type="button" onClick={() => onOpenDay(day.dayId)}>
              {dayNumber}일차 · {planTimeLabel(item.time)} · {item.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
