import { useState } from 'react';
import type { ContentRevision, TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { composePlaceSummary, matchRegion, splitPlaceSummary } from '../plan-update';
import { regionDisplayName } from './display-names';
import { newRegionContent } from './regions';
import { command, ErrorText, Modal, errorText } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/** 장소 설명 끝의 `[지역: 이름]` 표시와 같은 지역이 있으면 그 지역을 미리 고른다. */
function suggestedRegion(place: Place, regions: readonly Region[]) {
  const { regionText } = splitPlaceSummary(place.payload.summary);
  const match = matchRegion(
    regionText,
    regions.map((region) => ({ entityId: region.entityId, name: region.payload.name })),
  );
  return match?.entityId ?? (regions.length === 1 ? regions[0].entityId : '');
}

/** 지역을 정한 장소의 새 본문: 지역을 연결하고, 설명 끝의 지역 표시는 뗀다. */
function assignedPayload(place: Place, regionId: string): Place['payload'] {
  const parts = splitPlaceSummary(place.payload.summary);
  return {
    ...place.payload,
    regionIds: [regionId],
    summary: composePlaceSummary({ description: parts.description, regionText: '', hours: parts.hours }),
  };
}

/**
 * Q3 "지역 정하기": 지역 없는 장소마다 지역을 고르고 한꺼번에 저장한다(장소마다 기존 `UpdateContent`).
 * 맞는 지역이 없으면 이 창에서 새 지역을 만든다.
 */
export function RegionAssign({
  repo,
  header,
  places,
  regions,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  places: Place[];
  regions: Region[];
  onClose: () => void;
  onSaved: (count: number) => void;
}) {
  const [choice, setChoice] = useState<Record<string, string>>(() =>
    Object.fromEntries(places.map((place) => [place.entityId, suggestedRegion(place, regions)])),
  );
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = places.filter((place) => choice[place.entityId]);

  async function currentRevision() {
    const latest = (await repo.list()).find((row) => row.tripId === header.tripId);
    if (!latest) {
      throw new Error('여행을 찾을 수 없습니다.');
    }
    return latest.domainRevision;
  }

  async function addRegion() {
    if (!newName.trim()) {
      setError('새 지역 이름을 입력하세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const content = newRegionContent(header.tripId, newName);
      await repo.execute(
        command(header.tripId, 'CreateContentBatch', { create: [content], updateOwners: [] }, await currentRevision()),
      );
      setNewName('');
      // 새 지역은 아직 아무 장소에도 고르지 않은 칸에 미리 넣는다.
      setChoice((previous) =>
        Object.fromEntries(Object.entries(previous).map(([id, value]) => [id, value || content.entityId])),
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    let saved = 0;
    try {
      for (const place of chosen) {
        const { commitSeq: _seq, recordedAt: _at, actor: _actor, ...stable } = place;
        const content = {
          ...stable,
          revisionId: crypto.randomUUID(),
          previousRevisionId: place.revisionId,
          payload: assignedPayload(place, choice[place.entityId]),
        };
        await repo.execute(
          command(
            header.tripId,
            'UpdateContent',
            { expectedRevisionId: place.revisionId, content },
            await currentRevision(),
          ),
        );
        saved++;
      }
      onSaved(saved);
    } catch (e) {
      setError(`${errorText(e)}${saved ? ` 장소 ${saved}곳은 저장했습니다.` : ''}`);
    } finally {
      setBusy(false);
    }
  }

  const options = regions.map((region) => (
    <option key={region.entityId} value={region.entityId}>
      {regionDisplayName(region.payload.name)}
    </option>
  ));
  return (
    <Modal title="지역 정하기" onClose={onClose}>
      {regions.length ? (
        <label>
          모두 이 지역으로
          <select
            value=""
            disabled={busy}
            onChange={(event) => {
              const value = event.target.value;
              if (value) {
                setChoice(Object.fromEntries(places.map((place) => [place.entityId, value])));
              }
            }}
          >
            <option value="">지역 고르기</option>
            {options}
          </select>
        </label>
      ) : (
        <p className="muted">아직 지역이 없습니다. 아래에서 새 지역을 먼저 만드세요.</p>
      )}
      <ul className="region-assign-list">
        {places.map((place) => (
          <li key={place.entityId}>
            <label>
              {place.payload.name}
              <select
                value={choice[place.entityId] ?? ''}
                disabled={busy}
                onChange={(event) => setChoice({ ...choice, [place.entityId]: event.target.value })}
              >
                <option value="">정하지 않음</option>
                {options}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <div className="region-assign-new">
        <label>
          새 지역
          <input value={newName} disabled={busy} onChange={(event) => setNewName(event.target.value)} />
        </label>
        <button type="button" disabled={busy} onClick={() => void addRegion()}>
          + 새 지역
        </button>
      </div>
      <ErrorText error={error} />
      <div className="button-row dialog-actions">
        <button type="button" className="primary" disabled={busy || !chosen.length} onClick={() => void save()}>
          {`장소 ${chosen.length}곳 저장`}
        </button>
        <button type="button" onClick={onClose}>
          취소
        </button>
      </div>
    </Modal>
  );
}
