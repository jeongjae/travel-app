import { useState } from 'react';
import type { TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { BOOKING_PROMPT, parseBookingTable } from './booking-import';
import { bookingPayload, createPrepItems, newBooking, type BookingContent } from './prep-items';
import { ErrorText, errorText, Modal } from './ui';

export function BookingImportDialog({
  repo,
  header,
  bookings,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  bookings: readonly BookingContent[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [text, setText] = useState(''),
    [copied, setCopied] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const rows = parseBookingTable(text, bookings);
  const ready = rows.filter((row) => !row.problem && !row.duplicate);

  async function copy() {
    try {
      await navigator.clipboard.writeText(BOOKING_PROMPT);
      setCopied('요청서를 복사했습니다. 챗봇에 붙이고 그 아래에 메일 글이나 캡처를 넣으세요.');
    } catch {
      setCopied('복사하지 못했습니다. 아래 요청서를 직접 골라 복사하세요.');
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await createPrepItems(
        repo,
        header.tripId,
        ready.map((row) => newBooking(header.tripId, bookingPayload(row.fields))),
      );
      onSaved(`예약 ${ready.length}건을 저장했습니다.`);
      onClose();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <Modal title="예약 메일에서 가져오기" onClose={onClose}>
      <p className="muted">메일 글은 쓰는 챗봇에 전달됩니다. 카드 번호 같은 정보는 지우고 붙이세요.</p>
      <button type="button" onClick={() => void copy()}>
        요청서 복사
      </button>
      {copied ? <p role="status">{copied}</p> : null}
      <details>
        <summary>요청서 보기</summary>
        <pre className="booking-prompt">{BOOKING_PROMPT}</pre>
      </details>
      <label>
        챗봇이 만든 표
        <textarea rows={6} value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {text.trim() && !rows.length ? <p role="status">예약 표를 찾지 못했습니다.</p> : null}
      {rows.length ? (
        <ul aria-label="가져올 예약">
          {rows.map((row, index) => (
            <li key={index}>
              <strong>{row.fields.title || '(이름 없음)'}</strong>{' '}
              <span className="muted">
                {[row.fields.type, row.fields.date, row.fields.time, row.fields.confirmationCode]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {row.problem ? <span> 저장 안 함: {row.problem}</span> : null}
              {!row.problem && row.duplicate ? <span> 저장 안 함: 이미 있는 예약</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <ErrorText error={error} />
      <button type="button" disabled={busy || !ready.length} onClick={() => void save()}>
        {ready.length ? `예약 ${ready.length}건 저장` : '저장'}
      </button>
    </Modal>
  );
}
