import { useMemo, useState } from 'react';
import type { ContentRevision, PlanVersion, TripDataset } from '../contracts/v2';
import {
  buildFirstPlanRequest,
  FIRST_PLAN_RULE_LINES,
  prefillFromTrip,
  type PlanDetails,
} from '../plan-import/first-plan';
import { buildTravelBrief, type TravelAnswers } from '../plan-import/travel-brief';
import { exportPlan, type CatalogPlace, type CatalogRegion } from '../plan-update';
import type { ContentRepository } from '../storage/content-repository';
import { clearPlanDraft, readPlanDraft, writePlanDraft } from './plan-draft';
import { PlanPastePanel, type CreatedTripStage } from './PlanPaste';
import { TravelQuestions } from './TravelQuestions';
import { Modal } from './ui';

type Booking = Extract<ContentRevision, { kind: 'booking' }>;
type Step = 1 | 2 | 3 | 4;

const STEP_LABELS: [Step, string][] = [
  [1, '1 질문'],
  [2, '2 챗봇'],
  [3, '3 붙여넣기'],
  [4, '4 미리보기'],
];

export function FirstPlanCard({ onStart }: { onStart: () => void }) {
  return (
    <section className="first-plan-card" aria-label="첫 일정 만들기">
      <h2>아직 일정이 없습니다</h2>
      <p className="muted">질문에 답해 요청서를 만들고, 챗봇의 답을 이 여행에 넣습니다. 모두 건너뛸 수 있습니다.</p>
      <button type="button" className="primary" onClick={onStart}>
        AI로 첫 일정 만들기
      </button>
    </section>
  );
}

type Props = {
  repo: ContentRepository;
  header: TripDataset['header'];
  plan: PlanVersion;
  places: CatalogPlace[];
  regions: CatalogRegion[];
  bookings: Booking[];
  trips: { tripId: string; name: string }[];
  onClose: () => void;
  onApplied: (resultText: string) => void;
};

/** 저장한 여행에 첫 일정을 채운다. 새 여행은 만들지 않고, 미리보기에서 승인해야 저장한다. */
export function FirstPlanDialog({ repo, header, plan, places, regions, bookings, trips, onClose, onApplied }: Props) {
  const [saved] = useState(() => readPlanDraft(header.tripId));
  const prefill = prefillFromTrip({
    tripName: header.name,
    startDate: header.startDate,
    endDate: header.endDate,
    regionNames: regions.map((region) => region.name),
    stays: plan.stays.map((stay) => ({
      name: stay.baseText,
      checkIn: stay.time.start.date ?? '',
      checkOut: stay.time.end?.date ?? '',
    })),
    bookings: bookings.map((booking) => ({
      type: booking.payload.type,
      title: booking.payload.title,
      date: booking.payload.time.start.date ?? '',
    })),
  });
  const [ownAnswers, setOwnAnswers] = useState<TravelAnswers>(saved.answers ?? {});
  const [ownDetails, setOwnDetails] = useState<PlanDetails>(saved.details ?? {});
  const [step, setStep] = useState<Step>(saved.step ?? 1);
  const [placeStage, setPlaceStage] = useState<CreatedTripStage | null>(null);
  const [status, setStatus] = useState('');
  const [showText, setShowText] = useState(false);
  // 저장한 날짜는 여행의 값을 그대로 쓴다. 나머지는 사용자가 고친 값이 앞선다.
  const answers = { ...prefill.answers, ...ownAnswers, startDate: header.startDate, endDate: header.endDate };
  const details = { ...prefill.details, ...ownDetails };

  const exportedText = useMemo(
    () =>
      exportPlan(
        { header, plan, places, regions, placeNames: new Map(places.map((place) => [place.entityId, place.name])) },
        { rules: FIRST_PLAN_RULE_LINES },
      ).text,
    [header, plan, places, regions],
  );
  const request = buildFirstPlanRequest({
    brief: buildTravelBrief(answers, { formatPrompt: '' }).split('\n\n[부탁할 일]')[0]?.trim() ?? '',
    details,
    exportedText,
  });

  function keep(patch: { answers?: TravelAnswers; details?: PlanDetails; step?: Step }) {
    writePlanDraft(header.tripId, {
      answers: patch.answers ?? ownAnswers,
      details: patch.details ?? ownDetails,
      step: (patch.step ?? step) >= 3 ? 3 : 1,
    });
  }

  function goTo(next: Step) {
    setStep(next);
    keep({ step: next });
  }

  function updateAnswers(patch: Partial<TravelAnswers>) {
    const next = { ...ownAnswers, ...patch };
    setOwnAnswers(next);
    keep({ answers: next });
    setStatus('');
  }

  function updateDetails(patch: PlanDetails) {
    const next = { ...ownDetails, ...patch };
    setOwnDetails(next);
    keep({ details: next });
    setStatus('');
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(request);
      setStatus('요청서를 복사했습니다. 챗봇에 붙여 넣으세요.');
      goTo(2);
    } catch {
      setShowText(true);
      setStatus('복사하지 못했습니다. 아래 글을 길게 눌러 전체 선택한 뒤 복사하세요.');
    }
  }

  function finish(resultText: string) {
    clearPlanDraft(header.tripId);
    onApplied(resultText);
  }

  return (
    <Modal title="AI로 첫 일정 만들기" onClose={onClose}>
      <nav className="ai-step-nav" aria-label="AI 계획 단계">
        {STEP_LABELS.map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-current={step === value ? 'step' : undefined}
            disabled={value === 4 && step !== 4}
            onClick={() => goTo(value)}
          >
            {label}
          </button>
        ))}
      </nav>
      {step === 1 ? (
        <>
          <p className="muted">
            {header.name} · {header.startDate} ~ {header.endDate}
          </p>
          <p className="muted">답하지 않은 것은 요청서에 넣지 않습니다. 닫아도 이 기기에 남아 이어 쓸 수 있습니다.</p>
          <label>
            여행지·방문 도시
            <input
              value={answers.destination ?? ''}
              onChange={(event) => updateAnswers({ destination: event.target.value })}
            />
          </label>
          <TravelQuestions answers={answers} details={details} onAnswers={updateAnswers} onDetails={updateDetails} />
          <details open={showText} onToggle={(event) => setShowText(event.currentTarget.open)}>
            <summary>요청서 미리보기</summary>
            <textarea readOnly rows={10} aria-label="요청서 미리보기" value={request} />
          </details>
          <div className="dialog-footer">
            {status ? <p role="status">{status}</p> : null}
            <button type="button" className="primary" onClick={() => void copy()}>
              요청서 복사
            </button>
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <div className="ai-chatbot-step">
          {status ? <p role="status">{status}</p> : null}
          <p>
            <strong>챗봇에 붙여 넣고 답을 복사해 오세요</strong>
          </p>
          <p className="muted">챗봇이 돌려준 계획 코드 블록 전체를 복사해 다음 단계에 붙여 넣으세요.</p>
          <div className="dialog-footer">
            <div className="footer-actions">
              <button type="button" onClick={() => goTo(1)}>
                1단계: 질문으로
              </button>
              <button type="button" className="primary" onClick={() => goTo(3)}>
                3단계: 결과 붙여넣기
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {step === 3 || step === 4 ? (
        <>
          {placeStage ? null : <p className="muted">미리보기에서 확인하고 적용을 눌러야 일정이 바뀝니다.</p>}
          <PlanPastePanel
            repo={repo}
            existing={[]}
            updateOnly
            current={{ header, places, regions, trips }}
            onStepChange={(next) => goTo(next)}
            onCreatedChange={setPlaceStage}
            onSaved={onClose}
            onUpdated={finish}
          />
        </>
      ) : null}
    </Modal>
  );
}
