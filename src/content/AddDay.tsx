import { useState } from 'react';
import type { ContentRepository } from '../repository';
import type { PlanVersion, TripDataset } from '../contracts/v2';
import { PREPEND_DAY_BLOCKED, shiftDate } from '../plan-day';
import { formatDateRange } from './date-format';
import { command, errorText, ErrorText, Modal } from './ui';

type Position = 'start' | 'end';

/** 여행 앞이나 끝에 빈 날짜 하루를 더한다(`add-day`). 새 계획 버전 하나로 저장하고 여행 기간도 같이 바뀐다. */
export function AddDayDialog({
  repo,
  header,
  plan,
  startBlocked,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  plan: PlanVersion;
  startBlocked: boolean;
  onClose: () => void;
  onSaved: (dayId: string) => void;
}) {
  const [position, setPosition] = useState<Position>('end');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const newEnd = shiftDate(header.endDate, 1);
  const newStart = shiftDate(header.startDate, -1);
  async function save() {
    if (position === 'start' && startBlocked) {
      return;
    }
    const dayId = crypto.randomUUID();
    setBusy(true);
    setError('');
    try {
      await repo.execute(
        command(
          header.tripId,
          'ChangePlan',
          {
            currentPlanVersionId: plan.planVersionId,
            operations: [{ type: 'add-day', position, dayId }],
            reason: position === 'end' ? '사용자 날짜 더하기: 뒤에 하루' : '사용자 날짜 더하기: 앞에 하루',
          },
          header.domainRevision,
        ),
      );
      onSaved(dayId);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="날짜 더하기" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <p className="muted">지금 기간 {formatDateRange(header.startDate, header.endDate)}</p>
        <label>
          <input
            type="radio"
            name="add-day-position"
            checked={position === 'end'}
            onChange={() => setPosition('end')}
          />
          뒤에 하루 더하기 (새 종료일 {newEnd})
        </label>
        <label>
          <input
            type="radio"
            name="add-day-position"
            checked={position === 'start'}
            disabled={startBlocked}
            onChange={() => setPosition('start')}
          />
          앞에 하루 더하기 (새 시작일 {newStart})
        </label>
        {startBlocked ? <p className="muted">{PREPEND_DAY_BLOCKED}</p> : null}
        <ErrorText error={error} />
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            날짜 더하기 저장
          </button>
        </div>
      </form>
    </Modal>
  );
}
