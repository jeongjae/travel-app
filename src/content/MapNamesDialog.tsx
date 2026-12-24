import { useState } from 'react';
import type { ContentRevision, TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { placeQuery } from './map-links';
import { mapNamePrompt, parseMapNames } from './map-names';
import { command, ErrorText, errorText, Modal } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/** 장소별 지도 검색어(첫 별칭)를 직접 적거나 챗봇 답으로 한꺼번에 채운다. 화면의 장소 이름은 그대로다. */
export function MapNamesDialog({
  repo,
  header,
  places,
  regions,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  places: readonly Place[];
  regions: readonly Region[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [opened] = useState(() => places);
  const [names, setNames] = useState(() => opened.map((place) => place.payload.aliases[0] ?? ''));
  const [answer, setAnswer] = useState(''),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const prompt = mapNamePrompt(
    opened.map((place) => ({
      name: place.payload.name,
      region: regions.find((region) => place.payload.regionIds.includes(region.entityId))?.payload.name ?? '',
    })),
  );
  const changed = opened.flatMap((place, index) => {
    const next = names[index].trim();
    return next === (place.payload.aliases[0] ?? '') ? [] : [{ place, next }];
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus('요청서를 복사했습니다. 챗봇에 붙이고 답을 아래에 넣으세요.');
    } catch {
      setStatus('복사하지 못했습니다. 아래 요청서를 직접 골라 복사하세요.');
    }
  }

  function fill(text: string) {
    setAnswer(text);
    const found = parseMapNames(text, opened.length);
    if (found.size) {
      setNames((current) => current.map((name, index) => found.get(index) ?? name));
      setStatus(`${found.size}곳의 검색어를 아래 칸에 채웠습니다. 확인하고 저장하세요.`);
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      for (const { place, next } of changed) {
        const latest = (await repo.list()).find((row) => row.tripId === header.tripId);
        if (!latest) {
          throw new Error('여행을 찾을 수 없습니다.');
        }
        const { commitSeq: _seq, recordedAt: _at, actor: _actor, ...stable } = place;
        const rest = place.payload.aliases.slice(1).filter((alias) => alias !== next);
        const content = {
          ...stable,
          revisionId: crypto.randomUUID(),
          previousRevisionId: place.revisionId,
          payload: { ...place.payload, aliases: next ? [next, ...rest] : rest },
        };
        await repo.execute(
          command(
            header.tripId,
            'UpdateContent',
            { expectedRevisionId: place.revisionId, content },
            latest.domainRevision,
          ),
        );
      }
      onSaved(`지도 검색어 ${changed.length}곳을 저장했습니다.`);
      onClose();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <Modal title="지도 검색어" onClose={onClose}>
      <p className="muted">
        지도·길찾기·동선은 이 검색어로 엽니다. 한글 이름으로 위치를 못 찾으면 현지 표기나 주소를 적으세요.
      </p>
      <button type="button" onClick={() => void copy()}>
        챗봇용 요청서 복사
      </button>
      <details>
        <summary>요청서 보기</summary>
        <pre className="booking-prompt">{prompt}</pre>
      </details>
      <label>
        챗봇 답 붙여넣기
        <textarea rows={4} value={answer} onChange={(event) => fill(event.target.value)} />
      </label>
      {status ? <p role="status">{status}</p> : null}
      {opened.map((place, index) => (
        <label key={place.entityId}>
          {place.payload.name}
          <input
            value={names[index]}
            placeholder={placeQuery({ ...place, payload: { ...place.payload, aliases: [] } }, regions)}
            onChange={(event) =>
              setNames((current) => current.map((name, i) => (i === index ? event.target.value : name)))
            }
          />
        </label>
      ))}
      <ErrorText error={error} />
      <button type="button" disabled={busy || !changed.length} onClick={() => void save()}>
        {changed.length ? `${changed.length}곳 저장` : '저장'}
      </button>
    </Modal>
  );
}
