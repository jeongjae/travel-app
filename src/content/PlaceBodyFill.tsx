import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ContentRepository } from '../repository';
import type { TripDataset } from '../contracts/v2';
import { command, ErrorText, Modal, errorText } from './ui';
import { localToday } from './prep-store';
import {
  activeContentsByKind,
  buildPlaceBodyBatchPayload,
  buildPlaceBodyRequest,
  MAX_PLACE_BODY_BATCH,
  parsePlaceBodyResponse,
  placesWithoutBody,
  UNKNOWN_VALUE,
  type ParsedPlaceBody,
} from './place-body-fill';
import { chunkPlaces } from '../plan-update';
import './place-body-fill.css';

/**
 * 가이드 → + → 장소 본문 채우기 모달.
 * 1) 본문 없는 장소(최대 15곳)를 골라 챗봇 요청 글을 복사한다.
 * 2) 답을 붙여넣고 미리보기에서 고른 장소만 기존 `CreateContentBatch` 명령으로 저장한다.
 */
export function PlaceBodyFillDialog({
  repo,
  header,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  onClose: () => void;
  onSaved: (count: number) => void;
}) {
  const trip = useLiveQuery(() => repo.get(header.tripId), [repo, header.tripId]);
  const places = useMemo(() => (trip ? activeContentsByKind(trip, 'place') : []), [trip]);
  const guides = useMemo(() => (trip ? activeContentsByKind(trip, 'guide') : []), [trip]);
  const regions = useMemo(() => (trip ? activeContentsByKind(trip, 'region') : []), [trip]);
  const candidates = useMemo(() => placesWithoutBody(places, guides), [places, guides]);

  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const effectiveSelectedIds = useMemo(() => {
    if (selectedIds !== null) {
      return selectedIds.filter((id) => candidates.some((p) => p.entityId === id));
    }
    return candidates.slice(0, MAX_PLACE_BODY_BATCH).map((p) => p.entityId);
  }, [selectedIds, candidates]);

  const [copiedNotice, setCopiedNotice] = useState('');
  const [pasted, setPasted] = useState('');
  const [previewItems, setPreviewItems] = useState<ParsedPlaceBody[] | null>(null);
  const [checkedPreviewIds, setCheckedPreviewIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const regionName = (id: string) => regions.find((r) => r.entityId === id)?.payload.name ?? '';
  const todayDate = localToday();

  const selectedPlaces = useMemo(
    () => candidates.filter((p) => effectiveSelectedIds.includes(p.entityId)),
    [candidates, effectiveSelectedIds],
  );

  const requestText = useMemo(() => {
    if (selectedPlaces.length === 0 || selectedPlaces.length > MAX_PLACE_BODY_BATCH) {
      return '';
    }
    return buildPlaceBodyRequest(header.name, selectedPlaces, regionName, todayDate);
  }, [header.name, selectedPlaces, regions, todayDate]);

  function toggleCandidate(placeId: string) {
    setCopiedNotice('');
    setError('');
    if (effectiveSelectedIds.includes(placeId)) {
      setSelectedIds(effectiveSelectedIds.filter((id) => id !== placeId));
      return;
    }
    if (effectiveSelectedIds.length >= MAX_PLACE_BODY_BATCH) {
      setError(`한 번에 최대 ${MAX_PLACE_BODY_BATCH}곳까지 고를 수 있습니다.`);
      return;
    }
    setSelectedIds([...effectiveSelectedIds, placeId]);
  }

  async function copyRequest() {
    if (!requestText) {
      return;
    }
    setError('');
    try {
      await navigator.clipboard.writeText(requestText);
      setCopiedNotice(`장소 ${selectedPlaces.length}곳의 요청 글을 복사했습니다.`);
    } catch {
      setCopiedNotice('아래 요청 글을 직접 복사해 챗봇에 붙여넣으세요.');
    }
  }

  function runPreview() {
    setError('');
    const result = parsePlaceBodyResponse(pasted, places, guides);
    if (!result.ok) {
      setPreviewItems(null);
      setError(result.errors.join(' '));
      return;
    }
    setPreviewItems(result.items);
    setCheckedPreviewIds(result.items.map((item) => item.placeId));
  }

  function togglePreviewItem(placeId: string) {
    setCheckedPreviewIds((prev) => (prev.includes(placeId) ? prev.filter((id) => id !== placeId) : [...prev, placeId]));
  }

  async function saveSelected() {
    if (!previewItems) {
      return;
    }
    const chosen = previewItems.filter((item) => checkedPreviewIds.includes(item.placeId));
    if (chosen.length === 0) {
      setError('저장할 장소를 1곳 이상 고르세요.');
      return;
    }
    setBusy(true);
    setError('');
    let saved = 0;
    try {
      for (const items of chunkPlaces(chosen)) {
        const latest = await repo.get(header.tripId);
        const latestPlaces = activeContentsByKind(latest, 'place');
        const latestGuides = activeContentsByKind(latest, 'guide');
        const payload = buildPlaceBodyBatchPayload(header.tripId, items, latestPlaces, latestGuides);
        await repo.execute(command(header.tripId, 'CreateContentBatch', payload, latest.header.domainRevision));
        saved += items.length;
        // 중간에 실패해도 다시 누르면 남은 곳만 저장하도록, 저장한 곳은 선택에서 뺀다.
        const done = new Set(items.map((item) => item.placeId));
        setCheckedPreviewIds((prev) => prev.filter((id) => !done.has(id)));
      }
      onSaved(saved);
    } catch (err) {
      setError(`${errorText(err)}${saved > 0 ? ` 이미 저장한 장소 ${saved}곳은 남아 있습니다.` : ''}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="장소 본문 채우기" onClose={onClose}>
      <div className="place-body-fill">
        {!trip ? (
          <p className="muted">장소 목록을 불러오는 중입니다.</p>
        ) : candidates.length === 0 ? (
          <>
            <p className="muted">본문이 비어 있는 장소가 없습니다. 이미 본문이 있는 장소는 덮어쓰지 않습니다.</p>
            <div className="button-row dialog-actions">
              <button type="button" onClick={onClose}>
                닫기
              </button>
            </div>
          </>
        ) : (
          <>
            <section aria-label="1단계: 장소 고르고 요청 글 복사">
              <p className="muted">
                본문이 없는 장소 {candidates.length}곳 중 최대 {MAX_PLACE_BODY_BATCH}곳을 골라 챗봇 요청 글을
                복사하세요.
              </p>
              <div className="place-body-checklist" role="group" aria-label="본문 없는 장소 선택">
                {candidates.map((place) => (
                  <label key={place.entityId} className="place-body-check">
                    <input
                      type="checkbox"
                      checked={effectiveSelectedIds.includes(place.entityId)}
                      onChange={() => toggleCandidate(place.entityId)}
                    />
                    <span>{place.payload.name}</span>
                  </label>
                ))}
              </div>
              <div className="button-row">
                <button
                  type="button"
                  className="primary"
                  disabled={selectedPlaces.length === 0}
                  onClick={() => void copyRequest()}
                >
                  요청 글 복사 ({selectedPlaces.length}곳)
                </button>
              </div>
              {copiedNotice ? (
                <p className="notice" role="status">
                  {copiedNotice}
                </p>
              ) : null}
              <details>
                <summary>요청 글 보기</summary>
                <textarea readOnly rows={8} aria-label="장소 본문 요청 글" value={requestText} />
              </details>
            </section>

            <section aria-label="2단계: 챗봇 답변 붙여넣기">
              <label>
                챗봇 답변 붙여넣기
                <textarea
                  rows={7}
                  value={pasted}
                  onChange={(event) => setPasted(event.target.value)}
                  placeholder="## [장소ID] 장소 이름&#10;- 소개: ...&#10;- 볼거리: ...&#10;- 이용 정보: ...&#10;- 확인일: 2026-12-23&#10;- 출처: https://..."
                />
              </label>
              <div className="button-row">
                <button type="button" onClick={runPreview} disabled={busy}>
                  미리보기
                </button>
              </div>
            </section>

            <ErrorText error={error} />

            {previewItems ? (
              <section aria-label="저장할 장소 미리보기" className="place-body-preview-list">
                <p className="muted">
                  저장할 장소를 고르세요({checkedPreviewIds.length}/{previewItems.length}곳 선택).
                </p>
                {previewItems.map((item) => (
                  <article key={item.placeId} className="place-body-preview-card">
                    <label className="place-body-check">
                      <input
                        type="checkbox"
                        checked={checkedPreviewIds.includes(item.placeId)}
                        onChange={() => togglePreviewItem(item.placeId)}
                      />
                      <strong>{item.placeName}</strong>
                    </label>
                    <p>
                      <strong>소개:</strong> {item.intro}
                    </p>
                    <p>
                      <strong>볼거리:</strong> {item.highlights}
                    </p>
                    <p>
                      <strong>이용 정보:</strong> {item.practical}
                    </p>
                    <p className="muted">
                      확인일: {item.verifiedDate} · 출처:{' '}
                      {item.sources.length > 0 ? item.sources.join(', ') : UNKNOWN_VALUE}
                    </p>
                  </article>
                ))}
                <div className="button-row dialog-actions">
                  <button type="button" onClick={onClose} disabled={busy}>
                    취소
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || checkedPreviewIds.length === 0}
                    onClick={() => void saveSelected()}
                  >
                    고른 장소 {checkedPreviewIds.length}곳 저장
                  </button>
                </div>
              </section>
            ) : (
              <div className="button-row dialog-actions">
                <button type="button" onClick={onClose} disabled={busy}>
                  취소
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
