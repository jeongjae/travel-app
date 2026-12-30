import { bookingsFromPlan, createPrepItems } from './prep-items';
import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { TripDataset } from '../contracts/v2';
import type { CheckedPlanFile } from '../plan-import';
import type { ContentRepository } from '../repository';
import { buildPlanPreview, canSavePreview, type ExistingTrip, type PlanPreview } from '../plan-import/preview';
export type { ExistingTrip };
import { ChosenList } from './ChosenList';
import { readPrepDraft } from './prep-state';
import { hasDraftContent, prepRecordInput } from './prep-store';
import { collectPlaceCandidates, joinSpans, type CatalogPlace, type CatalogRegion } from '../plan-update';
import { PlaceEditStage, PlaceFlow, PlaceStage, type EditDone, type StageDone } from './PlaceStage';
import { UpdatePreview } from './UpdatePreview';
import { command, errorText, ErrorText, Modal } from './ui';

export type CreatedTripStage = {
  tripId: string;
  resultText: string;
  file: CheckedPlanFile;
};

export type PlanPastePanelProps = {
  /** 열려 있는 여행만 고친다. 새 여행 글이 들어와도 여행을 더 만들지 않는다. */
  updateOnly?: boolean;
  repo: ContentRepository;
  existing: ExistingTrip[];
  onSaved: (tripId: string, resultText: string) => void;
  current?: {
    header: TripDataset['header'];
    places: CatalogPlace[];
    regions: CatalogRegion[];
    trips: { tripId: string; name: string }[];
  };
  onUpdated?: (resultText: string) => void;
  onStepChange?: (step: 3 | 4) => void;
  onCreatedChange?: (created: CreatedTripStage | null) => void;
};

type Props = Omit<PlanPastePanelProps, 'onStepChange' | 'onCreatedChange'> & {
  onClose: () => void;
};

function Problems({ title, problems }: { title: string; problems: PlanPreview['errors'] }) {
  if (problems.length === 0) {
    return null;
  }
  return (
    <section aria-label={title}>
      <h3>
        {title} {problems.length}건
      </h3>
      <ul>
        {problems.map((problem, index) => (
          <li key={`${problem.where}-${index}`}>
            {problem.where} · {problem.section} · {problem.message}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PreviewSummary({ preview }: { preview: PlanPreview }) {
  return (
    <section aria-label="미리보기 요약">
      <h3>{preview.tripName}</h3>
      <p>
        {preview.period} · {preview.timeZoneLabel}
      </p>
      <p data-testid="preview-counts">
        활동 {preview.activityCount}개 · 숙소 {preview.stayCount}곳
      </p>
      {preview.days.map((day) => (
        <details key={day.date} open={preview.days.length <= 2}>
          <summary>
            {day.date} {day.title} · 활동 {day.activities.length}개
          </summary>
          <ul>
            {day.activities.map((activity, index) => (
              <li key={index}>
                {activity.time} · {activity.title} · {activity.category}
                {activity.addedByApp ? ' (앱이 추가하는 활동)' : ''}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {preview.stays.length > 0 ? (
        <ul aria-label="숙소">
          {preview.stays.map((stay, index) => (
            <li key={index}>
              숙소 · {stay.name} · {stay.period}
            </li>
          ))}
        </ul>
      ) : null}
      {preview.appChanges.memoAdditions.length > 0 ? (
        <details>
          <summary>메모에 덧붙이는 내용 {preview.appChanges.memoAdditions.length}건</summary>
          <ul>
            {preview.appChanges.memoAdditions.map((addition, index) => (
              <li key={index}>
                {addition.date} {addition.activityTitle} · {addition.text}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function NotImportedList({ preview }: { preview: PlanPreview }) {
  const lines = [...preview.notImported];
  if (preview.placeCount > 0) {
    lines.push(
      `구역 "장소" ${preview.placeCount}줄 — 장소 단계에서 만들 장소를 고릅니다(새 여행은 저장한 뒤). 고르지 않은 이름은 메모에 남깁니다.`,
    );
  }
  if (lines.length === 0) {
    return null;
  }
  return (
    <section aria-label="가져오지 않음">
      <h3>가져오지 않는 것</h3>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function DroppedList({ preview }: { preview: PlanPreview }) {
  if (preview.dropped.length === 0) {
    return null;
  }
  return (
    <section aria-label="빠지는 표">
      <h3>오류 때문에 빠지는 표 {preview.dropped.length}개</h3>
      <ul>
        {preview.dropped.map((item, index) => (
          <li key={index}>
            {item.section} {item.label} · {item.where} · {item.rowCount}줄
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PlanPastePanel({
  repo,
  existing,
  updateOnly = false,
  onSaved,
  current,
  onUpdated,
  onStepChange,
  onCreatedChange,
}: PlanPastePanelProps) {
  const [text, setText] = useState('');
  const [editingSource, setEditingSource] = useState(false);
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [confirmedDropped, setConfirmedDropped] = useState(false);
  const [confirmedDuplicate, setConfirmedDuplicate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [stage, setStage] = useState<StageDone | null>(null);
  const [edited, setEdited] = useState<EditDone | null>(null);
  const [created, setCreated] = useState<CreatedTripStage | null>(null);
  const savingRef = useRef(false);
  const [draft] = useState(readPrepDraft);
  /** 지금 준비 자료를 새 여행에 함께 남길지(초안이 있을 때만 보인다, 기본 켬). */
  const [keepPrep, setKeepPrep] = useState(true);
  const draftToKeep = hasDraftContent(draft) ? draft : undefined;
  const currentPlan = useLiveQuery(
    () => (current ? repo.plan(current.header.tripId, current.header.currentPlanVersionId) : undefined),
    [current?.header.tripId, current?.header.currentPlanVersionId],
  );
  const bridge = useMemo(() => joinSpans(stage?.revision, edited?.revision), [stage, edited]);
  const currentTrip = useMemo(
    () =>
      current && currentPlan
        ? {
            header: current.header,
            plan: currentPlan,
            placeNames: new Map(current.places.map((place) => [place.entityId, place.name])),
            ...(stage ? { placeIds: stage.placeIds } : {}),
            ...(bridge ? { revisionBridge: bridge } : {}),
          }
        : undefined,
    [current, currentPlan, stage, bridge],
  );
  const updateCollection = useMemo(
    () =>
      preview?.state === 'update' && current && currentPlan
        ? collectPlaceCandidates(preview.file, { plan: currentPlan, places: current.places, regions: current.regions })
        : undefined,
    [preview, current, currentPlan],
  );

  function showPreview(source: string) {
    setPreview(buildPlanPreview(source, existing));
    setEditingSource(false);
    setStage(null);
    setEdited(null);
    setConfirmedDropped(false);
    setConfirmedDuplicate(false);
    setError('');
    onStepChange?.(4);
  }

  /** 원문을 고치면 이전 미리보기와 확인란은 무효다. */
  function changeText(value: string) {
    setText(value);
    setEditingSource(true);
    setPreview(null);
    setStage(null);
    setEdited(null);
    setConfirmedDropped(false);
    setConfirmedDuplicate(false);
    setError('');
    onStepChange?.(3);
  }

  async function readClipboard() {
    setHint('');
    try {
      const clipboardText = await navigator.clipboard.readText();
      setText(clipboardText);
      showPreview(clipboardText);
    } catch {
      setHint('클립보드를 읽을 수 없습니다. 아래 입력 칸에 길게 눌러 직접 붙여 넣으세요.');
    }
  }

  async function readFile(file: File) {
    setHint('');
    try {
      const fileText = await file.text();
      setText(fileText);
      showPreview(fileText);
    } catch {
      setHint('파일을 읽을 수 없습니다. 내용을 복사해 입력 칸에 붙여 넣어 보세요.');
    }
  }

  async function save() {
    if (!preview?.trip || savingRef.current) {
      return;
    }
    savingRef.current = true;
    setBusy(true);
    setError('');
    try {
      const { trip } = preview;
      const prepRecord =
        keepPrep && draftToKeep
          ? { prepRecord: prepRecordInput(draftToKeep, trip.header.tripId, crypto.randomUUID()) }
          : {};
      await repo.execute(
        command(trip.header.tripId, 'CreateTrip', {
          header: trip.header,
          initialPlan: trip.initialPlan,
          ...prepRecord,
        }),
      );
      let resultText = `활동 ${preview.activityCount}개 · 숙소 ${preview.stayCount}곳`;
      const bookings = bookingsFromPlan(trip.header.tripId, trip.initialPlan, preview.file.stays);
      if (bookings.length) {
        // 여행은 이미 저장됐다. 예약 옮기기가 실패해도 다시 저장하지 않고 알리기만 한다.
        try {
          await createPrepItems(repo, trip.header.tripId, bookings);
          resultText += ` · 예약 ${bookings.length}건`;
        } catch {
          resultText += ' · 예약은 옮기지 못했습니다(준비에서 직접 추가하세요)';
        }
      }
      const hasPlaces = collectPlaceCandidates(preview.file, { places: [], regions: [] }).candidates.length > 0;
      if (hasPlaces) {
        const nextCreated = { tripId: trip.header.tripId, resultText, file: preview.file };
        setCreated(nextCreated);
        onCreatedChange?.(nextCreated);
      } else {
        onSaved(trip.header.tripId, resultText);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  const saveable = preview ? canSavePreview(preview, confirmedDropped, confirmedDuplicate) : false;
  const collapsedSource =
    Boolean(preview) && !editingSource && (preview?.state === 'ready' || preview?.state === 'update');
  if (created) {
    return (
      <>
        <p role="status" data-testid="new-trip-created">
          여행을 만들었습니다. 이어서 장소를 고릅니다.
        </p>
        <PlaceFlow
          repo={repo}
          tripId={created.tripId}
          intro="일정과 장소 표에서 모은 후보입니다."
          source={(loaded) => collectPlaceCandidates(created.file, { places: loaded.places, regions: loaded.regions })}
          onFinish={(text) => onSaved(created.tripId, `${created.resultText}. ${text}`)}
        />
        <div className="button-row prep-actions">
          <button type="button" onClick={() => onSaved(created.tripId, created.resultText)}>
            장소 없이 닫기
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      {collapsedSource ? (
        <div className="button-row prep-actions plan-paste-source-bar">
          <button type="button" disabled={busy} onClick={() => setEditingSource(true)}>
            붙여넣은 글 고치기
          </button>
        </div>
      ) : (
        <>
          <p className="muted">
            챗봇이 정리해 준 여행 계획의 코드 블록을 복사해 붙여 넣으세요. 이 화면은 서버에 아무것도 보내지 않습니다.
          </p>
          <div className="button-row prep-actions">
            <button type="button" onClick={() => void readClipboard()} disabled={busy}>
              클립보드에서 붙여넣기
            </button>
            <label className="file-picker">
              파일 선택 (.md·.txt)
              <input
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) {
                    void readFile(file);
                  }
                }}
              />
            </label>
          </div>
          {hint ? <p role="status">{hint}</p> : null}
          <label>
            붙여 넣은 글
            <textarea
              rows={8}
              value={text}
              disabled={busy}
              onChange={(event) => changeText(event.target.value)}
              placeholder="여기에 길게 눌러 붙여 넣기"
            />
          </label>
          <div className="button-row prep-actions">
            <button
              type="button"
              className="primary"
              disabled={busy || text.trim() === ''}
              onClick={() => showPreview(text)}
            >
              미리보기
            </button>
          </div>
        </>
      )}
      <div className="paste-compare">
        {preview ? (
          <section aria-label="해석 결과" aria-live="polite">
            {preview.message ? (
              <p role="alert" className="notice">
                {preview.message}
              </p>
            ) : null}
            {updateCollection &&
            current &&
            (updateCollection.candidates.length > 0 ||
              updateCollection.existingLines.nameIgnored + updateCollection.existingLines.unknown > 0) ? (
              stage ? (
                <p role="status" data-testid="place-stage-done">
                  장소 단계 완료: 만든 장소 {stage.created}개 · 기존 장소 연결 {stage.linked}개. 아래 미리보기에서
                  활동에 연결합니다.
                </p>
              ) : (
                <PlaceStage
                  repo={repo}
                  tripId={current.header.tripId}
                  candidates={updateCollection.candidates}
                  existingLines={updateCollection.existingLines}
                  regions={current.regions}
                  onDone={setStage}
                />
              )
            ) : null}
            {updateCollection &&
            current &&
            (updateCollection.edits.length > 0 || updateCollection.guideFills.length > 0 || edited) ? (
              edited ? (
                <p role="status" data-testid="place-edit-done">
                  장소 수정 완료: {edited.count}건. 아래 미리보기에서 일정 변경을 이어서 적용합니다.
                </p>
              ) : (
                <PlaceEditStage
                  repo={repo}
                  tripId={current.header.tripId}
                  edits={updateCollection.edits}
                  guideFills={updateCollection.guideFills}
                  onDone={setEdited}
                />
              )
            ) : null}
            {preview.state === 'update' && current && currentTrip ? (
              <UpdatePreview
                key={`${stage ? `placed-${stage.placeIds.size}` : 'plain'}-${edited ? `edited-${edited.count}` : 'none'}`}
                repo={repo}
                file={preview.file}
                current={currentTrip}
                trips={current.trips}
                droppedConfirmed={preview.dropped.length === 0 || confirmedDropped}
                onApplied={(resultText) => onUpdated?.(resultText)}
              />
            ) : null}
            {preview.state === 'update' && !current ? (
              <p role="alert" className="notice">
                고칠 여행을 먼저 여세요. 수정 글은 열려 있는 여행과 비교해 적용합니다.
              </p>
            ) : null}
            {preview.state === 'ready' && updateOnly ? (
              <p role="alert" className="notice">
                이 글에는 지금 여행을 가리키는 머리 줄(여행ID·기준계획·기준revision)이 없어 저장하지 않습니다. 챗봇에게
                &quot;요청서의 머리 줄을 그대로 두고 전체 일정을 다시 줘&quot;라고 요청한 뒤 다시 붙여 넣으세요.
              </p>
            ) : null}
            {preview.state === 'ready' && !updateOnly ? <PreviewSummary preview={preview} /> : null}
            <Problems title="오류" problems={preview.errors} />
            <Problems title="경고" problems={preview.warnings} />
            <DroppedList preview={preview} />
            <NotImportedList preview={preview} />
            {(preview.state === 'ready' || preview.state === 'update') && preview.dropped.length > 0 ? (
              <label>
                <input
                  type="checkbox"
                  checked={confirmedDropped}
                  onChange={(event) => setConfirmedDropped(event.target.checked)}
                />
                {preview.state === 'update'
                  ? '위 표는 빼고 나머지만 적용하는 것을 확인했습니다'
                  : '위 표는 빼고 나머지만 저장하는 것을 확인했습니다'}
              </label>
            ) : null}
            {preview.state === 'ready' && !updateOnly && preview.duplicateOfExisting ? (
              <label>
                <input
                  type="checkbox"
                  checked={confirmedDuplicate}
                  onChange={(event) => setConfirmedDuplicate(event.target.checked)}
                />
                같은 이름의 여행이 있습니다. 새 여행으로 하나 더 만듭니다
              </label>
            ) : null}
            {preview.state === 'ready' && !updateOnly && draftToKeep ? (
              <label>
                <input type="checkbox" checked={keepPrep} onChange={(event) => setKeepPrep(event.target.checked)} />
                지금 준비 자료(답·가이드·고른 것)를 이 여행에 함께 남기기
              </label>
            ) : null}
            {preview.state === 'ready' && !updateOnly ? (
              <div className="button-row prep-actions plan-paste-save-bar">
                <button type="button" className="primary" disabled={busy || !saveable} onClick={() => void save()}>
                  새 여행으로 저장
                </button>
              </div>
            ) : null}
          </section>
        ) : null}
        {draft?.guide ? <ChosenList guide={draft.guide} selections={draft.selections} /> : null}
      </div>
      <ErrorText error={error} />
    </>
  );
}

export function PlanPasteDialog({ repo, existing, onClose, onSaved, current, onUpdated }: Props) {
  const [created, setCreated] = useState<CreatedTripStage | null>(null);
  return (
    <Modal
      title={created ? '장소 단계' : 'AI 결과 붙여넣기'}
      onClose={() => (created ? onSaved(created.tripId, created.resultText) : onClose())}
    >
      <PlanPastePanel
        repo={repo}
        existing={existing}
        onSaved={onSaved}
        current={current}
        onUpdated={onUpdated}
        onCreatedChange={setCreated}
      />
    </Modal>
  );
}
