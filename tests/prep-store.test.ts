import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  prepLibraryContentSchema,
  tripPrepRecordInputSchema,
  type PrepLibraryEntry,
  type TripPrepRecord,
} from '../src/contracts/v2';
import { guideOf, type PrepState } from '../src/guide-import/draft';
import {
  cleanAnswers,
  defaultLibraryName,
  hasDraftContent,
  libraryContentFromPrep,
  libraryContentFromRecord,
  prepFileFromEntry,
  prepRecordInput,
  prepStateFromRecord,
} from '../src/content/prep-store';

const GUIDE = readFileSync(new URL('./fixtures/guide-format/hakodate.md', import.meta.url), 'utf8');
const guide = guideOf(GUIDE)!;
const [first, second] = guide.items;

const draft = (patch: Partial<PrepState> = {}): PrepState => ({
  answers: {
    destination: '하코다테',
    startDate: '2027-01-02',
    endDate: '2027-01-05',
    interests: ['미식'],
    budget: '100만원',
    visit: '처음',
    notes: '아침 시장',
  },
  guideText: GUIDE,
  guide,
  selections: { [first.key]: 'must', [second.key]: 'exclude' },
  ...patch,
});

describe('준비 초안 ↔ 저장 계약 변환', () => {
  it('보관함 내용은 취향 8칸만 담고 가이드가 없으면 만들지 않는다', () => {
    const content = libraryContentFromPrep(draft())!;
    expect(prepLibraryContentSchema.parse(content)).toEqual(content);
    expect(content.destination).toBe('일본 하코다테');
    expect(content.answers).toEqual({ interests: ['미식'], budget: '100만원' });
    expect(libraryContentFromPrep(draft({ guideText: '', guide: undefined }))).toBeUndefined();
    expect(defaultLibraryName(draft(), '2026-12-01')).toBe('일본 하코다테 2026-12-01');
  });

  it('준비 기록 입력은 답 전체를 담고 계약에 맞지 않는 칸은 버린다', () => {
    const input = prepRecordInput(draft(), 'trip-1', 'rec-1');
    expect(tripPrepRecordInputSchema.parse(input)).toEqual(input);
    expect(input.answers.notes).toBe('아침 시장');
    expect(
      cleanAnswers({ destination: '', startDate: '2027-01-05', endDate: '2027-01-02', pace: '빠름', interests: [] }),
    ).toEqual({ startDate: '2027-01-05' });
    expect(hasDraftContent(undefined)).toBe(false);
    expect(hasDraftContent({ answers: { destination: ' ' }, guideText: '', guide: undefined, selections: {} })).toBe(
      true,
    );
    expect(hasDraftContent({ answers: {}, guideText: '', guide: undefined, selections: {} })).toBe(false);
  });

  it('보관함 한 건을 P2-1 미리보기 모양으로 바꾼다', () => {
    const entry: PrepLibraryEntry = {
      entryId: 'e',
      revision: 1,
      name: 'n',
      ...libraryContentFromPrep(draft())!,
      selections: { [first.key]: 'must', [second.key]: 'exclude', missing: 'interest' },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const file = prepFileFromEntry(entry)!;
    expect(file.items).toHaveLength(guide.items.length);
    expect(file.counts).toEqual({ must: 1, interest: 0, exclude: 1 });
    expect(file.dropped).toBe(1);
    expect(file.answers).toEqual({ interests: ['미식'], budget: '100만원' });
    expect(prepFileFromEntry({ ...entry, guideText: '' })).toBeUndefined();
  });

  it('준비 기록에서 보관함(8칸)·초안(답 전체)으로 옮긴다', () => {
    const record: TripPrepRecord = {
      ...prepRecordInput(draft(), 'trip-1', 'rec-1'),
      recordedAt: '2026-12-01T00:00:00Z',
    };
    expect(libraryContentFromRecord(record).answers).toEqual({ interests: ['미식'], budget: '100만원' });
    const state = prepStateFromRecord(record);
    expect(state.answers.startDate).toBe('2027-01-02');
    expect(state.selections).toEqual(draft().selections);
    expect(libraryContentFromRecord({ ...record, destination: '', guideText: '' }).destination).toBe('하코다테');
  });
});
