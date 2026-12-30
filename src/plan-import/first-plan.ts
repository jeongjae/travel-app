/**
 * 처음부터 여행계획을 만들 때 쓰는 추가 질문과 요청서. 화면·DB에 의존하지 않는 순수 함수다.
 * 추가 질문은 저장 형식(준비 기록·백업)을 바꾸지 않도록 `TravelAnswers`와 따로 둔다.
 */
import type { TravelAnswers } from './travel-brief';

export const UNDECIDED = '미정';
export const RECOMMEND = '추천받기';

export const AIRFARE_OPTIONS = ['항공료 포함', '항공료 별도', UNDECIDED] as const;
export const ACTIVITY_LEVEL_OPTIONS = [
  '적게 걷기(하루 5천 보 안팎)',
  '보통(하루 1만 보 안팎)',
  '많이 걷기 괜찮음',
] as const;

export type PlanDetailKey =
  | 'origin'
  | 'arrival'
  | 'departure'
  | 'airfare'
  | 'activityLevel'
  | 'stayLocation'
  | 'bookedFlights'
  | 'bookedStays'
  | 'mustVisit'
  | 'exclude'
  | 'food';

export type PlanDetails = Partial<Record<PlanDetailKey, string>>;

const DETAIL_LABELS: Record<PlanDetailKey, string> = {
  origin: '출발지',
  arrival: '도착 편·시각',
  departure: '돌아오는 편·시각',
  airfare: '총예산의 항공료',
  activityLevel: '하루 활동량',
  stayLocation: '숙소 위치·조건',
  bookedFlights: '확정된 항공편',
  bookedStays: '확정된 숙소',
  mustVisit: '반드시 방문할 곳',
  exclude: '제외할 장소·활동',
  food: '음식·식당 선호',
};

/** 답하지 않은 항목은 줄을 만들지 않는다. */
export function detailSection(details: PlanDetails): string {
  const lines = (Object.keys(DETAIL_LABELS) as PlanDetailKey[]).flatMap((key) => {
    const value = details[key]?.trim();
    return value ? [`- ${DETAIL_LABELS[key]}: ${value.replace(/\s*\n\s*/g, ' / ')}`] : [];
  });
  if (lines.length === 0) {
    return '';
  }
  const notes = lines.some((line) => line.includes(RECOMMEND) || line.includes(UNDECIDED))
    ? ['- "추천받기"는 이유와 함께 추천해 주고, "미정"은 확정하지 말고 가정을 밝혀 줘.']
    : [];
  return ['[추가 조건]', ...lines, ...notes].join('\n');
}

/** 처음 만드는 계획이 갖춰야 할 내용. */
export const PLAN_REQUIREMENTS = [
  '[일정 작성 조건]',
  '- 여행 전체 기간의 모든 날짜를 빠짐없이 상세하게 작성해 줘.',
  '- 활동마다 시작과 끝 시각을 적어 줘.',
  '- 이동은 종류 `이동`인 줄로 넣고, 메모에 이동수단과 걸리는 시간을 적어 줘.',
  '- 가까운 곳끼리 묶어 되돌아가지 않는 동선으로 짜 줘.',
  '- 식사와 휴식 시간을 넣어 줘.',
  '- 매일 숙소에서 출발해 숙소로 돌아오는 흐름으로 짜 줘.',
  '- 방문하는 곳은 장소 표에 종류·지도 검색어·설명·영업시간·휴무일·예약 필요 여부와 함께 넣어 줘.',
  '- 일정에 넣지 않은 식당·카페·비 올 때 대안도 지역마다 2~3곳씩 장소 표에 넣어 줘.',
  '- 방문하는 곳은 `## 장소 안내`에 소개·볼거리(식당은 대표 메뉴)·이용 정보·확인일·출처를 써 줘. 답이 길어지면 일정과 장소 표를 먼저 끝내고 안내는 나눠서 줘.',
  '- 확인하지 못한 영업시간·가격·예약 여부는 지어내지 말고 메모에 "미확인"이라고 적어 줘.',
].join('\n');

/** 저장된 빈 일정의 머리에 붙는 작성 규칙. 고치기용 규칙(`EXPORT_RULE_LINES`) 대신 쓴다. */
export const FIRST_PLAN_RULE_LINES: readonly string[] = [
  '> **이 파일을 채우는 규칙 (앱이 다시 읽는다)**',
  '> 1. 결과는 이 파일 전체를 **같은 형식의 markdown 코드 블록 하나**로 낸다(PDF·Word·patch·자체 요약표 금지).',
  '> 2. 위의 머리 줄(`# 여행:`부터 `- 기준revision:`까지)은 한 글자도 바꾸지 않는다.',
  '> 3. 날짜 제목(`### YYYY-MM-DD`)을 그대로 두고, 모든 날짜의 표를 활동으로 채운다. 날짜를 더하지 않는다.',
  '> 4. 새 항목의 ID 칸은 비운다. 이미 ID가 있는 줄은 그대로 둔다.',
  '> 5. 시간은 `HH:MM-HH:MM`(자정 넘김은 `(+1)`)으로 쓴다. 종류는 관광·식사·이동·숙박·쇼핑·기타 중 하나다.',
  '> 6. 일정의 장소 칸에 쓴 곳은 `## 장소` 표에도 같은 이름으로 넣고 지역 칸을 채운다. 링크는 확실한 `https://` 주소만.',
  '> 7. `## 장소` 표의 열은 `| ID | 이름 | 지도 검색어 | 지역 | 설명 | 영업시간 | 링크 | 종류 | 휴무일 | 예약 |`이다. 종류는 관광명소·식당·카페·박물관·미술관·공연장·쇼핑·숙소·교통·기타 중 하나, 지도 검색어는 영어 공식 이름(한국은 한글, 중국 본토는 중국어)이다.',
  '> 8. `## 장소 안내`에는 장소마다 `### 장소 이름`(장소 표와 같은 이름) 아래 `- 소개:`, `- 볼거리:`, `- 이용 정보:`, `- 확인일:`, `- 출처:` 줄을 쓴다. 확인하지 못한 값은 `확인 필요`로 쓰고 지어내지 않는다.',
];

export type FirstPlanRequestInput = {
  brief: string;
  details: PlanDetails;
  /** `exportPlan`으로 만든 빈 일정 글(여행ID·기준계획·기준revision 포함). */
  exportedText: string;
};

export function buildFirstPlanRequest({ brief, details, exportedText }: FirstPlanRequestInput): string {
  return [
    '아래 조건으로 여행 전체 일정을 처음부터 작성해 줘.',
    brief,
    detailSection(details),
    PLAN_REQUIREMENTS,
    '정해지지 않아 꼭 물어야 할 것이 있으면 먼저 묻고, 아니면 바로 아래 빈 일정을 채워 전체를 돌려줘.',
    exportedText,
  ]
    .filter((block) => block !== '')
    .join('\n\n');
}

export type FirstPlanSource = {
  tripName: string;
  startDate: string;
  endDate: string;
  regionNames: string[];
  stays: { name: string; checkIn: string; checkOut: string }[];
  bookings: { type: string; title: string; date: string }[];
};

/** 예약 종류만 본다. 제목으로 고르면 Airbnb 같은 숙소 이름이 항공편이 된다. */
const FLIGHT_PATTERN = /flight|항공|비행|^air$/i;

/** 여행에 이미 저장된 정보를 답의 처음 값으로 만든다. 예약 번호·주소 같은 비공개 값은 쓰지 않는다. */
export function prefillFromTrip(source: FirstPlanSource): { answers: TravelAnswers; details: PlanDetails } {
  const stays = source.stays.map((stay) => `${stay.name} (${stay.checkIn} ~ ${stay.checkOut})`);
  const flights = source.bookings
    .filter((booking) => FLIGHT_PATTERN.test(booking.type))
    .map((booking) => (booking.date ? `${booking.title} (${booking.date})` : booking.title));
  return {
    answers: {
      destination: source.regionNames.join(', ') || source.tripName,
      startDate: source.startDate,
      endDate: source.endDate,
    },
    details: {
      ...(stays.length ? { bookedStays: stays.join('\n') } : {}),
      ...(flights.length ? { bookedFlights: flights.join('\n') } : {}),
    },
  };
}
