import { useState } from 'react';
import type { TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { bookingStatusChoices, bookingStatusLabel } from './display-names';
import {
  BOOKING_TYPES,
  bookingClock,
  bookingPayload,
  createPrepItems,
  newBooking,
  newTask,
  type BookingContent,
  type BookingFields,
} from './prep-items';
import { command, ErrorText, errorText, Modal } from './ui';

export function BookingDialog({
  repo,
  header,
  booking,
  prefill,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  /** 있으면 고치기, 없으면 새 예약. */
  booking?: BookingContent;
  /** 장소 화면에서 여는 새 예약의 미리 채운 값과 연결할 장소·활동. */
  prefill?: {
    fields: Partial<BookingFields>;
    link: Pick<BookingContent['payload'], 'placeId' | 'planVersionId' | 'activityIds'>;
  };
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [opened] = useState(() => ({ domain: header.domainRevision, booking }));
  const [fields, setFields] = useState<BookingFields>(() => {
    const payload = opened.booking?.payload;
    return {
      type: payload?.type ?? BOOKING_TYPES[0],
      title: payload?.title ?? '',
      date: payload?.time.start.date ?? '',
      time: payload ? bookingClock(payload) : '',
      status: payload ? bookingStatusLabel(payload.status) : '확인 필요',
      confirmationCode: payload?.privateDetails?.confirmationCode ?? '',
      officialUrl: payload?.officialUrl ?? '',
      note: payload?.note ?? '',
      ...prefill?.fields,
    };
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const set = (key: keyof BookingFields) => (event: { target: { value: string } }) =>
    setFields((current) => ({ ...current, [key]: event.target.value }));
  const types: string[] = [...BOOKING_TYPES];
  if (!types.includes(fields.type)) {
    types.unshift(fields.type);
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const payload = bookingPayload(fields, opened.booking?.payload);
      if (opened.booking) {
        const { commitSeq: _, recordedAt: _r, actor: _a, ...input } = opened.booking;
        await repo.execute(
          command(
            header.tripId,
            'UpdateContent',
            {
              expectedRevisionId: input.revisionId,
              content: { ...input, revisionId: crypto.randomUUID(), previousRevisionId: input.revisionId, payload },
            },
            opened.domain,
          ),
        );
      } else {
        await createPrepItems(repo, header.tripId, [newBooking(header.tripId, { ...payload, ...prefill?.link })]);
      }
      onSaved('예약을 저장했습니다.');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={opened.booking ? '예약 수정' : '예약 추가'} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          종류
          <select value={fields.type} onChange={set('type')}>
            {types.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        <label>
          예약 이름
          <input required value={fields.title} onChange={set('title')} placeholder="예: 인천→후쿠오카 항공" />
        </label>
        <label>
          날짜
          <input type="date" value={fields.date} onChange={set('date')} />
        </label>
        <label>
          시각
          <input type="time" value={fields.time} onChange={set('time')} />
        </label>
        <label>
          상태
          <input required list="booking-form-status" value={fields.status} onChange={set('status')} />
          <datalist id="booking-form-status">
            {bookingStatusChoices.map((choice) => (
              <option key={choice} value={choice} />
            ))}
          </datalist>
        </label>
        <label>
          예약 번호
          <input value={fields.confirmationCode} onChange={set('confirmationCode')} />
        </label>
        <label>
          링크
          <input type="url" value={fields.officialUrl} onChange={set('officialUrl')} />
        </label>
        <label>
          메모
          <textarea value={fields.note} onChange={set('note')} />
        </label>
        <ErrorText error={error} />
        <div className="button-row dialog-actions">
          <button className="primary" disabled={busy || !fields.title.trim()}>
            저장
          </button>
          <button type="button" onClick={onClose}>
            취소
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TaskDialog({
  repo,
  header,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [label, setLabel] = useState(''),
    [detail, setDetail] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      const task = await newTask(header.tripId, label.trim(), detail.trim());
      await createPrepItems(repo, header.tripId, [task]);
      onSaved('할 일을 추가했습니다.');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="할 일 추가" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          할 일
          <input required value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label>
          메모
          <textarea value={detail} onChange={(event) => setDetail(event.target.value)} />
        </label>
        <ErrorText error={error} />
        <div className="button-row dialog-actions">
          <button className="primary" disabled={busy || !label.trim()}>
            저장
          </button>
          <button type="button" onClick={onClose}>
            취소
          </button>
        </div>
      </form>
    </Modal>
  );
}
