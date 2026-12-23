import { Temporal } from '@js-temporal/polyfill';
import { timeSpecSchema, type PlanVersion, type TimeSpec } from '../contracts/v2';

/**
 * 순서나 길이를 바꿨을 때 같은 날짜의 다른 일정 시각을 계산한다(12/23 사용자 결정: 미리보기 후 적용).
 * 저장은 하지 않는다. 화면이 결과를 보여 주고, 사용자가 고른 것만 저장한다.
 *
 * - 순서 변경: 길이는 일정을 따라가고 일정 사이의 빈 시간은 자리에 남는다.
 * - 길이 변경: 뒤 일정만 같은 만큼 밀거나 당긴다. 고정 일정에서 멈춘다.
 * - 고정 일정(예약·예약 안내·방문 기록·시간대가 다른 이동)은 옮기지 않는다.
 */

type PlanItem = PlanVersion['items'][number];
type ItemTime = PlanItem['time'];

export type TimeChange = { activityId: string; title: string; before: ItemTime; after: ItemTime };

export type Retiming = {
  changes: TimeChange[];
  /** 고정이라 옮기지 않은 일정의 제목. */
  kept: string[];
  /** 자정을 넘기게 되어 옮기지 않은 일정의 제목. */
  pastMidnight: string[];
};

const MINUTES_PER_DAY = 24 * 60;

type Span = { start: number; end?: number };

function minutesFrom(dayDate: string, spec: TimeSpec | undefined): number | undefined {
  if (spec?.precision !== 'local') {
    return undefined;
  }
  const days = Temporal.PlainDate.from(dayDate).until(spec.date, { largestUnit: 'day' }).days;
  const [hours, minutes] = spec.localTime.split(':').map(Number);
  return days * MINUTES_PER_DAY + hours * 60 + minutes;
}

function spanOf(item: PlanItem, dayDate: string): Span | undefined {
  const start = minutesFrom(dayDate, item.time.start);
  if (start === undefined) {
    return undefined;
  }
  const end = minutesFrom(dayDate, item.time.end);
  return end === undefined ? { start } : { start, end };
}

/** 시작과 끝의 시간대가 다르면 벽시계 차이가 길이가 아니므로 옮기지 않는다. */
function crossesZones({ time: { start, end } }: PlanItem) {
  return start.precision === 'local' && end?.precision === 'local' && start.timeZone !== end.timeZone;
}

export function isFixed(item: PlanItem, recorded: ReadonlySet<string>) {
  return (
    item.bookingIds.length > 0 ||
    Boolean(item.reservationText?.trim()) ||
    recorded.has(item.activityId) ||
    crossesZones(item)
  );
}

function shiftedSpec(spec: TimeSpec, dayDate: string, minute: number): TimeSpec {
  if (spec.precision !== 'local') {
    return spec;
  }
  const date = Temporal.PlainDate.from(dayDate)
    .add({ days: Math.floor(minute / MINUTES_PER_DAY) })
    .toString();
  const inDay = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const localTime = `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
  return { ...spec, date, localTime };
}

/**
 * 시작을 `start`로 옮긴 시간. 길이는 그대로다. 시작이 그날을 벗어나거나, 원래 자정을 넘지 않던 일정의
 * 끝이 자정을 넘거나, 없는 현지 시각(서머타임)이면 `undefined`.
 */
function movedTime(item: PlanItem, dayDate: string, span: Span, start: number): ItemTime | undefined {
  if (start < 0 || start >= MINUTES_PER_DAY) {
    return undefined;
  }
  const end = span.end === undefined ? undefined : start + (span.end - span.start);
  if (end !== undefined && span.end! < MINUTES_PER_DAY && end >= MINUTES_PER_DAY) {
    return undefined;
  }
  const next: ItemTime = { start: shiftedSpec(item.time.start, dayDate, start) };
  if (item.time.end) {
    next.end = end === undefined ? item.time.end : shiftedSpec(item.time.end, dayDate, end);
  }
  const valid = [next.start, next.end].every((spec) => !spec || timeSpecSchema.safeParse(spec).success);
  return valid ? next : undefined;
}

function emptyResult(): Retiming {
  return { changes: [], kept: [], pastMidnight: [] };
}

function record(result: Retiming, item: PlanItem, dayDate: string, span: Span, start: number) {
  if (start === span.start) {
    return true;
  }
  const after = movedTime(item, dayDate, span, start);
  if (!after) {
    result.pastMidnight.push(item.title);
    return false;
  }
  result.changes.push({ activityId: item.activityId, title: item.title, before: item.time, after });
  return true;
}

/**
 * 순서를 바꾼 뒤의 시각. `before`와 `after`는 같은 날짜의 같은 일정들이다.
 * 시각이 없는 일정은 계산에서 빼고, 순서가 달라진 구간 밖은 건드리지 않는다.
 */
export function retimeForOrder(
  before: readonly PlanItem[],
  after: readonly PlanItem[],
  dayDate: string,
  recorded: ReadonlySet<string>,
): Retiming {
  const result = emptyResult();
  const timed = (items: readonly PlanItem[]) => items.filter((item) => spanOf(item, dayDate));
  const oldItems = timed(before);
  const newItems = timed(after);
  const differs = (item: PlanItem, index: number) => item.activityId !== newItems[index]?.activityId;
  const first = oldItems.findIndex(differs);
  if (first === -1 || oldItems.length !== newItems.length) {
    return result;
  }
  const last = oldItems.findLastIndex(differs);
  const slots = oldItems.map((item) => spanOf(item, dayDate)!);
  const range = slots.slice(first, last + 1);
  // 길이를 모르는 일정이 있으면 빈 시간을 셀 수 없으므로 시작 시각만 자리끼리 바꾼다.
  const startsOnly = range.some((span) => span.end === undefined);
  let cursor = slots[first].start;
  for (let index = first; index <= last; index += 1) {
    const item = newItems[index];
    const span = spanOf(item, dayDate)!;
    const gap = index < last && !startsOnly ? slots[index + 1].start - slots[index].end! : 0;
    if (isFixed(item, recorded)) {
      result.kept.push(item.title);
      // 자리를 지킨 고정 일정 뒤는 그 끝에서 이어 간다. 사용자가 옮긴 고정 일정은 계산에 넣지 않는다.
      if (oldItems[index].activityId === item.activityId && !startsOnly) {
        cursor = span.end! + gap;
      }
      continue;
    }
    const start = startsOnly ? slots[index].start : cursor;
    record(result, item, dayDate, span, start);
    if (!startsOnly) {
      cursor = start + (span.end! - span.start) + gap;
    }
  }
  return result;
}

/**
 * 한 일정의 시간을 고친 뒤 뒤 일정이 따라갈 시각. `items`는 고치기 전의 그날 일정(화면 순서)이다.
 * 끝이 있던 일정은 끝이 움직인 만큼, 아니면 시작이 움직인 만큼 민다.
 */
export function retimeForEdit(
  items: readonly PlanItem[],
  edited: PlanItem,
  dayDate: string,
  recorded: ReadonlySet<string>,
): Retiming {
  const result = emptyResult();
  const index = items.findIndex((item) => item.activityId === edited.activityId);
  const oldSpan = index === -1 ? undefined : spanOf(items[index], dayDate);
  const newSpan = spanOf(edited, dayDate);
  if (!oldSpan || !newSpan) {
    return result;
  }
  const delta =
    oldSpan.end !== undefined && newSpan.end !== undefined ? newSpan.end - oldSpan.end : newSpan.start - oldSpan.start;
  // 앞 일정보다 일찍 시작하게 고친 것은 자리를 옮기는 수정이므로 뒤 일정을 끌고 가지 않는다.
  const previous = items
    .slice(0, index)
    .map((item) => spanOf(item, dayDate))
    .findLast((span) => span !== undefined);
  if (delta === 0 || (previous && newSpan.start < previous.start)) {
    return result;
  }
  for (const item of items.slice(index + 1)) {
    const span = spanOf(item, dayDate);
    if (!span) {
      continue;
    }
    if (isFixed(item, recorded)) {
      result.kept.push(item.title);
      break;
    }
    if (!record(result, item, dayDate, span, span.start + delta)) {
      break;
    }
  }
  return result;
}

/** 시각 변경을 일정에 반영한 사본. */
export function withTimes(items: readonly PlanItem[], changes: readonly TimeChange[]): PlanItem[] {
  return items.map((item) => {
    const change = changes.find((entry) => entry.activityId === item.activityId);
    return change ? { ...item, time: change.after } : item;
  });
}

/** 미리보기를 만든 뒤 다른 저장으로 시각이 달라졌으면 적용하지 않는다. */
export function assertUnchanged(items: readonly PlanItem[], changes: readonly TimeChange[]) {
  for (const change of changes) {
    const current = items.find((item) => item.activityId === change.activityId);
    if (!current || JSON.stringify(current.time) !== JSON.stringify(change.before)) {
      throw new Error('방금 다른 저장이 있었습니다. 다시 눌러 주세요');
    }
  }
}

/** 시작 시각을 옮겼을 때 길이를 지키는 종료 시각(`HH:MM`). */
export function followingEndClock(oldStart: string, oldEnd: string, newStart: string) {
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  const end = (minutes(newStart) + minutes(oldEnd) - minutes(oldStart) + 2 * MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

/** 화면 순서대로 놓았을 때 앞 일정과 겹치거나 시각이 거꾸로인 곳. */
export function overlapWarnings(items: readonly PlanItem[], dayDate: string): string[] {
  const warnings: string[] = [];
  let previous: { title: string; span: Span } | undefined;
  for (const item of items) {
    const span = spanOf(item, dayDate);
    if (!span) {
      continue;
    }
    if (previous) {
      const overlap = (previous.span.end ?? previous.span.start) - span.start;
      if (span.start < previous.span.start) {
        warnings.push(`‘${item.title}’ 시각이 앞의 ‘${previous.title}’보다 이릅니다.`);
      } else if (overlap > 0) {
        warnings.push(`‘${previous.title}’와(과) ‘${item.title}’이(가) ${overlap}분 겹칩니다.`);
      }
    }
    previous = { title: item.title, span };
  }
  return warnings;
}
