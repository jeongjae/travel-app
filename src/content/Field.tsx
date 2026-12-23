import { recordTimeLabel } from './today-view';
import { formatLongDate, zoneDisplayLabel } from './date-format';
import { useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RecordPhotos } from './RecordPhotos';
import { canHavePhotos } from './record-photo-rules';
import { Temporal } from '@js-temporal/polyfill';
import type { ContentRepository } from '../repository';
import {
  timeSpecSchema,
  type ContentRevision,
  type ExpenseCurrency,
  type FieldRecord,
  type PlanVersion,
  type RevisionRef,
  type TimeSpec,
  type TripDataset,
} from '../contracts/v2';
import { EXPENSE_CURRENCIES, formatExpenseCost, parseExpenseInput } from './expense-summary';
import './expense.css';
import { TimeFields } from './TimeFields';
import { confirmedZone } from './quick-time';
import { clockOfTime, endIsBeforeStart, endTimeSpec, overnightProblem } from './end-time';
import {
  actualPayload,
  correctionLinks,
  groupActualsByDate,
  type ActualChainEntry,
  type ChainLink,
} from './field-rules';
import { localClock } from './display-names';
import { errorText, ErrorText, Modal, reuseRequest, timeLabel, type RequestAttempt } from './ui';
export type RecordEditor = {
  header: TripDataset['header'];
  plan?: PlanVersion;
  item?: PlanVersion['items'][number];
  original?: Extract<FieldRecord, { kind: 'actual' }>;
  outcome: 'visited' | 'skipped' | 'unplanned';
  /** 새 기록은 계획 항목 또는 현재 맥락, 정정은 원본의 당시 맥락. */
  context: RevisionRef[];
  /** 폼을 연 시점의 현재 맥락. 정정에서 장소를 바꿀 때만 쓴다. */
  current: RevisionRef[];
  /** 새 기록의 시작값: 보고 있는 날짜와(오늘이면) 지금 시각. */
  defaultStart?: TimeSpec;
  /** 새 장소를 먼저 저장하고 돌아올 때 이어서 쓰는 입력. */
  draft?: RecordDraft;
};
export type RecordDraft = {
  title: string;
  note: string;
  outcome: RecordEditor['outcome'];
  time: TimeSpec;
  placeId: string;
  /** 사용자가 손댄 종료 시각(HH:MM, 빈 문자열이면 지움). 손대지 않았으면 없다. */
  endClock?: string;
  costAmount?: string;
  costCurrency?: ExpenseCurrency;
};
type Place = Extract<ContentRevision, { kind: 'place' }>;
export function ActualEditor({
  repo,
  editor,
  places,
  onClose,
  onSaved,
  onNewPlace,
}: {
  repo: ContentRepository;
  editor: RecordEditor;
  /** 이 여행의 활성 장소. 기존에 연결된 비활성 장소는 목록에 없어도 유지된다. */
  places: Place[];
  onClose: () => void;
  onSaved: () => void;
  onNewPlace: (draft: RecordDraft) => void;
}) {
  const original = editor.original;
  const linkedToPlan = Boolean(editor.item || original?.payload.activityId);
  const plannedQuickMode = !original && linkedToPlan;
  const [recordId] = useState(() => crypto.randomUUID()),
    attempt = useRef<RequestAttempt>(undefined),
    [title, setTitle] = useState(editor.draft?.title ?? original?.payload.title ?? editor.item?.title ?? ''),
    [note, setNote] = useState(editor.draft?.note ?? original?.payload.note ?? ''),
    [outcome, setOutcome] = useState(editor.draft?.outcome ?? editor.outcome),
    [time, setTime] = useState<TimeSpec>(
      editor.draft?.time ?? original?.payload.time.start ?? editor.defaultStart ?? { precision: 'unspecified' },
    ),
    [placeId, setPlaceId] = useState(editor.draft?.placeId ?? original?.payload.placeRef?.entityId ?? ''),
    [endClock, setEndClock] = useState(editor.draft?.endClock ?? clockOfTime(original?.payload.time.end)),
    [endTouched, setEndTouched] = useState(editor.draft?.endClock !== undefined),
    [costAmount, setCostAmount] = useState(
      editor.draft?.costAmount ?? (original?.payload.cost ? String(original.payload.cost.amount) : ''),
    ),
    [costCurrency, setCostCurrency] = useState<ExpenseCurrency>(
      editor.draft?.costCurrency ?? original?.payload.cost?.currency ?? 'KRW',
    ),
    [askNextDay, setAskNextDay] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const originalPlaceId = original?.payload.placeRef?.entityId;
  const inactivePlace = originalPlaceId && !places.some((place) => place.entityId === originalPlaceId);
  const startClock = clockOfTime(time);
  const endBeforeStart = endIsBeforeStart(startClock, endClock);
  /** 자정을 넘는데 12시간을 넘으면 다음 날 확인 전에 막는다. 종료 칸을 건드리지 않은 저장은 검사하지 않는다. */
  const overnightError = overnightProblem(startClock, endClock, endTouched);
  /** 종료 칸 입력. 손대지 않았으면 undefined(원본 보존), 비웠으면 null(종료 지움). */
  function endEdit(start: TimeSpec, spansMidnight: boolean): TimeSpec | null | undefined {
    if (!endTouched) {
      return undefined;
    }
    return endTimeSpec(start, endClock, start.date ?? '', spansMidnight) ?? null;
  }
  async function save(spansMidnight: boolean) {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const start = timeSpecSchema.parse(time);
      const parsedCost =
        outcome === 'skipped' ? ({ ok: true, cost: null } as const) : parseExpenseInput(costAmount, costCurrency);
      if (!parsedCost.ok) {
        setError(parsedCost.error);
        return;
      }
      const payload = actualPayload(
        original,
        {
          title,
          outcome,
          note,
          start,
          end: endEdit(start, spansMidnight),
          placeId,
          tripId: editor.header.tripId,
          cost: parsedCost.cost,
        },
        editor.context,
        editor.current,
        editor.item && editor.plan
          ? { planVersionId: editor.plan.planVersionId, activityId: editor.item.activityId }
          : undefined,
      );
      const record = {
        tripId: editor.header.tripId,
        recordId,
        kind: 'actual',
        sourceRefs: original?.sourceRefs ?? [],
        ...(original ? { supersedes: original.recordId } : {}),
        payload,
      };
      await repo.execute(
        reuseRequest(
          attempt,
          editor.header.tripId,
          original ? 'CorrectActual' : 'RecordActual',
          original ? { supersedes: original.recordId, record } : { record },
          editor.header.domainRevision,
        ),
      );
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  const titleText = original
    ? '실제 기록 정정'
    : editor.item
      ? editor.outcome === 'skipped'
        ? `건너뜀 기록 · ${editor.item.title}`
        : `방문 기록 · ${editor.item.title}`
      : '예정 외 기록';
  const titleField = (
    <label>
      활동 이름
      <input required value={title} onChange={(e) => setTitle(e.target.value)} />
    </label>
  );
  const outcomeField = (
    <label>
      실행 결과
      <select value={outcome} onChange={(e) => setOutcome(e.target.value as typeof outcome)}>
        <option value="visited">방문</option>
        <option value="skipped">건너뜀</option>
        {!linkedToPlan ? <option value="unplanned">예정 외 기록</option> : null}
      </select>
    </label>
  );
  const endTimeFields = (
    <>
      <label>
        종료 시각 (선택)
        <input
          type="time"
          value={endClock}
          disabled={!startClock}
          onChange={(e) => {
            setEndClock(e.target.value);
            setEndTouched(true);
            setAskNextDay(false);
          }}
        />
      </label>
      {!startClock ? <p className="muted">종료 시각은 시각을 먼저 입력하면 정할 수 있습니다.</p> : null}
      <ErrorText error={overnightError ?? ''} />
    </>
  );
  const noteField = (
    <label>
      기록 메모
      <textarea value={note} onChange={(e) => setNote(e.target.value)} />
    </label>
  );
  const costFields =
    outcome === 'skipped' ? null : (
      <div className="expense-inputs">
        <label>
          금액 (선택)
          <input
            inputMode="decimal"
            placeholder="예: 1500"
            value={costAmount}
            onChange={(e) => setCostAmount(e.target.value)}
          />
        </label>
        <label>
          통화
          <select value={costCurrency} onChange={(e) => setCostCurrency(e.target.value as ExpenseCurrency)}>
            {EXPENSE_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </div>
    );
  return (
    <Modal title={titleText} onClose={onClose}>
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (overnightError) {
            return;
          }
          if (endTouched && endBeforeStart && !askNextDay) {
            setAskNextDay(true);
            return;
          }
          await save(endTouched && endBeforeStart);
        }}
      >
        {plannedQuickMode ? null : (
          <>
            {titleField}
            {outcomeField}
            {linkedToPlan ? null : (
              <fieldset>
                <legend>장소 (선택)</legend>
                <label>
                  기록할 장소
                  <select value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
                    <option value="">장소 없음</option>
                    {inactivePlace ? <option value={originalPlaceId}>연결된 장소 (현재 비활성)</option> : null}
                    {places.map((place) => (
                      <option key={place.entityId} value={place.entityId}>
                        {place.payload.name}
                      </option>
                    ))}
                  </select>
                </label>
                {original ? null : (
                  <p className="muted">
                    목록에 없으면 새 장소를 추가한 뒤 고를 수 있습니다.{' '}
                    <button
                      type="button"
                      onClick={() =>
                        onNewPlace({
                          title,
                          note,
                          outcome,
                          time,
                          placeId,
                          costAmount,
                          costCurrency,
                          ...(endTouched ? { endClock } : {}),
                        })
                      }
                    >
                      새 장소 먼저 저장
                    </button>
                  </p>
                )}
              </fieldset>
            )}
          </>
        )}
        <TimeFields
          value={time}
          onChange={setTime}
          defaultZone={confirmedZone(editor.header)}
          emptyAs="date"
          compact={plannedQuickMode}
          afterTime={
            plannedQuickMode ? (
              <>
                {noteField}
                {costFields}
              </>
            ) : (
              endTimeFields
            )
          }
          extraDetails={
            plannedQuickMode ? (
              <>
                {titleField}
                {outcomeField}
                {endTimeFields}
              </>
            ) : undefined
          }
        />
        {plannedQuickMode ? null : (
          <>
            {noteField}
            {costFields}
          </>
        )}
        {askNextDay && !overnightError ? (
          <div className="notice" role="group" aria-label="다음 날 확인">
            <p>
              종료 시각 {endClock}이 시작 시각 {startClock}보다 이릅니다. 다음 날 {endClock}에 끝나는 것으로 저장할까요?
            </p>
            <div className="button-row">
              <button type="button" className="primary" disabled={busy} onClick={() => void save(true)}>
                다음 날로 저장
              </button>
              <button type="button" onClick={() => setAskNextDay(false)}>
                시각 다시 입력
              </button>
            </div>
          </div>
        ) : null}
        <ErrorText error={error} />
        {original && /변경|정정 대상/.test(error) ? (
          <p className="muted">
            입력한 내용은 그대로 남아 있습니다. 창을 닫고 최신 실제 기록을 확인한 뒤 다시 정정하세요.
          </p>
        ) : null}
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            저장
          </button>
        </div>
      </form>
    </Modal>
  );
}
const outcomeText = { visited: '방문', skipped: '건너뜀', unplanned: '예정 외 활동' } as const;

/** `12월 31일 (목)` 형식의 날짜 머리. 기록이 여러 해에 걸치면 연도를 앞에 붙인다. */
export function dateHeading(date: string, withYear: boolean) {
  return formatLongDate(date, { showYear: withYear });
}

/** 날짜 머리 아래에서는 날짜를 되풀이하지 않고 시각만 보인다. 정밀도 용어는 보조 문구로 따로 둔다. */
function clockText(time: TimeSpec) {
  switch (time.precision) {
    case 'instant':
    case 'local':
      return time.localTime;
    case 'text':
      return time.rawText;
    case 'date':
      return '시각 없음';
    case 'unspecified':
      return '날짜 없음';
  }
}
const precisionText: Record<TimeSpec['precision'], string> = {
  instant: '확인된 발생 시점',
  local: '현지 시각',
  text: '원문 시각',
  date: '날짜만 확인',
  unspecified: '',
};

type ActualRow = Extract<FieldRecord, { kind: 'actual' }>;

export function ActualTimeline({
  repo,
  records,
  placeNames,
  targetNames = new Map<string, string>(),
  defaultZone,
  onCorrect,
  onContext,
}: {
  repo?: ContentRepository;
  records: FieldRecord[];
  /** 이전 원천 상태 기록의 대상(장소·지역) 이름. 없으면 대상 ID를 보인다. */
  targetNames?: Map<string, string>;
  /** 기록 ID별로, 기록 당시 고정한 revision에서 읽은 장소 이름. */
  placeNames: Map<string, string>;
  /** 여행 기본 시간대. 같으면 기록 행에서 시간대 문구를 생략한다. */
  defaultZone?: string | undefined;
  onCorrect: (record: ActualRow) => void;
  onContext: (record: ActualRow) => void;
}) {
  const planLinkedRecordIds = useLiveQuery(
    async () => {
      const ids = new Set<string>();
      if (!repo) {
        return ids;
      }
      const planCache = new Map<string, PlanVersion | undefined>();
      for (const row of records) {
        if (row.kind !== 'actual' || row.payload.placeRef?.entityId) {
          continue;
        }
        const { planVersionId, activityId } = row.payload;
        if (!planVersionId || !activityId) {
          continue;
        }
        const key = `${row.tripId}:${planVersionId}`;
        if (!planCache.has(key)) {
          planCache.set(key, await repo.plan(row.tripId, planVersionId));
        }
        const linkedPlan = planCache.get(key);
        if (linkedPlan?.items.find((item) => item.activityId === activityId)?.placeLinks[0]?.placeId) {
          ids.add(row.recordId);
        }
      }
      return ids;
    },
    [repo, records],
    new Set<string>(),
  );
  const links = correctionLinks(records);
  const superseded = new Set(records.flatMap((r) => (r.supersedes ? [r.supersedes] : [])));
  const { days, unknown } = groupActualsByDate(records);
  const years = new Set(days.map((day) => day.date.slice(0, 4)));
  const renderRow = (entry: ActualChainEntry) => (
    <ActualRowView
      key={entry.latest.recordId}
      entry={entry}
      links={links}
      placeName={placeNames.get(entry.latest.recordId)}
      hasPlace={
        Boolean(placeNames.get(entry.latest.recordId)) ||
        Boolean(entry.latest.payload.placeRef?.entityId) ||
        planLinkedRecordIds.has(entry.latest.recordId)
      }
      onCorrect={onCorrect}
      onContext={onContext}
      defaultZone={defaultZone}
      photos={
        repo && canHavePhotos(entry.latest) ? (
          <RecordPhotos repo={repo} record={entry.latest} records={records} editable />
        ) : null
      }
    />
  );
  return (
    <>
      {!days.length && !unknown.length ? <p>실제 기록이 없습니다.</p> : null}
      {days.map((group) => (
        <section key={group.date} className="record-day">
          <h3>{dateHeading(group.date, years.size > 1)}</h3>
          {group.entries.map(renderRow)}
        </section>
      ))}
      {unknown.length ? (
        <section className="record-day">
          <h3>날짜 없음</h3>
          {unknown.map(renderRow)}
        </section>
      ) : null}
      <LegacyStates
        states={records.filter((r): r is Extract<FieldRecord, { kind: 'legacy-state' }> => r.kind === 'legacy-state')}
        targetNames={targetNames}
      />
      <h3>메모</h3>
      {records
        .filter((r): r is Extract<FieldRecord, { kind: 'note' }> => r.kind === 'note' && !superseded.has(r.recordId))
        .map((r) => (
          <p key={r.recordId}>{r.payload.body}</p>
        ))}
    </>
  );
}

const legacyStateText: Record<'visited' | 'not-visited' | 'checked' | 'unchecked', string> = {
  visited: '방문함',
  'not-visited': '방문 안 함',
  checked: '확인함',
  unchecked: '확인 안 함',
};

/** 이전 원천의 체크 상태는 접기 하나로 요약하고, 펼치면 대상 이름과 한국어 상태만 보인다. */
function LegacyStates({
  states,
  targetNames,
}: {
  states: Extract<FieldRecord, { kind: 'legacy-state' }>[];
  targetNames: Map<string, string>;
}) {
  if (!states.length) {
    return null;
  }
  const positive = states.filter((r) => r.payload.state === 'visited' || r.payload.state === 'checked').length;
  return (
    <details className="legacy-states">
      <summary>
        이전 앱에서 가져온 방문 {states.length}건 (방문 {positive} · 미방문 {states.length - positive})
      </summary>
      <p className="muted">실제 방문 시각으로 추정하지 않았습니다.</p>
      <ul>
        {states.map((r) => (
          <li key={r.recordId}>
            {targetNames.get(r.payload.targetRef.entityId) ?? r.payload.targetRef.entityId} ·{' '}
            {legacyStateText[r.payload.state]}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** 정정 체인 하나를 최신 정정본 한 행으로 보인다. 원문·중간본은 접기 안에 두고 정정 버튼은 최신본에만 둔다. */
function ActualRowView({
  entry,
  links,
  placeName,
  hasPlace,
  defaultZone,
  onCorrect,
  onContext,
  photos,
}: {
  entry: ActualChainEntry;
  links: Map<string, ChainLink>;
  placeName: string | undefined;
  hasPlace: boolean;
  defaultZone?: string | undefined;
  onCorrect: (record: ActualRow) => void;
  onContext: (record: ActualRow) => void;
  photos: ReactNode;
}) {
  const { latest, chain } = entry;
  const corrections = chain.length - 1;
  const time = latest.payload.time.start;
  const timeZoneText =
    (time.precision === 'local' || time.precision === 'instant') && time.timeZone && time.timeZone !== defaultZone
      ? zoneDisplayLabel(time.timeZone)
      : '';
  const aux = [
    [precisionText[time.precision], timeZoneText].filter(Boolean).join(' · '),
    placeName ? `장소 · ${placeName} (기록 당시 이름)` : '',
    corrections ? `정정 ${corrections}회 · 최신 정정본` : '',
  ].filter(Boolean);
  return (
    <article className="content-row record-row">
      <h4>{latest.payload.title}</h4>
      <p>
        {outcomeText[latest.payload.outcome]} · {recordTimeLabel(latest.payload.time) || clockText(time)}
      </p>
      {latest.payload.note ? <p>{latest.payload.note}</p> : null}
      {latest.payload.cost ? <p className="expense-line">경비: {formatExpenseCost(latest.payload.cost)}</p> : null}
      <p className="muted record-aux">{aux.join(' · ')}</p>
      {photos}
      <div className="button-row">
        <button onClick={() => onCorrect(latest)}>고치기</button>
        <details className="row-more">
          <summary aria-label="기록 더 보기">⋯</summary>
          {hasPlace ? <button onClick={() => onContext(latest)}>당시 장소 보기</button> : null}
          <p className="muted" title={latest.recordedAt}>
            앱에 남긴 시각 {localClock(latest.recordedAt)} · 실제로 한 시각과 따로 보관
          </p>
        </details>
      </div>
      {corrections ? (
        <details className="correction-fold">
          <summary>정정 {corrections}회 · 원문 보기</summary>
          <ol>
            {chain.map((record) => {
              const titleDiffers = record.payload.title !== latest.payload.title;
              const stepTime = recordTimeLabel(record.payload.time) || timeLabel(record.payload.time.start);
              return (
                <li key={record.recordId}>
                  <p>
                    {titleDiffers ? <strong>{record.payload.title} · </strong> : null}
                    {outcomeText[record.payload.outcome]} · {stepTime}
                  </p>
                  {record.payload.note ? <p>{record.payload.note}</p> : null}
                  <CorrectionTrail link={links.get(record.recordId)} />
                  {placeDiffers(record, latest) ? (
                    <button type="button" onClick={() => onContext(record)}>
                      이 단계 장소 보기
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </details>
      ) : null}
    </article>
  );
}

/** 정정으로 장소나 연결 활동이 바뀐 앞 단계에만 그 단계의 장소 보기를 남긴다. 같으면 최신 기록의 ⋯와 겹친다. */
function placeDiffers(record: ActualRow, latest: ActualRow): boolean {
  if (record.recordId === latest.recordId) {
    return false;
  }
  const place = record.payload.placeRef?.entityId;
  if (place && place !== latest.payload.placeRef?.entityId) {
    return true;
  }
  return Boolean(record.payload.activityId && record.payload.activityId !== latest.payload.activityId);
}

/** 정정 체인에서 이 기록의 위치와 보존 상태를 한 줄로 요약한다. */
function CorrectionTrail({ link }: { link: ChainLink | undefined }) {
  if (!link || link.length < 2) {
    return null;
  }
  return (
    <p className="muted">
      정정 {link.position}/{link.length}단계 ·{' '}
      {link.after ? '이후 정정본 있음 · 정정된 기록 · 원본 보존' : '최신 정정본'}
    </p>
  );
}
