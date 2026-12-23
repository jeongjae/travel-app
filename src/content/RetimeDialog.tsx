import { useState } from 'react';
import type { PlanVersion } from '../contracts/v2';
import { overlapWarnings, withTimes, type Retiming, type TimeChange } from './retime';
import { planTimeLabel } from './today-view';
import { ErrorText, Modal } from './ui';

/** 바뀌는 시각을 저장 전에 보여 주고, 사용자가 고른 것만 적용한다. */
export function RetimeDialog({
  retiming,
  items,
  dayDate,
  legCount,
  busy,
  error,
  keepLabel,
  onApply,
  onKeep,
  onClose,
}: {
  retiming: Retiming;
  /** 순서·수정을 반영하고 시각은 아직 옮기지 않은 그날 일정. */
  items: PlanVersion['items'];
  dayDate: string;
  /** 시각이나 순서가 바뀌는 일정에 연결된 이동 수. */
  legCount: number;
  busy: boolean;
  error?: string;
  keepLabel: string;
  onApply: (changes: TimeChange[]) => void;
  onKeep: () => void;
  onClose: () => void;
}) {
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const selected = retiming.changes.filter((change) => !excluded.has(change.activityId));
  const warnings = overlapWarnings(withTimes(items, selected), dayDate);
  const toggle = (activityId: string) => {
    const next = new Set(excluded);
    if (!next.delete(activityId)) {
      next.add(activityId);
    }
    setExcluded(next);
  };
  return (
    <Modal title="시간 조정 확인" onClose={onClose}>
      {retiming.changes.length ? (
        <ul className="retime-list">
          {retiming.changes.map((change) => (
            <li key={change.activityId}>
              <label>
                <input
                  type="checkbox"
                  checked={!excluded.has(change.activityId)}
                  onChange={() => toggle(change.activityId)}
                />
                <span>
                  <strong>{change.title}</strong>
                  <span className="retime-times">
                    <s className="muted">{planTimeLabel(change.before)}</s> {planTimeLabel(change.after)}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p>자동으로 바꿀 시각이 없습니다.</p>
      )}
      {retiming.kept.length ? <p className="muted">고정이라 그대로 둠: {retiming.kept.join(', ')}</p> : null}
      {retiming.pastMidnight.length ? (
        <p className="notice">자정을 넘겨 옮기지 않음: {retiming.pastMidnight.join(', ')}</p>
      ) : null}
      {warnings.map((warning) => (
        <p className="notice" key={warning}>
          {warning}
        </p>
      ))}
      {legCount ? <p className="notice">연결된 이동 {legCount}개는 자동으로 고치지 않습니다. 확인하세요.</p> : null}
      <ErrorText error={error ?? ''} />
      <div className="button-row">
        <button type="button" className="primary" disabled={busy} onClick={() => onApply(selected)}>
          적용
        </button>
        <button type="button" disabled={busy} onClick={onKeep}>
          {keepLabel}
        </button>
        <button type="button" disabled={busy} onClick={onClose}>
          취소
        </button>
      </div>
    </Modal>
  );
}
