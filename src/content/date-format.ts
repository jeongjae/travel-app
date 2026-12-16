import { Temporal } from '@js-temporal/polyfill';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function parsePlainDate(date: string): Temporal.PlainDate | null {
  try {
    return Temporal.PlainDate.from(date);
  } catch {
    return null;
  }
}

function twoDigits(value: number) {
  return String(value).padStart(2, '0');
}

/** 긴 날짜 표기: `10월 31일 (토)` (연도가 다르면 `2026년 10월 31일 (토)`). */
export function formatLongDate(date: string, options?: { showYear?: boolean }): string {
  const parsed = parsePlainDate(date);
  if (!parsed) {
    return date;
  }
  const weekday = WEEKDAYS[parsed.dayOfWeek - 1];
  const prefix = options?.showYear ? `${parsed.year}년 ` : '';
  return `${prefix}${parsed.month}월 ${parsed.day}일 (${weekday})`;
}

/** 날짜 칩·짧은 표기: `10/31 토`. */
export function formatChipDate(date: string): string {
  const parsed = parsePlainDate(date);
  if (!parsed) {
    return date;
  }
  return `${parsed.month}/${parsed.day} ${WEEKDAYS[parsed.dayOfWeek - 1]}`;
}

/** 기간 표기: `10월 31일 ~ 11월 2일` (해를 넘기면 연도 포함). */
export function formatDateRange(startDate: string, endDate: string): string {
  const start = parsePlainDate(startDate);
  const end = parsePlainDate(endDate);
  if (!start || !end) {
    return [startDate, endDate].filter(Boolean).join(' ~ ');
  }
  if (start.year !== end.year) {
    return `${start.year}년 ${start.month}월 ${start.day}일 ~ ${end.year}년 ${end.month}월 ${end.day}일`;
  }
  return `${start.month}월 ${start.day}일 ~ ${end.month}월 ${end.day}일`;
}

/** 24시간 날짜+시각 표기: `10/31 13:30`. */
export function formatDateTime24(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const yearPrefix = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}/`;
  return `${yearPrefix}${date.getMonth() + 1}/${date.getDate()} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

/** 24시간 시각 표기: `13:30`. */
export function formatTime24(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}
