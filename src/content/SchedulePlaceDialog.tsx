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
import { ErrorText, Modal } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;

/**
 * 저장한 장소를 일정에 넣는다. 장소 화면에서는 `place`가 정해져 있고,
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

  const [placeId, setPlaceId] = useState(place?.entityId ?? choices[0]?.entityId ?? '');
  const [selectedDay, setSelectedDay] = useState(startDay?.dayId ?? '');
  const chosen = place ?? choices.find((candidate) => candidate.entityId === placeId);
  const [slot, setSlot] = useState(() => slotFor(chosen, startDay?.dayId ?? ''));
  const [fillId, setFillId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const date = days.find((day) => day.dayId === selectedDay)?.date ?? '';
  const kind = categoryOf(chosen?.payload.placeKind);
  // '점심'처럼 장소 없이 잡아 둔 식사·카페 자리는 새로 만들지 않고 채울 수 있다.
  const openSlots =
    kind === 'food' || kind === 'cafe'
      ? itemsOf(selectedDay)
          .filter((item) => item.placeLinks.length === 0 && item.category === ACTIVITY_CATEGORY_OF[kind])
          .toSorted((a, b) => a.order - b.order)
      : [];
  const filled = openSlots.find((item) => item.activityId === fillId);
  const warning = chosen ? closedWarning(splitPlaceSummary(chosen.payload.summary).closed, date) : undefined;

  async function fillSlot(target: Place, activityId: string) {
    await runFreshChangePlan(repo, header.tripId, (_latest, latestPlan) => {
      const current = latestPlan.items.find((item) => item.activityId === activityId);
      if (!current || current.placeLinks.length > 0) {
        throw new Error('그사이 일정이 바뀌었습니다. 창을 닫고 다시 여세요.');
      }
      const next: PlanVersion['items'][number] = {
        ...current,
        planVersionId: latestPlan.planVersionId,
        title: `${current.title} · ${target.payload.name}`,
        placeLinks: [{ placeId: target.entityId, relation: 'visit' }],
      };
      return { operations: [{ type: 'upsert-item', item: next }], reason: `장소 연결: ${target.payload.name}` };
    });
    onSaved(selectedDay, `‘${target.payload.name}’을(를) 잡아 둔 일정에 연결했습니다.`);
  }

  async function save() {
    if (!chosen) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (filled) {
        await fillSlot(chosen, filled.activityId);
        return;
      }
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
          title: chosen.payload.name,
          category: ACTIVITY_CATEGORY_OF[categoryOf(chosen.payload.placeKind)],
          time: { start, ...(end ? { end } : {}) },
          summary: '',
          optional: false,
          placeLinks: [{ placeId: chosen.entityId, relation: 'visit' }],
          bookingIds: [],
          taskRefs: [],
          executionMarkers: [],
          sourceFlags: [],
        };
        return {
          operations: reorderEditedActivity(next, latest.header, latestPlan),
          reason: `장소를 일정에 넣기: ${chosen.payload.name}`,
        };
      });
      onSaved(selectedDay, `‘${chosen.payload.name}’을(를) ${formatLongDate(date)} ${slot.start}에 넣었습니다.`);
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="일정에 넣기" onClose={onClose}>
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
                  setSlot(
                    slotFor(
                      choices.find((candidate) => candidate.entityId === event.target.value),
                      selectedDay,
                    ),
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
                setSlot(slotFor(chosen, event.target.value));
              }}
            >
              {days.map((day, index) => (
                <option key={day.dayId} value={day.dayId}>
                  {index + 1}일차 · {formatLongDate(day.date)}
                </option>
              ))}
            </select>
          </label>
          {openSlots.length > 0 ? (
            <label>
              넣는 방법
              <select value={filled ? fillId : ''} onChange={(event) => setFillId(event.target.value)}>
                <option value="">새 일정으로 넣기</option>
                {openSlots.map((item) => (
                  <option key={item.activityId} value={item.activityId}>
                    ‘{item.title}’ 자리 채우기
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {filled ? null : (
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
          )}
          {warning ? (
            <p className="notice" role="alert">
              {warning}
            </p>
          ) : null}
          <ErrorText error={error} />
          <button className="primary" disabled={busy}>
            일정에 넣기
          </button>
        </form>
      )}
    </Modal>
  );
}
