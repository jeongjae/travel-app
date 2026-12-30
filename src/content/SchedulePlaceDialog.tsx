import { useState } from 'react';
import type { ContentRevision, PlanVersion, TripDataset } from '../contracts/v2';
import { categoryOf, PLACE_KIND_LABEL, splitPlaceSummary } from '../plan-update';
import type { ContentRepository } from '../repository';
import { closedWarning } from './closed-days';
import { formatLongDate } from './date-format';
import { endIsBeforeStart, endTimeSpec } from './end-time';
import { planErrorText, reorderEditedActivity, runFreshChangePlan } from './plan-save';
import { confirmedZone } from './quick-time';
import { ACTIVITY_CATEGORY_OF, suggestSlot } from './schedule-place';
import { planTimeLabel } from './today-view';
import { ErrorText, Modal } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;

const NEW_ACTIVITY = '__new__';

/**
 * 저장한 장소를 고른 날짜의 활동에 연결한다. 맞는 활동이 없을 때만 새 활동을 만든다. 장소 화면에서는 `place`가 정해져 있고,
 * 일정 화면에서는 `dayId`의 지역에 있는 아직 안 넣은 곳부터 보여 준다.
 */
export function SchedulePlaceDialog({
  repo,
  header,
  plan,
  places,
  place,
  dayId,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  plan: PlanVersion;
  places: Place[];
  place?: Place;
  dayId?: string;
  onClose: () => void;
  onSaved: (dayId: string, message: string) => void;
}) {
  const days = plan.days.toSorted((a, b) => a.ordinal - b.ordinal);
  const scheduled = new Set(plan.items.flatMap((item) => item.placeLinks.map((link) => link.placeId)));
  const inRegion = (candidate: Place, regionIds: readonly string[]) =>
    candidate.payload.regionIds.some((id) => regionIds.includes(id));
  const startDay =
    days.find((day) => day.dayId === dayId) ?? days.find((day) => place && inRegion(place, day.regionIds)) ?? days[0];
  const rank = (candidate: Place) =>
    (scheduled.has(candidate.entityId) ? 2 : 0) + (inRegion(candidate, startDay?.regionIds ?? []) ? 0 : 1);
  const choices = places.toSorted((a, b) => rank(a) - rank(b) || a.payload.name.localeCompare(b.payload.name, 'ko'));
  const itemsOf = (id: string) => plan.items.filter((item) => item.dayId === id);
  const slotFor = (target: Place | undefined, id: string) =>
    suggestSlot(categoryOf(target?.payload.placeKind), itemsOf(id));

  const dayItems = (id: string) => itemsOf(id).toSorted((a, b) => a.order - b.order);
  const linkable = (target: Place | undefined, id: string) =>
    dayItems(id).filter((item) => !item.placeLinks.some((link) => link.placeId === target?.entityId));
  // 분류가 같거나 제목에 장소 이름이 있는 빈 활동만 미리 고른다. 그 밖에는 사용자가 고른다.
  const defaultActivity = (target: Place | undefined, id: string) => {
    const items = linkable(target, id);
    if (items.length === 0) {
      return NEW_ACTIVITY;
    }
    const empty = items.filter((item) => item.placeLinks.length === 0);
    const category = ACTIVITY_CATEGORY_OF[categoryOf(target?.payload.placeKind)];
    const match =
      empty.find((item) => target && item.title.includes(target.payload.name)) ??
      (category === '식사' || category === '휴식' ? empty.find((item) => item.category === category) : undefined);
    return match?.activityId ?? '';
  };

  const [placeId, setPlaceId] = useState(place?.entityId ?? choices[0]?.entityId ?? '');
  const [selectedDay, setSelectedDay] = useState(startDay?.dayId ?? '');
  const chosen = place ?? choices.find((candidate) => candidate.entityId === placeId);
  const [activity, setActivity] = useState(() => defaultActivity(chosen, startDay?.dayId ?? ''));
  const [slot, setSlot] = useState(() => slotFor(chosen, startDay?.dayId ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const date = days.find((day) => day.dayId === selectedDay)?.date ?? '';
  const warning = chosen ? closedWarning(splitPlaceSummary(chosen.payload.summary).closed, date) : undefined;
  const nameOf = (id: string) => places.find((candidate) => candidate.entityId === id)?.payload.name;
  const current = itemsOf(selectedDay).find((item) => item.activityId === activity);
  const replaced = current?.placeLinks[0] ? nameOf(current.placeLinks[0].placeId) : undefined;

  function choose(target: Place | undefined, id: string) {
    setActivity(defaultActivity(target, id));
    setSlot(slotFor(target, id));
  }

  async function linkActivity(target: Place, activityId: string) {
    await runFreshChangePlan(repo, header.tripId, (_latest, latestPlan) => {
      const item = latestPlan.items.find((candidate) => candidate.activityId === activityId);
      if (!item) {
        throw new Error('그사이 일정이 바뀌었습니다. 창을 닫고 다시 여세요.');
      }
      const next: PlanVersion['items'][number] = {
        ...item,
        planVersionId: latestPlan.planVersionId,
        placeLinks: [
          { placeId: target.entityId, relation: 'visit' },
          ...item.placeLinks.filter((link) => link.placeId !== target.entityId),
        ],
      };
      return { operations: [{ type: 'upsert-item', item: next }], reason: `장소 연결: ${target.payload.name}` };
    });
    onSaved(selectedDay, `‘${target.payload.name}’을(를) 일정에 연결했습니다.`);
  }

  async function addActivity(target: Place) {
    const zone = confirmedZone(header);
    const start = {
      precision: 'local' as const,
      date,
      localTime: slot.start,
      ...(zone ? { timeZone: zone, timeZoneStatus: 'confirmed' as const } : { timeZoneStatus: 'unknown' as const }),
    };
    const end = endTimeSpec(start, slot.end, date, endIsBeforeStart(slot.start, slot.end));
    const activityId = crypto.randomUUID();
    await runFreshChangePlan(repo, header.tripId, (latest, latestPlan) => {
      const sameDay = latestPlan.items.filter((item) => item.dayId === selectedDay);
      const next: PlanVersion['items'][number] = {
        tripId: header.tripId,
        planVersionId: latestPlan.planVersionId,
        activityId,
        dayId: selectedDay,
        order: Math.max(-1, ...sameDay.map((item) => item.order)) + 1,
        title: target.payload.name,
        category: ACTIVITY_CATEGORY_OF[categoryOf(target.payload.placeKind)],
        time: { start, ...(end ? { end } : {}) },
        summary: '',
        optional: false,
        placeLinks: [{ placeId: target.entityId, relation: 'visit' }],
        bookingIds: [],
        taskRefs: [],
        executionMarkers: [],
        sourceFlags: [],
      };
      return {
        operations: reorderEditedActivity(next, latest.header, latestPlan),
        reason: `장소를 일정에 넣기: ${target.payload.name}`,
      };
    });
    onSaved(
      selectedDay,
      `‘${target.payload.name}’을(를) ${formatLongDate(date)} ${slot.start}에 새 활동으로 넣었습니다.`,
    );
  }

  async function save() {
    if (!chosen || !activity) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (activity === NEW_ACTIVITY) {
        await addActivity(chosen);
      } else {
        await linkActivity(chosen, activity);
      }
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="일정에 연결" onClose={onClose}>
      {days.length === 0 || !chosen ? (
        <p>{days.length === 0 ? '여행에 날짜가 없습니다.' : '저장한 장소가 없습니다. 가이드에서 먼저 추가하세요.'}</p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) {
              void save();
            }
          }}
        >
          {place ? (
            <p>
              <strong>{place.payload.name}</strong>
            </p>
          ) : (
            <label>
              장소
              <select
                value={placeId}
                onChange={(event) => {
                  setPlaceId(event.target.value);
                  choose(
                    choices.find((candidate) => candidate.entityId === event.target.value),
                    selectedDay,
                  );
                }}
              >
                {choices.map((candidate) => (
                  <option key={candidate.entityId} value={candidate.entityId}>
                    {candidate.payload.name} · {PLACE_KIND_LABEL[categoryOf(candidate.payload.placeKind)]}
                    {scheduled.has(candidate.entityId) ? ' · 일정에 있음' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            날짜
            <select
              value={selectedDay}
              onChange={(event) => {
                setSelectedDay(event.target.value);
                choose(chosen, event.target.value);
              }}
            >
              {days.map((day, index) => (
                <option key={day.dayId} value={day.dayId}>
                  {index + 1}일차 · {formatLongDate(day.date)}
                </option>
              ))}
            </select>
          </label>
          <label>
            연결할 활동
            <select required value={activity} onChange={(event) => setActivity(event.target.value)}>
              <option value="" disabled>
                활동을 고르세요
              </option>
              {linkable(chosen, selectedDay).map((item) => {
                const linked = item.placeLinks[0] ? nameOf(item.placeLinks[0].placeId) : undefined;
                return (
                  <option key={item.activityId} value={item.activityId}>
                    {[planTimeLabel(item.time), item.title].filter(Boolean).join(' ')}
                    {linked ? ` (연결: ${linked})` : ''}
                  </option>
                );
              })}
              <option value={NEW_ACTIVITY}>새 활동 만들어 연결</option>
            </select>
          </label>
          {replaced ? <p className="muted">지금 연결된 ‘{replaced}’ 대신 이 장소를 대표로 보여 줍니다.</p> : null}
          {activity === NEW_ACTIVITY ? (
            <>
              <label>
                시작 시각
                <input
                  type="time"
                  required
                  value={slot.start}
                  onChange={(event) => setSlot({ ...slot, start: event.target.value })}
                />
              </label>
              <label>
                종료 시각
                <input
                  type="time"
                  value={slot.end}
                  onChange={(event) => setSlot({ ...slot, end: event.target.value })}
                />
              </label>
              {slot.free ? null : <p className="notice">그날 빈 시간이 없어 겹칠 수 있습니다.</p>}
            </>
          ) : null}
          {warning ? (
            <p className="notice" role="alert">
              {warning}
            </p>
          ) : null}
          <ErrorText error={error} />
          <button className="primary" disabled={busy || !activity}>
            연결
          </button>
        </form>
      )}
    </Modal>
  );
}
