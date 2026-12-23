import { displayMemo } from './memo-display';
import { RecordPhotos } from './RecordPhotos';
import { canHavePhotos } from './record-photo-rules';
import type { ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ContentRepository } from '../repository';
import type { PlanVersion, RevisionRef, TripDataset } from '../contracts/v2';
import {
  UNKNOWN_DATE,
  buildRetrospective,
  pairRetrospectiveActivities,
  retrospectiveDateLabel,
  retrospectiveDates,
  type ActualEntry,
  planVersionLabel,
  type ItemBadge,
  type PlanColumn,
  type ReasonView,
} from './retro-rules';
import { HelpNote, timeLabel } from './ui';
import { formatChipDate, formatLongDate } from './date-format';
import { formatCurrencyTotals, formatExpenseCost, summarizeExpenses } from './expense-summary';
import './expense.css';
import { planTimeLabel, recordTimeLabel, legModeLabel } from './today-view';

const outcomeLabel = { visited: '방문', skipped: '건너뜀', unplanned: '예정 외 활동' } as const;

function hasLinkedPlace(trip: TripDataset, record: ActualEntry['latest']): boolean {
  if (record.payload.placeRef?.entityId) {
    return true;
  }
  if (record.payload.planVersionId && record.payload.activityId) {
    const linked = trip.plans.find((p) => p.planVersionId === record.payload.planVersionId);
    return Boolean(linked?.items.find((item) => item.activityId === record.payload.activityId)?.placeLinks[0]?.placeId);
  }
  return false;
}

/** 과거 계획 선택지. 같은 분·같은 이유로 저장한 버전이 겹치면 몇 번째 저장인지 붙여 구별한다. */
function pastPlanOptions(trip: TripDataset, currentPlanVersionId: string) {
  const options = trip.plans
    .toSorted((a, b) => b.number - a.number)
    .filter((p) => p.planVersionId !== currentPlanVersionId)
    .map((plan) => ({ plan, label: planVersionLabel(plan, { current: false }) }));
  const counts = new Map<string, number>();
  for (const { label } of options) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return options.map(({ plan, label }) => ({
    plan,
    label: (counts.get(label) ?? 0) > 1 ? `${label} · ${plan.number}번째 저장` : label,
  }));
}

function planLabelOf(trip: TripDataset, planVersionId: string | undefined): string {
  if (!planVersionId) {
    return '저장소에 없는 계획 버전';
  }
  const found = trip.plans.find((p) => p.planVersionId === planVersionId);
  if (!found) {
    return '저장소에 없는 계획 버전';
  }
  return planVersionLabel(found, { current: found.planVersionId === trip.header.currentPlanVersionId });
}

/**
 * 날짜별 회고(읽기 전용). 날짜와 비교할 계획 버전만 고르며 어떤 것도 저장하지 않는다.
 * 선택은 부모가 들고 있어 당시 내용을 열었다 돌아와도 같은 날짜·버전으로 복귀한다.
 */
export function Retrospective({
  repo,
  trip,
  date,
  planVersionId,
  onDate,
  onPlanVersion,
  onOpenPlace,
  onOpenPlanPlace,
  onOpenEvidence,
}: {
  repo: ContentRepository;
  trip: TripDataset;
  date: string;
  planVersionId: string;
  onDate: (date: string) => void;
  onPlanVersion: (planVersionId: string) => void;
  onOpenPlace: (record: ActualEntry['latest']) => void;
  onOpenPlanPlace: (placeId: string, contextRefs: RevisionRef[]) => void;
  onOpenEvidence: (ref: RevisionRef) => void;
}) {
  const { dates, hasUnknown } = retrospectiveDates(trip);
  const view = buildRetrospective(trip, date, planVersionId || undefined);
  const selected = view.columns.find((c) => c.planVersionId === view.selectedPlanVersionId);
  const pairing = pairRetrospectiveActivities(selected, view.entries);
  const firstDate = trip.header.startDate;
  const expenses = summarizeExpenses(trip.records);
  const dayExpenses = expenses.byDate.get(date) ?? [];
  return (
    <section aria-label="날짜별 회고" className="retro">
      <h2>날짜별 회고</h2>
      <p>
        <span className="review-badge">보기 전용</span>
      </p>
      <div className="version-controls">
        <label>
          회고 날짜
          <select aria-label="회고 날짜" value={date} onChange={(e) => onDate(e.target.value)}>
            {dates.map((d) => (
              <option key={d} value={d}>
                {retrospectiveDateLabel(d, firstDate)}
              </option>
            ))}
            {hasUnknown || date === UNKNOWN_DATE ? <option value={UNKNOWN_DATE}>날짜 미상 기록</option> : null}
          </select>
        </label>
        {!view.unknownDate && trip.plans.length > 1 ? (
          <label>
            비교할 계획 버전
            <select
              aria-label="회고 계획 버전"
              value={view.selectedPlanVersionId === view.currentPlanVersionId ? '' : view.selectedPlanVersionId}
              onChange={(e) => onPlanVersion(e.target.value)}
            >
              <option value="">
                {planVersionLabel(
                  trip.plans.find((p) => p.planVersionId === view.currentPlanVersionId) ?? trip.plans[0],
                  { current: true },
                )}
              </option>
              {pastPlanOptions(trip, view.currentPlanVersionId).map(({ plan, label }) => (
                <option key={plan.planVersionId} value={plan.planVersionId}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <p className="retro-summary" aria-label="회고 요약">
        방문 {view.summary.visited} · 건너뜀 {view.summary.skipped} · 예정 외 {view.summary.unplanned} · 기록 없음{' '}
        {pairing.missing}
      </p>
      <details className="retro-count-details">
        <summary>자세히</summary>
        <p className="muted">
          대표 기록 {view.entries.length}건(정정본은 한 건으로 집계) · 방문 {view.summary.visited} · 건너뜀{' '}
          {view.summary.skipped} · 예정 외 {view.summary.unplanned} · 정정됨 {view.summary.corrected}
        </p>
      </details>
      {expenses.count > 0 ? (
        <section className="retro-expense-summary" aria-label="경비 합계">
          <p>
            <strong>이 날 경비 합계:</strong> {dayExpenses.length > 0 ? formatCurrencyTotals(dayExpenses) : '없음'}
          </p>
          <p>
            <strong>여행 전체 경비 합계:</strong> {formatCurrencyTotals(expenses.total)}
          </p>
        </section>
      ) : null}
      {view.unknownDate ? (
        <p className="notice">
          날짜를 알 수 없는 기록입니다. 계획일이나 저장 시각으로 날짜를 정하지 않고 따로 모았습니다.
        </p>
      ) : (
        <div className="retro-activities">
          {pairing.rows.length ? null : <p>이 날짜에 계획된 활동이 없습니다.</p>}
          {pairing.rows.map(({ item, entries }) => (
            <section key={item.activityId} className="retro-activity" aria-label={`${item.title} 계획과 실제`}>
              <div className="retro-activity-plan">
                <p className="muted">계획 · {planTimeLabel(item.time)}</p>
                <h3>{item.title}</h3>
                {item.summary ? <p className="muted">{displayMemo(item.summary.split(/\r?\n/)[0])}</p> : null}
                {item.menuText?.trim() ? <p className="muted">식사·메뉴: {item.menuText.trim()}</p> : null}
                {(selected?.badges[item.activityId] ?? []).map((badge) => (
                  <span key={badge.kind} className={`retro-badge retro-badge-${badge.kind}`}>
                    {badgeText(badge)}
                  </span>
                ))}
              </div>
              <div className="retro-activity-actual">
                {entries.length ? (
                  entries.map((entry) => (
                    <ActualEntryView
                      key={entry.latest.recordId}
                      photos={recordPhotoStrip(repo, trip, entry)}
                      entry={entry}
                      date={date}
                      hasPlace={hasLinkedPlace(trip, entry.latest)}
                      planLabel={
                        entry.planLink.kind === 'linked' ? planLabelOf(trip, entry.planLink.planVersionId) : ''
                      }
                      onOpenPlace={onOpenPlace}
                    />
                  ))
                ) : (
                  <p className="muted">기록 없음</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
      <ActualSection repo={repo} trip={trip} view={{ ...view, entries: pairing.outside }} onOpenPlace={onOpenPlace} />
      {view.unknownDate ? null : (
        <details className="retro-full-plan" key={view.selectedPlanVersionId} open={view.columns.length > 1}>
          <summary>계획 전체 보기</summary>
          <div className="retro-columns">
            {view.columns.length > 1 ? (
              <p className="muted retro-legend">
                배지는 선택한 계획에서 현재 계획으로 바뀐 점입니다. 같은 항목에는 배지가 없습니다.
              </p>
            ) : null}
            {view.columns.map((column) => (
              <PlanColumnView key={column.planVersionId} column={column} onOpenPlanPlace={onOpenPlanPlace} />
            ))}
          </div>
        </details>
      )}
      {!view.unknownDate &&
      (trip.plans.length > 1 ||
        view.reasons.some((r) => r.source !== 'stored-reason-only' || r.parent || r.dayChange !== 'initial')) ? (
        <ReasonSection
          repo={repo}
          trip={trip}
          tripId={trip.header.tripId}
          reasons={view.reasons}
          selectedNumber={selected?.number}
          onOpenEvidence={onOpenEvidence}
        />
      ) : null}
    </section>
  );
}

function badgeText(badge: ItemBadge) {
  switch (badge.kind) {
    case 'added':
      return '추가';
    case 'removed':
      return '제거';
    case 'moved':
      return `이동 (${formatChipDate(badge.otherDate)})`;
    case 'time-changed':
      return '시각 변경';
    case 'content-changed':
      return '내용 변경';
  }
}

function PlanColumnView({
  column,
  onOpenPlanPlace,
}: {
  column: PlanColumn;
  onOpenPlanPlace: (placeId: string, contextRefs: RevisionRef[]) => void;
}) {
  return (
    <article className="content-row" aria-label={column.isCurrent ? '현재 계획' : '과거 계획'}>
      <h3 className="retro-column-head">
        {planVersionLabel(column, { current: column.isCurrent })}
        {column.isCurrent ? null : <span className="muted retro-plan-number">과거 계획</span>}
      </h3>
      {column.isCurrent ? <p className="muted">변경 이유: {column.reason}</p> : null}
      {!column.days.length ? <p>이 계획 버전에는 이 날짜가 없습니다.</p> : null}
      {column.days.map(({ day, items, legs, stays }) => (
        <div key={day.dayId}>
          <h4>
            {formatLongDate(day.date)}
            {day.title && day.title !== day.date ? ` · ${day.title}` : ''}
          </h4>
          {!items.length ? <p>이 날짜에 계획된 활동이 없습니다.</p> : null}
          <ol>
            {items.map((item: PlanVersion['items'][number]) => (
              <li key={item.activityId}>
                {item.title} · {planTimeLabel(item.time)}
                {(column.badges[item.activityId] ?? []).map((badge) => (
                  <span key={badge.kind} className={`retro-badge retro-badge-${badge.kind}`}>
                    {badgeText(badge)}
                  </span>
                ))}
                {item.placeLinks[0] ? (
                  <button
                    type="button"
                    onClick={() => onOpenPlanPlace(item.placeLinks[0].placeId, column.contextRefs)}
                    aria-label={`${item.title} 당시 장소 본문`}
                  >
                    당시 장소 본문
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
          {legs.map((leg) => (
            <p key={leg.legId}>
              이동 · {leg.fromTitle} → {leg.toTitle} · {legModeLabel(leg.mode)}
            </p>
          ))}
          {stays.map((stay) => (
            <p key={stay.stayId}>숙박 · {stay.baseText}</p>
          ))}
        </div>
      ))}
    </article>
  );
}

function ActualSection({
  repo,
  trip,
  view,
  onOpenPlace,
}: {
  repo: ContentRepository;
  trip: TripDataset;
  view: ReturnType<typeof buildRetrospective>;
  onOpenPlace: (record: ActualEntry['latest']) => void;
}) {
  const { entries, movedAway } = view;
  return (
    <div className="retro-actual">
      <h3>{view.unknownDate ? '날짜 미상 실제 기록' : '계획 밖 기록'}</h3>
      {!entries.length ? <p>{view.unknownDate ? '날짜 미상 기록이 없습니다.' : '계획 밖 기록이 없습니다.'}</p> : null}
      {entries.map((entry) => (
        <ActualEntryView
          key={entry.latest.recordId}
          photos={recordPhotoStrip(repo, trip, entry)}
          entry={entry}
          date={view.date}
          hasPlace={hasLinkedPlace(trip, entry.latest)}
          planLabel={entry.planLink.kind === 'linked' ? planLabelOf(trip, entry.planLink.planVersionId) : ''}
          onOpenPlace={onOpenPlace}
        />
      ))}
      {movedAway.map(({ entry, movedTo }) => (
        <article className="content-row" key={entry.latest.recordId}>
          <h4>{entry.latest.payload.title}</h4>
          <p>
            이 날짜로 기록했다가 정정으로 {movedTo === UNKNOWN_DATE ? '날짜 미상' : formatLongDate(movedTo)}(으)로 옮긴
            기록입니다. 이 날짜의 원문은 보존되어 있습니다.
          </p>
          <ol>
            {entry.chain.map((record, index) => (
              <li key={record.recordId}>
                {index + 1}단계 · {record.payload.title} ·{' '}
                {recordTimeLabel(record.payload.time) || timeLabel(record.payload.time.start)}
              </li>
            ))}
          </ol>
        </article>
      ))}
    </div>
  );
}

function ActualEntryView({
  entry,
  date,
  hasPlace,
  planLabel,
  onOpenPlace,
  photos,
}: {
  entry: ActualEntry;
  photos: ReactNode;
  date: string;
  hasPlace: boolean;
  planLabel: string;
  onOpenPlace: (record: ActualEntry['latest']) => void;
}) {
  const { latest, chain, planLink, earlierDates } = entry;
  return (
    <article className="content-row">
      <h4>{latest.payload.title}</h4>
      <p>
        {outcomeLabel[latest.payload.outcome]} ·{' '}
        {recordTimeLabel(latest.payload.time) || timeLabel(latest.payload.time.start)}
      </p>
      {latest.payload.note ? <p>{latest.payload.note}</p> : null}
      {latest.payload.cost ? <p className="expense-line">경비: {formatExpenseCost(latest.payload.cost)}</p> : null}
      {photos}
      {planLink.kind === 'none' ? (
        <p className="muted">계획 연결 없음 · 당시 계획을 추정하지 않습니다.</p>
      ) : (
        <p className="muted">
          기록 당시 계획: {planLabel}
          {planLink.itemTitle
            ? ` · ${planLink.itemTitle}`
            : planLink.activityId
              ? ' · 해당 항목을 그 계획에서 찾을 수 없음'
              : ''}
          {planLink.plannedDate ? ` · 계획일 ${formatLongDate(planLink.plannedDate)}` : ''}
          {planLink.dateDiffers && date !== UNKNOWN_DATE ? ` · 실제 날짜 ${formatLongDate(date)}와 다름` : ''}
          {planLink.inCurrentPlan === false ? ' · 현재 계획에서는 제거됨' : ''}
        </p>
      )}
      {earlierDates.length ? (
        <p className="muted">
          정정으로 날짜가 바뀐 기록 · 앞선 단계의 날짜:{' '}
          {earlierDates.map((d) => (d === UNKNOWN_DATE ? '날짜 미상' : formatLongDate(d))).join(', ')}
        </p>
      ) : null}
      {chain.length > 1 ? (
        <details>
          <summary>정정 {chain.length - 1}회 · 원문 보기</summary>
          <ol>
            {chain.map((record, index) => (
              <li key={record.recordId}>
                {index === 0 ? '원본' : index === chain.length - 1 ? '최신 정정본' : '중간 정정본'} ·{' '}
                {record.payload.title} · {recordTimeLabel(record.payload.time) || timeLabel(record.payload.time.start)}
                {record.payload.note ? ` · ${record.payload.note}` : ''}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {hasPlace ? (
        <button type="button" onClick={() => onOpenPlace(latest)}>
          당시 장소 보기
        </button>
      ) : null}
    </article>
  );
}

const dayChangeText: Record<ReasonView['dayChange'], string> = {
  initial: '첫 계획이라 비교할 이전 버전이 없습니다.',
  unchanged: '이 날짜는 직전 버전과 같습니다.',
  changed: '이 날짜가 직전 버전과 달라졌습니다.',
  'added-day': '이 날짜가 이 버전에서 새로 생겼습니다.',
  'removed-day': '이 날짜가 이 버전에서 사라졌습니다.',
  'no-day': '이 날짜는 이 버전과 직전 버전에 모두 없습니다.',
};
const dayPartText = { day: '날짜 제목', legs: '이동', stays: '숙박' } as const;
const roleText = { selected: '선택한 계획', current: '현재 계획', 'linked-by-record': '기록이 연결한 계획' } as const;

function ReasonSection({
  repo,
  trip,
  tripId,
  reasons,
  onOpenEvidence,
}: {
  repo: ContentRepository;
  trip: TripDataset;
  tripId: string;
  reasons: ReasonView[];
  selectedNumber: number | undefined;
  onOpenEvidence: (ref: RevisionRef) => void;
}) {
  return (
    <div className="retro-reasons">
      <h3>변경 이유·근거</h3>
      {reasons.map((reason) => {
        const rolesLabel = reason.roles.map((role) => roleText[role]).join(' · ');
        const versionLabel = planVersionLabel(
          { number: reason.number, createdAt: reason.createdAt, reason: reason.reason },
          { current: reason.roles.includes('current') },
        );
        const parentLabel = reason.parent ? planLabelOf(trip, reason.parent.planVersionId) : undefined;
        return (
          <article className="content-row" key={reason.planVersionId} aria-label={`${rolesLabel} 변경 이유`}>
            <h4>
              {rolesLabel} · {versionLabel}
            </h4>
            <p>저장된 이유: {reason.reason}</p>
            <HelpNote label="이유 설명">
              이유는 계획 전체에 대한 것이며, 이 날짜가 바뀌지 않았다면 이 날짜의 원인으로 보지 않습니다.
            </HelpNote>
            <p className="muted">
              {dayChangeText[reason.dayChange]}
              {reason.dayChange === 'changed' && (reason.changedActivityIds.length || reason.changedDayParts.length)
                ? ` (${[
                    reason.changedActivityIds.length ? `활동 ${reason.changedActivityIds.length}건` : '',
                    ...reason.changedDayParts.map((part) => dayPartText[part]),
                  ]
                    .filter(Boolean)
                    .join(' · ')})`
                : ''}
            </p>
            {parentLabel ? <p className="muted">직전 버전: {parentLabel}</p> : null}
            {reason.source === 'applied-proposal' && reason.proposal ? (
              <>
                <p>
                  적용한 변경안(
                  {reason.proposal.origin === 'ai'
                    ? 'AI 초안'
                    : reason.proposal.origin === 'user'
                      ? '직접 작성'
                      : '가져오기'}
                  ): {reason.proposal.reason}
                </p>
                <p className="muted">예약 영향: {reason.proposal.reservationText}</p>
                {reason.impactOnDate.length ? (
                  <p className="muted">변경안이 영향 대상으로 밝힌 활동이 이 날짜에 있습니다.</p>
                ) : null}
                {reason.proposal.evidenceRefs.length ? (
                  <ul>
                    {reason.proposal.evidenceRefs.map((ref) => (
                      <EvidenceItem
                        key={ref.entityId}
                        repo={repo}
                        tripId={tripId}
                        refRev={ref}
                        onOpen={onOpenEvidence}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="muted">근거 없음 · 이 변경안에 연결된 근거가 없습니다.</p>
                )}
              </>
            ) : reason.source === 'proposal-missing' ? (
              <p className="muted">변경안 연결 없음 · 이 계획을 만든 적용 변경안의 기록을 찾을 수 없습니다.</p>
            ) : (
              <>
                <p className="muted">변경안 없음 · 근거 없음</p>
                <HelpNote label="근거 설명">직접 변경 등으로 저장된 이유만 있고 연결된 변경안이 없습니다.</HelpNote>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}

function EvidenceItem({
  repo,
  tripId,
  refRev,
  onOpen,
}: {
  repo: ContentRepository;
  tripId: string;
  refRev: RevisionRef;
  onOpen: (ref: RevisionRef) => void;
}) {
  const content = useLiveQuery(
    () => repo.content(tripId, 'evidence', refRev.entityId, refRev.revisionId),
    [repo, tripId, refRev.entityId, refRev.revisionId],
  );
  const label = content?.kind === 'evidence' ? (content.payload.label ?? content.payload.claim ?? '근거') : '근거';
  return (
    <li>
      <button type="button" onClick={() => onOpen(refRev)}>
        근거 · {label} (당시 내용)
      </button>
    </li>
  );
}

function recordPhotoStrip(repo: ContentRepository, trip: TripDataset, entry: ActualEntry) {
  return canHavePhotos(entry.latest) ? <RecordPhotos repo={repo} record={entry.latest} records={trip.records} /> : null;
}
