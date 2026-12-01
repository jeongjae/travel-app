import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { TripPrepRecord } from '../contracts/v2';
import { browserStorage, saveDraft } from '../guide-import/draft';
import type { ContentRepository } from '../storage/content-repository';
import { readPrepDraft } from './prep-state';
import { hasDraftContent, isStaleError, libraryContentFromRecord, localToday, prepStateFromRecord } from './prep-store';

const ANSWER_LABELS: [keyof TripPrepRecord['answers'], string][] = [
  ['interests', '관심사'],
  ['pace', '속도'],
  ['budget', '예산'],
  ['companion', '동행'],
  ['headcount', '인원'],
  ['transport', '이동'],
  ['stayTypes', '숙소 유형'],
  ['stayPriorities', '숙소에서 중요한 것'],
  ['visit', '방문 경험'],
  ['notes', '꼭 고려할 것'],
];

function recordedLabel(iso: string) {
  const date = new Date(iso);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

function answerText(value: unknown) {
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  return typeof value === 'number' ? `${value}명` : String(value);
}

function RecordView({
  record,
  repo,
  onNotice,
}: {
  record: TripPrepRecord;
  repo: ContentRepository;
  onNotice: (message: string) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const { answers } = record;
  const period = [answers.startDate, answers.endDate].filter(Boolean).join(' ~ ');
  const preferences = ANSWER_LABELS.filter(([key]) => answers[key] !== undefined);
  const chosen = Object.keys(record.selections).length;

  async function copyToLibrary() {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const content = libraryContentFromRecord(record);
      await repo.saveLibraryEntry(`${content.destination} ${localToday()}`, content);
      onNotice('보관함에 복사했습니다(취향 답은 8칸만 옮깁니다).');
    } catch (error) {
      onNotice(
        isStaleError(error) || !(error instanceof Error)
          ? '보관함에 복사하지 못했습니다.'
          : `보관함에 복사하지 못했습니다. ${error.message}`,
      );
    } finally {
      setBusy(false);
    }
  }

  function loadAsDraft() {
    const saved = saveDraft(browserStorage(), prepStateFromRecord(record));
    setConfirming(false);
    onNotice(
      saved
        ? "준비 초안으로 불러왔습니다. '일정' 탭의 'AI로 계획 만들기'에서 이어서 쓰세요."
        : '이 기기에 준비 초안을 저장하지 못했습니다.',
    );
  }

  return (
    <article className="content-row prep-record" aria-label="준비 기록">
      <dl>
        <dt>기록 시각</dt>
        <dd>{recordedLabel(record.recordedAt)}</dd>
        <dt>여행지</dt>
        <dd>{answers.destination || '적지 않음'}</dd>
        <dt>날짜</dt>
        <dd>{period || '적지 않음'}</dd>
        <dt>가이드 목적지</dt>
        <dd>{record.guideText ? record.destination || '이름 없음' : '가이드 없음'}</dd>
        <dt>고른 것</dt>
        <dd>{chosen}건</dd>
        {preferences.map(([key, label]) => (
          <div key={key} className="prep-record-pair">
            <dt>{label}</dt>
            <dd>{answerText(answers[key])}</dd>
          </div>
        ))}
      </dl>
      <div className="button-row prep-actions">
        <button type="button" disabled={busy} onClick={() => void copyToLibrary()}>
          보관함으로 복사
        </button>
        <button type="button" onClick={() => (hasDraftContent(readPrepDraft()) ? setConfirming(true) : loadAsDraft())}>
          준비 초안으로 불러오기
        </button>
      </div>
      {confirming ? (
        <div role="alert" className="notice">
          <p>지금 이 기기의 준비 초안(답·가이드·고른 것)을 이 기록으로 바꿉니다.</p>
          <button type="button" className="danger" onClick={loadAsDraft}>
            바꾸기
          </button>
          <button type="button" onClick={() => setConfirming(false)}>
            취소
          </button>
        </div>
      ) : null}
    </article>
  );
}

/** 여행을 만들 때 함께 남긴 준비 자료(읽기 전용). */
export function TripPrepRecords({
  repo,
  tripId,
  onNotice,
}: {
  repo: ContentRepository;
  tripId: string;
  onNotice: (message: string) => void;
}) {
  const records = useLiveQuery(() => repo.tripPrepRecords(tripId), [tripId]);
  if (records === undefined) {
    return <p className="muted">읽는 중입니다.</p>;
  }
  if (records.length === 0) {
    return <p className="muted">이 여행을 만들 때 남긴 준비 자료가 없습니다.</p>;
  }
  return (
    <>
      <p className="muted">여행을 만들 때 남긴 그대로입니다. 바꿀 수 없습니다.</p>
      {records.map((record) => (
        <RecordView key={record.recordId} record={record} repo={repo} onNotice={onNotice} />
      ))}
    </>
  );
}
