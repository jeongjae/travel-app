import { useState } from 'react';
import type { ContentRepository } from '../repository';
import type { PlanVersion, TripDataset } from '../contracts/v2';
import { PREPEND_DAY_BLOCKED, REMOVE_START_DAY_BLOCKED, shiftDate } from '../plan-day';
import { formatDateRange, formatLongDate } from './date-format';
import { planErrorText, runFreshChangePlan } from './plan-save';
import { ErrorText, Modal } from './ui';

type Position = 'start' | 'end';
type Mode = 'add' | 'remove';

/** 여행 앞이나 끝에 빈 날짜 하루를 더하거나(`add-day`) 뺀다(`remove-day`). 새 계획 버전 하나로 저장하고 여행 기간도 같이 바뀐다. */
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
  const [mode, setMode] = useState<Mode>('add');
  const [position, setPosition] = useState<Position>('end');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const newEnd = shiftDate(header.endDate, 1);
  const newStart = shiftDate(header.startDate, -1);
  const sortedDays = plan.days.toSorted((a, b) => a.ordinal - b.ordinal);
  const firstDay = sortedDays[0];
  const lastDay = sortedDays[sortedDays.length - 1];
  const canShrink = sortedDays.length >= 2;
  const nextStart = canShrink && position === 'start' ? sortedDays[1].date : header.startDate;
  const nextEnd = canShrink && position === 'end' ? sortedDays[sortedDays.length - 2].date : header.endDate;

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
    if (startBlocked && position === 'start') {
      setPosition('end');
    }
  }

  async function saveAdd() {
    if (position === 'start' && startBlocked) {
      return;
    }
    const dayId = crypto.randomUUID();
    setBusy(true);
    setError('');
    try {
      await runFreshChangePlan(repo, header.tripId, () => ({
        operations: [{ type: 'add-day', position, dayId }],
        reason: position === 'end' ? '사용자 날짜 더하기: 뒤에 하루' : '사용자 날짜 더하기: 앞에 하루',
      }));
      onSaved(dayId);
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveRemove() {
    if (position === 'start' && startBlocked) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await runFreshChangePlan(repo, header.tripId, (_latestTrip, latestPlan) => {
        const latestDays = latestPlan.days.toSorted((a, b) => a.ordinal - b.ordinal);
        const target = position === 'start' ? latestDays[0] : latestDays[latestDays.length - 1];
        if (!target) {
          throw new Error('뺄 수 있는 날짜가 없습니다.');
        }
        return {
          operations: [{ type: 'remove-day', position, dayId: target.dayId }],
          reason: position === 'end' ? '사용자 날짜 빼기: 뒤에서 하루' : '사용자 날짜 빼기: 앞에서 하루',
        };
      });
      // ContentApp.tsx의 onSaved는 '날짜를 더했습니다.' 알림을 띄우므로 빼기 성공 시 창만 닫고 실시간 조회로 갱신한다.
      onClose();
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={mode === 'add' ? '날짜 더하기' : '날짜 빼기'} onClose={onClose}>
      <div className="segment-control day-mode-tabs" role="tablist" aria-label="날짜 변경 방식">
        <button type="button" role="tab" aria-selected={mode === 'add'} onClick={() => switchMode('add')}>
          날짜 더하기
        </button>
        <button type="button" role="tab" aria-selected={mode === 'remove'} onClick={() => switchMode('remove')}>
          날짜 빼기
        </button>
      </div>
      {mode === 'add' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveAdd();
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
            뒤에 하루 더하기 (새 종료일 {formatLongDate(newEnd)})
          </label>
          <label>
            <input
              type="radio"
              name="add-day-position"
              checked={position === 'start'}
              disabled={startBlocked}
              onChange={() => setPosition('start')}
            />
            앞에 하루 더하기 (새 시작일 {formatLongDate(newStart)})
          </label>
          {startBlocked ? <p className="muted">{PREPEND_DAY_BLOCKED}</p> : null}
          <ErrorText error={error} />
          <div className="form-actions">
            <button className="primary" disabled={busy}>
              날짜 더하기 저장
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveRemove();
          }}
        >
          <p className="muted">지금 기간 {formatDateRange(header.startDate, header.endDate)}</p>
          {canShrink && firstDay && lastDay ? (
            <>
              <label>
                <input
                  type="radio"
                  name="remove-day-position"
                  checked={position === 'end'}
                  onChange={() => {
                    setPosition('end');
                    setError('');
                  }}
                />
                뒤에서 하루 빼기 ({formatLongDate(lastDay.date)})
              </label>
              <label>
                <input
                  type="radio"
                  name="remove-day-position"
                  checked={position === 'start'}
                  disabled={startBlocked}
                  onChange={() => {
                    setPosition('start');
                    setError('');
                  }}
                />
                앞에서 하루 빼기 ({formatLongDate(firstDay.date)})
              </label>
              <p className="day-remove-confirm" aria-label="바뀌는 기간 확인">
                바뀌는 기간: {formatDateRange(header.startDate, header.endDate)} → {formatDateRange(nextStart, nextEnd)}
              </p>
            </>
          ) : (
            <p className="muted">날짜가 하루뿐인 여행은 날짜를 뺄 수 없습니다.</p>
          )}
          {startBlocked ? <p className="muted">{REMOVE_START_DAY_BLOCKED}</p> : null}
          <ErrorText error={error} />
          <div className="form-actions">
            <button type="button" onClick={onClose} disabled={busy}>
              취소
            </button>
            <button className="primary" disabled={busy || !canShrink}>
              날짜 빼기 확인
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
