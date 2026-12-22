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

const ZONE_CITIES: Record<string, string> = {
  'Asia/Tokyo': '도쿄',
  'Asia/Seoul': '서울',
  'Asia/Osaka': '오사카',
  'Asia/Sapporo': '삿포로',
  'Asia/Taipei': '타이베이',
  'Asia/Hong_Kong': '홍콩',
  'Asia/Bangkok': '방콕',
  'Asia/Singapore': '싱가포르',
  'Europe/Paris': '파리',
  'Europe/Madrid': '마드리드',
  'Europe/Barcelona': '바르셀로나',
  'Europe/London': '런던',
  'Europe/Rome': '로마',
  'America/New_York': '뉴욕',
  'America/Los_Angeles': '로스앤젤레스',
};

/** IANA 시간대 ID(`Asia/Tokyo`)를 `도쿄 시각`처럼 사람이 읽는 도시 시각 표기로 바꾼다. */
export function zoneDisplayLabel(timeZone?: string): string {
  if (!timeZone) {
    return '';
  }
  const trimmed = timeZone.trim();
  const mapped = ZONE_CITIES[trimmed];
  if (mapped) {
    return `${mapped} 시각`;
  }
  const parts = trimmed.split('/');
  const city = parts.at(-1)?.replaceAll('_', ' ') ?? trimmed;
  return `${city} 시각`;
}

/** 도시 이름(`도쿄`, `도쿄 시각`) 또는 IANA ID를 저장용 IANA 시간대로 해석한다. */
export function resolveTimeZoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  const normalized = trimmed.replace(/\s*시각$/, '');
  const match = Object.entries(ZONE_CITIES).find(([, city]) => city === normalized);
  return match ? match[0] : trimmed;
}
