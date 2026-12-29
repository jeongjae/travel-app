import { ACTIVITY_LEVEL_OPTIONS, AIRFARE_OPTIONS, RECOMMEND, UNDECIDED } from '../plan-import/first-plan';
import type { PlanDetailKey, PlanDetails } from '../plan-import/first-plan';
import {
  COMPANION_OPTIONS,
  INTEREST_OPTIONS,
  PACE_OPTIONS,
  STAY_PRIORITY_OPTIONS,
  STAY_TYPE_OPTIONS,
  TRANSPORT_OPTIONS,
  VISIT_OPTIONS,
  type TravelAnswers,
} from '../plan-import/travel-brief';
import { MultiChips, SingleChips } from './Chips';

type DetailProps = {
  label: string;
  field: PlanDetailKey;
  details: PlanDetails;
  onDetails: (patch: PlanDetails) => void;
  placeholder?: string;
};

/** 긴 답을 받는 칸. 비워 두면 건너뛴 것이고, 아래 단추로 미정·추천을 고를 수 있다. */
function DetailText({ label, field, details, onDetails, placeholder }: DetailProps) {
  const value = details[field] ?? '';
  return (
    <div className="detail-question">
      <label>
        {label}
        <textarea
          rows={2}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onDetails({ [field]: event.target.value })}
        />
      </label>
      <div className="button-row detail-quick" role="group" aria-label={`${label} 빠른 답`}>
        {[UNDECIDED, RECOMMEND].map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={value === option}
            className={value === option ? 'primary' : undefined}
            onClick={() => onDetails({ [field]: value === option ? '' : option })}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

type Props = {
  answers: TravelAnswers;
  details: PlanDetails;
  onAnswers: (patch: Partial<TravelAnswers>) => void;
  onDetails: (patch: PlanDetails) => void;
};

/** 여행지·날짜를 뺀 나머지 질문. 새 여행과 저장한 여행의 첫 일정이 함께 쓴다. 모두 선택 사항이다. */
export function TravelQuestions({ answers, details, onAnswers, onDetails }: Props) {
  const detail = { details, onDetails };
  return (
    <>
      <MultiChips
        label="중요한 것"
        options={INTEREST_OPTIONS}
        value={answers.interests ?? []}
        onChange={(interests) => onAnswers({ interests })}
      />
      <SingleChips label="속도" options={PACE_OPTIONS} value={answers.pace} onChange={(pace) => onAnswers({ pace })} />
      <label>
        예산
        <input value={answers.budget ?? ''} onChange={(event) => onAnswers({ budget: event.target.value })} />
      </label>
      <details>
        <summary>상세 설정</summary>
        <SingleChips
          label="동행"
          options={COMPANION_OPTIONS}
          value={answers.companion}
          onChange={(companion) => onAnswers({ companion })}
        />
        <label>
          인원
          <input
            type="number"
            min={1}
            value={answers.headcount ?? ''}
            onChange={(event) => onAnswers({ headcount: event.target.value ? Number(event.target.value) : undefined })}
          />
        </label>
        <SingleChips
          label="방문 경험"
          options={VISIT_OPTIONS}
          value={answers.visit}
          onChange={(visit) => onAnswers({ visit })}
        />
        <SingleChips
          label="이동"
          options={TRANSPORT_OPTIONS}
          value={answers.transport}
          onChange={(transport) => onAnswers({ transport })}
        />
        <MultiChips
          label="숙소 유형"
          options={STAY_TYPE_OPTIONS}
          value={answers.stayTypes ?? []}
          onChange={(stayTypes) => onAnswers({ stayTypes })}
        />
        <MultiChips
          label="숙소에서 중요한 것"
          options={STAY_PRIORITY_OPTIONS}
          value={answers.stayPriorities ?? []}
          onChange={(stayPriorities) => onAnswers({ stayPriorities })}
        />
        <label>
          꼭 고려할 것·바라는 점
          <textarea
            rows={3}
            value={answers.notes ?? ''}
            onChange={(event) => onAnswers({ notes: event.target.value })}
          />
        </label>
      </details>
      <details>
        <summary>도착·출발과 확정 예약</summary>
        <DetailText label="출발지" field="origin" placeholder="예: 서울(인천공항)" {...detail} />
        <DetailText label="도착 편·시각" field="arrival" placeholder="예: 첫날 11:30 공항 도착" {...detail} />
        <DetailText label="돌아오는 편·시각" field="departure" placeholder="예: 마지막 날 18:00 출발" {...detail} />
        <DetailText label="확정된 항공편" field="bookedFlights" {...detail} />
        <DetailText label="확정된 숙소" field="bookedStays" {...detail} />
      </details>
      <details>
        <summary>가고 싶은 곳·음식</summary>
        <DetailText label="반드시 방문할 곳" field="mustVisit" {...detail} />
        <DetailText label="제외할 장소·활동" field="exclude" {...detail} />
        <DetailText label="음식·식당 선호" field="food" {...detail} />
        <DetailText label="숙소 위치·조건" field="stayLocation" {...detail} />
        <SingleChips
          label="총예산과 항공료"
          options={AIRFARE_OPTIONS}
          value={details.airfare}
          onChange={(airfare) => onDetails({ airfare })}
        />
        <SingleChips
          label="하루 활동량"
          options={ACTIVITY_LEVEL_OPTIONS}
          value={details.activityLevel}
          onChange={(activityLevel) => onDetails({ activityLevel })}
        />
      </details>
    </>
  );
}
