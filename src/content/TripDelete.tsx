import { useState } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import type { ContentRepository } from '../repository';
import type { TripDataset } from '../contracts/v2';
import { tripDeleteBlock, tripTodayDate, TRIP_DELETE_BLOCK_TEXT } from '../trip-delete';
import { formatDateRange } from './date-format';
import { tripDisplayName } from './display-names';
import { ErrorText, Modal, errorText } from './ui';

type Header = TripDataset['header'];

/**
 * Q4 여행 삭제 화면: 여행 목록에서 아직 가지 않은 여행만 골라 지운다.
 * 여행 중·다녀온 여행은 흐리게 보이고 고를 수 없다. 저장소도 같은 규칙을 다시 확인한다.
 */
export function TripDeletePanel({
  repo,
  headers,
  backupText,
  onBackup,
  onBeforeDelete,
  onDeleted,
}: {
  repo: ContentRepository;
  headers: Header[];
  backupText: string;
  onBackup: () => void;
  onBeforeDelete: (tripIds: string[]) => Promise<void>;
  onDeleted: (deletedIds: string[], attemptedIds: string[]) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const now = Temporal.Now.instant();
  const deviceZone = Temporal.Now.timeZoneId();
  const rows = headers
    .toSorted((a, b) => a.startDate.localeCompare(b.startDate))
    .map((header) => ({ header, block: tripDeleteBlock(header, tripTodayDate(header, now, deviceZone)) }));
  const selected = rows.filter((row) => chosen.includes(row.header.tripId) && !row.block);

  function toggle(tripId: string, on: boolean) {
    setChosen((previous) => (on ? [...previous, tripId] : previous.filter((id) => id !== tripId)));
  }

  async function remove() {
    setBusy(true);
    setError('');
    const deleted: string[] = [];
    const attempted = selected.map((row) => row.header.tripId);
    try {
      await onBeforeDelete(attempted);
      for (const { header } of selected) {
        await repo.deleteTrip(header.tripId, header.domainRevision);
        deleted.push(header.tripId);
      }
      setConfirming(false);
      setChosen([]);
      onDeleted(deleted, attempted);
    } catch (e) {
      const left = selected.filter((row) => !deleted.includes(row.header.tripId)).map((row) => row.header.name);
      setError(`${errorText(e)} 지우지 못한 여행: ${left.join(', ')}`);
      onDeleted(deleted, attempted);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="trip-delete">
      <p className="muted">아직 가지 않은 여행만 지울 수 있습니다. 여행 중이거나 다녀온 여행은 지울 수 없습니다.</p>
      <ErrorText error={confirming ? '' : error} />
      {rows.length ? (
        <ul className="trip-delete-list">
          {rows.map(({ header, block }) => (
            <li key={header.tripId} className={block ? 'trip-delete-row blocked' : 'trip-delete-row'}>
              <label>
                <input
                  type="checkbox"
                  disabled={Boolean(block) || busy}
                  checked={!block && chosen.includes(header.tripId)}
                  onChange={(event) => toggle(header.tripId, event.target.checked)}
                />
                <span className="trip-delete-name">{tripDisplayName(header.name)}</span>
                <span className="muted trip-delete-dates">
                  {formatDateRange(header.startDate, header.endDate)}
                  {block ? ` · ${TRIP_DELETE_BLOCK_TEXT[block]}` : ''}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">여행이 없습니다.</p>
      )}
      <button type="button" className="danger" disabled={!selected.length || busy} onClick={() => setConfirming(true)}>
        {selected.length ? `여행 ${selected.length}개 삭제` : '삭제'}
      </button>
      {confirming ? (
        <Modal title="여행 삭제" onClose={() => setConfirming(false)}>
          <p>여행 {selected.length}개와 그 일정·기록·사진·변경안을 이 기기에서 지웁니다. 되돌릴 수 없습니다.</p>
          <ul>
            {selected.map(({ header }) => (
              <li key={header.tripId}>{header.name}</li>
            ))}
          </ul>
          <p className="muted">{backupText}</p>
          <ErrorText error={error} />
          <div className="button-row">
            <button type="button" onClick={onBackup}>
              먼저 백업하기
            </button>
          </div>
          <div className="button-row">
            <button type="button" autoFocus data-autofocus onClick={() => setConfirming(false)} disabled={busy}>
              취소
            </button>
            <button type="button" className="danger" onClick={() => void remove()} disabled={busy}>
              삭제
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
