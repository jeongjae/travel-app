import { useEffect, useRef, useState } from 'react';
import type { ContentRepository } from '../repository';
import AiAuthPanel from './AiAuthPanel';
import { loadToken, needsLogin, readAuthState, saveToken, type AuthState } from './ai-client.ts';
import {
  findFirstImage,
  photoSearchAvailable,
  photoTargets,
  saveFoundImage,
  type FoundImage,
  type Place,
} from './photo-batch';
import { ErrorText, errorText, Modal } from './ui';

type Row = {
  place: Place;
  query: string;
  hasPhoto: boolean;
  status: 'waiting' | 'found' | 'missing';
  image?: FoundImage;
  previewUrl?: string;
  keep: boolean;
};

type RowProps = { row: Row; busy: boolean; patch: (next: Partial<Row>) => void };

/** 장소 한 곳: 고르기, 검색어(고치면 다시 찾는다), 새 사진 미리보기. */
function PlaceRow({ row, busy, patch }: RowProps) {
  const name = row.place.payload.name;
  return (
    <li>
      <label className="check-row">
        <input
          type="checkbox"
          checked={row.keep}
          disabled={busy || row.status === 'missing'}
          onChange={(event) => patch({ keep: event.target.checked })}
        />
        <span>
          <strong>{name}</strong>
          {row.status === 'missing' ? <span className="muted"> · 가져올 사진 없음</span> : null}
        </span>
      </label>
      {row.keep || row.status === 'missing' ? (
        <label className="photo-batch-query">
          <span className="muted">검색어</span>
          <input
            aria-label={`${name} 검색어`}
            value={row.query}
            disabled={busy}
            onChange={(event) =>
              patch({
                query: event.target.value,
                status: 'waiting',
                image: undefined,
                previewUrl: undefined,
                keep: true,
              })
            }
          />
        </label>
      ) : null}
      {row.previewUrl ? <img src={row.previewUrl} alt={`${name} 미리보기`} /> : null}
    </li>
  );
}

/**
 * 장소 사진 일괄 넣기: 장소마다 구글 이미지 첫 사진을 찾아 미리 보이고, 고른 것만 저장한다.
 * 사진 없는 장소는 처음부터 골라 두고, 사진 있는 장소는 직접 고른 것만 바꾼다.
 */
export function PlacePhotoBatch({
  repo,
  tripId,
  onClose,
  onSaved,
  onMakePlaces,
}: {
  repo: ContentRepository;
  tripId: string;
  onClose: () => void;
  onSaved: (count: number) => void;
  /** 일정에서 장소를 만드는 AI 요청 창을 연다. */
  onMakePlaces: () => void;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [auth, setAuth] = useState<AuthState>('checking');
  const [phase, setPhase] = useState<'ready' | 'searching' | 'saving'>('ready');
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const closedRef = useRef(false);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    closedRef.current = false;
    photoTargets(repo, tripId)
      .then((list) => setRows(list.map((item) => ({ ...item, status: 'waiting', keep: !item.hasPhoto }))))
      .catch((e) => setError(errorText(e)));
    void photoSearchAvailable().then(setAvailable);
    void readAuthState().then(setAuth);
    const urls = urlsRef.current;
    return () => {
      closedRef.current = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [repo, tripId]);

  function patch(entityId: string, next: Partial<Row>) {
    setRows((list) => list?.map((row) => (row.place.entityId === entityId ? { ...row, ...next } : row)) ?? null);
  }

  async function search() {
    setPhase('searching');
    setError('');
    setDone(0);
    const pending = (rows ?? []).filter((row) => row.keep && row.status !== 'found' && row.query.trim());
    try {
      for (const [index, row] of pending.entries()) {
        const image = await findFirstImage(row.query);
        if (closedRef.current) {
          return;
        }
        const previewUrl = image ? URL.createObjectURL(image.blob) : undefined;
        if (previewUrl) {
          urlsRef.current.push(previewUrl);
        }
        patch(row.place.entityId, {
          status: image ? 'found' : 'missing',
          image: image ?? undefined,
          previewUrl,
          keep: Boolean(image),
        });
        setDone(index + 1);
      }
    } catch (e) {
      if (needsLogin(e)) {
        saveToken(null);
        setAuth('expired');
      }
      setError(errorText(e));
    } finally {
      setPhase('ready');
    }
  }

  async function save() {
    setPhase('saving');
    setError('');
    let saved = 0;
    try {
      for (const row of rows ?? []) {
        if (row.keep && row.image && (await saveFoundImage(repo, row.place, row.image))) {
          saved++;
        }
      }
      onSaved(saved);
    } catch (e) {
      setError(`${errorText(e)}${saved > 0 ? ` 이미 저장한 사진 ${saved}장은 남아 있습니다.` : ''}`);
      setPhase('ready');
    }
  }

  const list = rows ?? [];
  const toSave = list.filter((row) => row.keep && row.image).length;
  const toSearch = list.filter((row) => row.keep && row.status === 'waiting' && row.query.trim()).length;
  const empty = list.filter((row) => !row.hasPhoto);
  const filled = list.filter((row) => row.hasPhoto);
  const chosen = filled.filter((row) => row.keep).length;
  const renderRows = (items: Row[]) => (
    <ul className="photo-batch-list">
      {items.map((row) => (
        <PlaceRow key={row.place.entityId} row={row} busy={busy} patch={(next) => patch(row.place.entityId, next)} />
      ))}
    </ul>
  );
  const loggedIn = auth === 'logged-in' && loadToken() !== null;
  const busy = phase !== 'ready';

  return (
    <Modal title="장소 사진 일괄 넣기" onClose={onClose}>
      {rows && list.length === 0 ? (
        <p role="status">
          이 여행에는 아직 장소가 없습니다. &lsquo;AI로 장소 만들기&rsquo;에서 요청서를 복사해 챗봇에 붙여 넣고, 받은
          답을 &lsquo;AI 결과 붙여넣기&rsquo;로 적용하면 일정의 장소가 만들어집니다.
        </p>
      ) : null}
      {list.length > 0 && empty.length === 0 ? <p role="status">모든 장소에 사진이 있습니다.</p> : null}
      {available === false ? (
        <p className="notice">
          지금은 자동 검색을 쓸 수 없습니다. 인터넷 연결을 확인하거나, 장소의 &lsquo;사진 넣기&rsquo;에서 하나씩
          넣으세요.
        </p>
      ) : null}
      {list.length > 0 && available ? (
        <>
          <p className="muted">
            구글 이미지 검색의 첫 사진을 가져옵니다. 검색어가 검색 서비스로 보내집니다. 다른 사진을 원하면 검색어를
            고치세요.
          </p>
          {loggedIn ? null : <AiAuthPanel state={auth} onChange={setAuth} />}
        </>
      ) : null}
      {empty.length > 0 ? (
        <>
          <h3>사진 없는 장소 {empty.length}곳</h3>
          {renderRows(empty)}
        </>
      ) : null}
      {filled.length > 0 ? (
        <details className="photo-batch-replace">
          <summary>
            사진 있는 장소 {filled.length}곳 바꾸기{chosen > 0 ? ` · ${chosen}곳 고름` : ''}
          </summary>
          <p className="muted">고른 장소만 바뀝니다. 지금 사진은 장소 설명의 본문 사진으로 남습니다.</p>
          <div className="button-row">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setRows(
                  list.map((row) =>
                    row.hasPhoto ? { ...row, keep: chosen < filled.length && row.status !== 'missing' } : row,
                  ),
                )
              }
            >
              {chosen < filled.length ? '모두 고르기' : '모두 풀기'}
            </button>
          </div>
          {renderRows(filled)}
        </details>
      ) : null}
      {phase === 'searching' ? <p role="status">사진을 찾는 중 {done}곳 완료</p> : null}
      <ErrorText error={error} />
      <div className="button-row dialog-actions">
        {toSave > 0 ? (
          <button type="button" className="primary" disabled={busy} onClick={() => void save()}>
            {`사진 ${toSave}장 저장`}
          </button>
        ) : null}
        {toSearch > 0 && available ? (
          <button
            type="button"
            className={toSave > 0 ? undefined : 'primary'}
            disabled={busy || !loggedIn}
            onClick={() => void search()}
          >
            {`사진 ${toSearch}곳 찾기`}
          </button>
        ) : null}
        {rows && empty.length === 0 ? (
          <button type="button" className={list.length === 0 ? 'primary' : undefined} onClick={onMakePlaces}>
            AI로 장소 만들기
          </button>
        ) : null}
        <button type="button" disabled={phase === 'saving'} onClick={onClose}>
          닫기
        </button>
      </div>
    </Modal>
  );
}
