import { z } from 'zod';
import { MAX_INPUT_CHARS, MAX_INPUT_LINES, splitSourceLines } from '../../plan-import/input-text.ts';
import { date, id, instant, positive, text } from './primitives.ts';

/**
 * 준비 자료 저장 계약(T-P2-2a). 보관함 항목은 공간 단위, 준비 기록은 여행 단위다.
 * `spaceId`는 다른 표와 같이 저장 행에만 붙고 계약·백업 행에는 없다.
 *
 * 선택지 목록은 `src/plan-import/travel-brief.ts`와 같아야 한다(시험이 같은지 검사한다).
 * 계약이 화면 모듈(`?raw` 문서를 읽는 안내문)을 끌어오지 않도록 여기에 다시 적는다.
 */
export const PREP_PACE_OPTIONS = ['여유', '보통', '알차게'] as const;
export const PREP_INTEREST_OPTIONS = ['관광', '휴식', '미식', '자연', '문화예술', '쇼핑', '체험'] as const;
export const PREP_COMPANION_OPTIONS = ['혼자', '부부', '연인', '가족', '친구'] as const;
export const PREP_VISIT_OPTIONS = ['처음', '재방문'] as const;
export const PREP_TRANSPORT_OPTIONS = ['도보+대중교통', '렌터카', '택시', '혼합'] as const;
export const PREP_STAY_TYPE_OPTIONS = ['호텔', '료칸', '전통 숙소', '리조트', '아파트형', '게스트하우스'] as const;
export const PREP_STAY_PRIORITY_OPTIONS = ['교통', '관광지 접근', '조용함', '가격'] as const;

/** 가이드 항목 상한(`MAX_GUIDE_ITEMS`)과 같다. 고른 것은 항목마다 하나뿐이다. */
export const PREP_MAX_SELECTIONS = 200;
export const PREP_MAX_NAME = 200;
export const PREP_MAX_SHORT_TEXT = 200;
export const PREP_MAX_NOTES = 4_000;
export const PREP_MAX_HEADCOUNT = 1_000;

const shortText = z.string().max(PREP_MAX_SHORT_TEXT);
const many = <T extends readonly [string, ...string[]]>(options: T) =>
  z
    .array(z.enum(options))
    .max(options.length)
    .refine((values) => new Set(values).size === values.length, '같은 선택지가 두 번 있습니다.');

/** 취향 8칸. `pickLastAnswers`가 남기는 칸과 같다. 여행지·날짜·방문·메모는 받지 않는다. */
const preferenceShape = {
  interests: many(PREP_INTEREST_OPTIONS).optional(),
  pace: z.enum(PREP_PACE_OPTIONS).optional(),
  budget: shortText.optional(),
  companion: z.enum(PREP_COMPANION_OPTIONS).optional(),
  headcount: positive.max(PREP_MAX_HEADCOUNT).optional(),
  transport: z.enum(PREP_TRANSPORT_OPTIONS).optional(),
  stayTypes: many(PREP_STAY_TYPE_OPTIONS).optional(),
  stayPriorities: many(PREP_STAY_PRIORITY_OPTIONS).optional(),
};
export const prepPreferenceAnswersSchema = z.strictObject(preferenceShape);

/** 준비 초안(`PrepDraft.answers`)의 답 전체. */
export const prepAnswersSchema = z
  .strictObject({
    ...preferenceShape,
    destination: shortText.optional(),
    startDate: date.optional(),
    endDate: date.optional(),
    visit: z.enum(PREP_VISIT_OPTIONS).optional(),
    notes: z.string().max(PREP_MAX_NOTES).optional(),
  })
  .refine((a) => !a.startDate || !a.endDate || a.startDate <= a.endDate, {
    path: ['endDate'],
    message: '기간 역순입니다.',
  });

/** 가이드 원문. 한도는 가이드 해석 한도(글자·줄)와 같다. */
export const prepGuideTextSchema = z
  .string()
  .max(MAX_INPUT_CHARS)
  .refine((value) => splitSourceLines(value).length <= MAX_INPUT_LINES, `줄이 ${MAX_INPUT_LINES}줄을 넘습니다.`);

/** 항목 key → 고른 상태(`Selections`). */
export const prepSelectionsSchema = z
  .record(z.string().min(1).max(PREP_MAX_SHORT_TEXT), z.enum(['must', 'interest', 'exclude']))
  .refine((value) => Object.keys(value).length <= PREP_MAX_SELECTIONS, `고른 것은 ${PREP_MAX_SELECTIONS}개까지입니다.`);

export const prepLibraryEntrySchema = z
  .strictObject({
    entryId: id,
    revision: positive,
    name: text.max(PREP_MAX_NAME).refine((value) => value.trim() !== '', '이름이 비어 있습니다.'),
    destination: text.max(PREP_MAX_SHORT_TEXT),
    guideText: prepGuideTextSchema,
    selections: prepSelectionsSchema,
    answers: prepPreferenceAnswersSchema,
    createdAt: instant,
    updatedAt: instant,
  })
  .refine((entry) => entry.createdAt <= entry.updatedAt, {
    path: ['updatedAt'],
    message: '수정 시각이 만든 시각보다 앞섭니다.',
  });

export const tripPrepRecordSchema = z.strictObject({
  tripId: id,
  recordId: id,
  recordedAt: instant,
  answers: prepAnswersSchema,
  destination: shortText,
  guideText: prepGuideTextSchema,
  selections: prepSelectionsSchema,
});

/** 명령 입력. 저장 시각은 저장소가 정하므로 호출자 지문에 넣지 않는다. */
export const tripPrepRecordInputSchema = tripPrepRecordSchema.omit({ recordedAt: true });

/** 보관함 저장·덮어쓰기 입력. 이름·판·시각은 저장소가 다룬다. */
export const prepLibraryContentSchema = z.strictObject({
  destination: prepLibraryEntrySchema.shape.destination,
  guideText: prepGuideTextSchema,
  selections: prepSelectionsSchema,
  answers: prepPreferenceAnswersSchema,
});

export type PrepPreferenceAnswers = z.infer<typeof prepPreferenceAnswersSchema>;
export type PrepAnswers = z.infer<typeof prepAnswersSchema>;
export type PrepLibraryEntry = z.infer<typeof prepLibraryEntrySchema>;
export type PrepLibraryContent = z.infer<typeof prepLibraryContentSchema>;
export type TripPrepRecord = z.infer<typeof tripPrepRecordSchema>;
export type TripPrepRecordInput = z.infer<typeof tripPrepRecordInputSchema>;
