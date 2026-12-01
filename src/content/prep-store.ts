import {
  prepAnswersSchema,
  prepPreferenceAnswersSchema,
  PREP_MAX_SHORT_TEXT,
  type PrepAnswers,
  type PrepLibraryContent,
  type PrepLibraryEntry,
  type PrepPreferenceAnswers,
  type TripPrepRecord,
  type TripPrepRecordInput,
} from '../contracts/v2/index';
import { guideOf, type PrepState } from '../guide-import/draft';
import type { PrepFileResult } from '../guide-import/prep-file';
import { countByChoice, pruneSelections } from '../guide-import/selection';
import { pickLastAnswers } from '../plan-import/prep-helpers';
import type { TravelAnswers } from '../plan-import/travel-brief';

/** 화면(준비 초안)과 저장 계약(보관함·준비 기록) 사이의 변환. 저장 규칙은 계약이 정하고 여기서는 맞춰 넣기만 한다. */

export type ReadyPrepFile = Extract<PrepFileResult, { accepted: true }>;

function shortText(value: string | undefined) {
  const trimmed = (value ?? '').trim();
  return trimmed.slice(0, PREP_MAX_SHORT_TEXT);
}

/** 계약에 맞지 않는 칸은 버린다(빈 글·선택지 밖·잘못된 날짜 등). 기간이 거꾸로면 끝 날짜를 버린다. */
export function cleanAnswers(answers: TravelAnswers): PrepAnswers {
  const kept: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
      continue;
    }
    if (prepAnswersSchema.safeParse({ [key]: value }).success) {
      kept[key] = value;
    }
  }
  const whole = prepAnswersSchema.safeParse(kept);
  if (whole.success) {
    return whole.data;
  }
  delete kept.endDate;
  return prepAnswersSchema.parse(kept);
}

/** 취향 8칸만(보관함 규칙). 예산 글은 길이 한도에 맞춘다. */
export function preferenceAnswers(answers: Record<string, unknown>): PrepPreferenceAnswers {
  const last = pickLastAnswers(answers);
  const budget = last.budget ? shortText(last.budget) : undefined;
  return prepPreferenceAnswersSchema.parse({ ...last, ...(budget ? { budget } : {}) });
}

/** 보관함·파일 이름에 쓰는 목적지: 가이드의 목적지, 없으면 답의 여행지. */
export function destinationOf(prep: PrepState) {
  return shortText(prep.guide?.destination ?? prep.answers.destination);
}

export function defaultLibraryName(prep: PrepState, today: string) {
  const destination = destinationOf(prep);
  return destination ? `${destination} ${today}` : today;
}

/** 지금 준비 초안 → 보관함 내용. 가이드 원문이 없으면 저장하지 않는다. */
export function libraryContentFromPrep(prep: PrepState): PrepLibraryContent | undefined {
  const destination = destinationOf(prep);
  if (prep.guideText.trim() === '' || destination === '') {
    return undefined;
  }
  return {
    destination,
    guideText: prep.guideText,
    selections: prep.selections,
    answers: preferenceAnswers(prep.answers as Record<string, unknown>),
  };
}

/** 보관함 한 건 → 준비 초안 모양(파일로 저장할 때 씀). 여행지·날짜는 없다. */
export function prepStateFromEntry(entry: PrepLibraryEntry): PrepState {
  const guide = guideOf(entry.guideText);
  return {
    answers: entry.answers,
    guideText: guide ? entry.guideText : '',
    guide,
    selections: guide ? pruneSelections(entry.selections, guide.items) : {},
  };
}

/** 보관함 한 건 → P2-1 미리보기가 받는 모양. 같은 미리보기·체크·덮어쓰기 확인을 그대로 쓴다. */
export function prepFileFromEntry(entry: PrepLibraryEntry): ReadyPrepFile | undefined {
  const state = prepStateFromEntry(entry);
  if (!state.guide) {
    return undefined;
  }
  const kept = Object.keys(state.selections).length;
  return {
    accepted: true,
    destination: state.guide.destination,
    guideText: state.guideText,
    items: state.guide.items,
    selections: state.selections,
    counts: countByChoice(state.selections, state.guide.items),
    dropped: Object.keys(entry.selections).length - kept,
    answers: pickLastAnswers(entry.answers),
  };
}

/** 준비 초안이 비어 있지 않은지(답 한 칸이라도, 또는 가이드). */
export function hasDraftContent(prep: PrepState | undefined): prep is PrepState {
  if (!prep) {
    return false;
  }
  return prep.guideText.trim() !== '' || Object.keys(cleanAnswers(prep.answers)).length > 0;
}

/** 새 여행에 함께 남길 준비 기록(명령 입력). */
export function prepRecordInput(prep: PrepState, tripId: string, recordId: string): TripPrepRecordInput {
  return {
    tripId,
    recordId,
    destination: destinationOf(prep),
    guideText: prep.guide ? prep.guideText : '',
    selections: prep.guide ? prep.selections : {},
    answers: cleanAnswers(prep.answers),
  };
}

/** 여행의 준비 기록 → 보관함 내용(취향 8칸만). */
export function libraryContentFromRecord(record: TripPrepRecord): PrepLibraryContent {
  return {
    destination: shortText(record.destination || record.answers.destination) || '목적지 없음',
    guideText: record.guideText,
    selections: record.selections,
    answers: preferenceAnswers(record.answers),
  };
}

/** 여행의 준비 기록 → 준비 초안(답 전체). */
export function prepStateFromRecord(record: TripPrepRecord): PrepState {
  const guide = guideOf(record.guideText);
  return {
    answers: { ...record.answers } as TravelAnswers,
    guideText: guide ? record.guideText : '',
    guide,
    selections: guide ? pruneSelections(record.selections, guide.items) : {},
  };
}

/** 저장소의 판 충돌·없어짐(다른 창에서 바뀜). */
export function isStaleError(error: unknown) {
  return error instanceof Error && /^(CONFLICT|NOT_FOUND):/.test(error.message);
}

export function localToday() {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
