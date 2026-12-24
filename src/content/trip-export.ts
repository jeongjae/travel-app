import { Temporal } from '@js-temporal/polyfill';
import type { ContentRevision, FieldRecord, PlanVersion, TimeSpec, TripDataset } from '../contracts/v2/index';
import { actualChains, type ActualRecord } from './field-rules';
import { formatLongDate } from './date-format';
import { displayMemo } from './memo-display';
import { planTimeLabel } from './today-view';
import { recordPhotos, type RecordPhoto } from './record-photo-rules';
import { isProblem, stayRange } from '../plan/manual-stays';

export type ExportOptions = {
  /** 예약 확인번호(privateDetails)·개인 메모 포함 여부. 기본값은 false(제외). */
  includePrivate: boolean;
};

export type PrintableScheduleItem = {
  activityId: string;
  timeLabel: string;
  title: string;
  places: string[];
  summary?: string;
  menuText?: string;
  reservationText?: string;
  executionNote?: string;
  privateNotes: string[];
  bookingSecrets: string[];
};

export type PrintableScheduleStay = {
  stayId: string;
  baseText: string;
  bookingSecret?: string;
};

export type PrintableScheduleDay = {
  dayId: string;
  ordinal: number;
  date: string;
  heading: string;
  title?: string;
  stays: PrintableScheduleStay[];
  items: PrintableScheduleItem[];
  dayNotes: string[];
};

export type PrintableSchedule = {
  tripName: string;
  startDate: string;
  endDate: string;
  days: PrintableScheduleDay[];
  tripNotes: string[];
};

export type IcsExportResult = {
  ics: string;
  includedCount: number;
  skippedUntimedCount: number;
  timeZone?: string;
};

export type SummaryRecordItem = {
  recordId: string;
  title: string;
  outcome: ActualRecord['payload']['outcome'];
  timeLabel: string;
  placeName?: string;
  note?: string;
  photos: RecordPhoto[];
};

export type SummaryDayGroup = {
  date: string;
  heading: string;
  records: SummaryRecordItem[];
  /** 방문 기록이 없는 날은 계획 일정을 대신 보인다(여행 전·중에도 요약이 비지 않게). */
  planned: Pick<PrintableScheduleItem, 'activityId' | 'timeLabel' | 'title' | 'places'>[];
};

export type TripSummaryExport = {
  tripName: string;
  startDate: string;
  endDate: string;
  totalVisits: number;
  totalPhotos: number;
  days: SummaryDayGroup[];
};

function currentPlanOf(trip: TripDataset): PlanVersion {
  return trip.plans.find((p) => p.planVersionId === trip.header.currentPlanVersionId) ?? trip.plans[0];
}

function activeHeadContentMap<K extends ContentRevision['kind']>(trip: TripDataset, kind: K) {
  const activeRevs = new Map<string, string>();
  for (const h of trip.heads) {
    if (h.targetKind === kind && h.status === 'active') {
      activeRevs.set(h.entityId, h.revisionId);
    }
  }
  const map = new Map<string, Extract<ContentRevision, { kind: K }>>();
  for (const c of trip.contents) {
    if (c.kind === kind && activeRevs.get(c.entityId) === c.revisionId) {
      map.set(c.entityId, c as Extract<ContentRevision, { kind: K }>);
    }
  }
  return map;
}

function formatBookingSecret(
  details: { confirmationCode?: string; address?: string; note?: string } | undefined,
): string {
  if (!details) {
    return '';
  }
  return [details.confirmationCode?.trim(), details.address?.trim(), details.note?.trim()].filter(Boolean).join(' · ');
}

function notesFor(records: readonly FieldRecord[], kind: 'trip' | 'day' | 'activity', entityId: string): string[] {
  return records
    .filter(
      (r): r is Extract<FieldRecord, { kind: 'note' }> =>
        r.kind === 'note' && r.payload.targetRef.targetKind === kind && r.payload.targetRef.entityId === entityId,
    )
    .toSorted((a, b) => a.commitSeq - b.commitSeq)
    .map((r) => r.payload.body.trim())
    .filter(Boolean);
}

/**
 * 현재 계획 버전을 인쇄(PDF)용 날짜별 일정 구조로 만든다. 저장 자료는 변경하지 않는다.
 * `includePrivate`가 false이면 예약 확인번호(`privateDetails`)와 개인 메모(`note`)를 제외한다.
 */
export function buildPrintableSchedule(trip: TripDataset, options: ExportOptions): PrintableSchedule {
  const plan = currentPlanOf(trip);
  const places = activeHeadContentMap(trip, 'place');
  const bookings = activeHeadContentMap(trip, 'booking');
  const sortedDays = plan.days.toSorted((a, b) => a.ordinal - b.ordinal);

  const days: PrintableScheduleDay[] = sortedDays.map((day) => {
    const stays: PrintableScheduleStay[] = plan.stays
      .filter((stay) => {
        const range = stayRange(stay);
        if (isProblem(range)) {
          return false;
        }
        return range.checkin <= day.date && (day.date < range.checkout || range.checkin === range.checkout);
      })
      .map((stay) => {
        const booking = stay.bookingId ? bookings.get(stay.bookingId) : undefined;
        const secret = options.includePrivate ? formatBookingSecret(booking?.payload.privateDetails) : '';
        return {
          stayId: stay.stayId,
          baseText: stay.baseText,
          ...(secret ? { bookingSecret: secret } : {}),
        };
      });

    const items: PrintableScheduleItem[] = plan.items
      .filter((item) => item.dayId === day.dayId)
      .toSorted((a, b) => a.order - b.order)
      .map((item) => {
        const placeNames = item.placeLinks.map((link) => places.get(link.placeId)?.payload.name ?? '').filter(Boolean);
        const bookingSecrets = options.includePrivate
          ? item.bookingIds.map((id) => formatBookingSecret(bookings.get(id)?.payload.privateDetails)).filter(Boolean)
          : [];
        const privateNotes = options.includePrivate ? notesFor(trip.records, 'activity', item.activityId) : [];
        return {
          activityId: item.activityId,
          // 날짜는 묶음 제목에 있으므로 화면의 일정 카드처럼 시각만 쓴다.
          timeLabel: planTimeLabel({ start: item.time.start, end: item.time.end }),
          title: item.title,
          places: placeNames,
          ...(displayMemo(item.summary ?? '') ? { summary: displayMemo(item.summary ?? '') } : {}),
          ...(item.menuText?.trim() ? { menuText: item.menuText.trim() } : {}),
          ...(item.reservationText?.trim() ? { reservationText: item.reservationText.trim() } : {}),
          ...(item.executionNote?.trim() ? { executionNote: item.executionNote.trim() } : {}),
          privateNotes,
          bookingSecrets,
        };
      });

    const heading = `${formatLongDate(day.date)} · ${day.ordinal}일차`;
    const customTitle = day.title && day.title !== day.date ? day.title : undefined;
    return {
      dayId: day.dayId,
      ordinal: day.ordinal,
      date: day.date,
      heading,
      ...(customTitle ? { title: customTitle } : {}),
      stays,
      items,
      dayNotes: options.includePrivate ? notesFor(trip.records, 'day', day.dayId) : [],
    };
  });

  return {
    tripName: trip.header.name,
    startDate: trip.header.startDate,
    endDate: trip.header.endDate,
    days,
    tripNotes: options.includePrivate ? notesFor(trip.records, 'trip', trip.header.tripId) : [],
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldIcsLine(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) {
    return line;
  }
  const chunks: string[] = [];
  let current = '';
  for (const ch of line) {
    const limit = chunks.length === 0 ? 75 : 74;
    if (bytes.encode(current + ch).length > limit) {
      chunks.push(current);
      current = ch;
    } else {
      current += ch;
    }
  }
  if (current) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

function formatIcsLocalDateTime(date: string, localTime: string): string {
  const [h, m, s = '00'] = localTime.split(':');
  return `${date.replace(/-/g, '')}T${h.padStart(2, '0')}${m.padStart(2, '0')}${s.slice(0, 2).padStart(2, '0')}`;
}

function addOneHour(date: string, localTime: string): { date: string; localTime: string } {
  const [h, m] = localTime.split(':');
  const next = Temporal.PlainDateTime.from(`${date}T${h.padStart(2, '0')}:${m.padStart(2, '0')}:00`).add({ hours: 1 });
  return {
    date: next.toPlainDate().toString(),
    localTime: `${String(next.hour).padStart(2, '0')}:${String(next.minute).padStart(2, '0')}`,
  };
}

function isTimedSpec(spec: TimeSpec | undefined): spec is Extract<TimeSpec, { precision: 'local' | 'instant' }> {
  return spec?.precision === 'local' || spec?.precision === 'instant';
}

function resolveTimeZone(spec: Extract<TimeSpec, { precision: 'local' | 'instant' }>, fallback?: string) {
  if ('timeZone' in spec && spec.timeZone) {
    return spec.timeZone;
  }
  return fallback;
}

/**
 * 시각이 있는 활동만 iCalendar(.ics) 파일 문자열로 내보낸다.
 * 여행 시간대(또는 활동 시간대)를 TZID에 반영하고, 시각 없는 활동 건수를 함께 돌려준다.
 */
export function buildTripIcs(trip: TripDataset, options: ExportOptions): IcsExportResult {
  const plan = currentPlanOf(trip);
  const places = activeHeadContentMap(trip, 'place');
  const bookings = activeHeadContentMap(trip, 'booking');
  const defaultTz = trip.header.defaultTimeZone;
  const dayById = new Map(plan.days.map((d) => [d.dayId, d]));
  const sortedItems = plan.items.toSorted((a, b) => {
    const da = dayById.get(a.dayId)?.ordinal ?? 0;
    const db = dayById.get(b.dayId)?.ordinal ?? 0;
    return da - db || a.order - b.order;
  });

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//travel-app//Trip Export//KO',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(trip.header.name)}`,
  ];
  if (defaultTz) {
    lines.push(`X-WR-TIMEZONE:${escapeIcsText(defaultTz)}`);
  }

  let includedCount = 0;
  let skippedUntimedCount = 0;
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;

  for (const item of sortedItems) {
    if (!isTimedSpec(item.time.start)) {
      skippedUntimedCount += 1;
      continue;
    }
    includedCount += 1;
    const start = item.time.start;
    const tz = resolveTimeZone(start, defaultTz);
    const startValue = formatIcsLocalDateTime(start.date, start.localTime);
    const endSpec = isTimedSpec(item.time.end) ? item.time.end : undefined;
    const endParts = endSpec
      ? { date: endSpec.date, localTime: endSpec.localTime }
      : addOneHour(start.date, start.localTime);
    const endValue = formatIcsLocalDateTime(endParts.date, endParts.localTime);

    const placeNames = item.placeLinks.map((link) => places.get(link.placeId)?.payload.name ?? '').filter(Boolean);
    const descParts: string[] = [];
    const summary = displayMemo(item.summary ?? '');
    if (summary) {
      descParts.push(summary);
    }
    if (item.menuText?.trim()) {
      descParts.push(`식사·메뉴: ${item.menuText.trim()}`);
    }
    if (item.reservationText?.trim()) {
      descParts.push(`예약: ${item.reservationText.trim()}`);
    }
    if (item.executionNote?.trim()) {
      descParts.push(item.executionNote.trim());
    }
    if (options.includePrivate) {
      for (const id of item.bookingIds) {
        const secret = formatBookingSecret(bookings.get(id)?.payload.privateDetails);
        if (secret) {
          descParts.push(`예약 확인정보: ${secret}`);
        }
      }
      for (const note of notesFor(trip.records, 'activity', item.activityId)) {
        descParts.push(`메모: ${note}`);
      }
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${item.activityId}@travel-app`);
    lines.push(`DTSTAMP:${stamp}`);
    if (tz) {
      lines.push(`DTSTART;TZID=${tz}:${startValue}`);
      lines.push(`DTEND;TZID=${tz}:${endValue}`);
    } else {
      lines.push(`DTSTART:${startValue}`);
      lines.push(`DTEND:${endValue}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
    if (placeNames.length > 0) {
      lines.push(`LOCATION:${escapeIcsText(placeNames.join(', '))}`);
    }
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return {
    ics: `${lines.map(foldIcsLine).join('\r\n')}\r\n`,
    includedCount,
    skippedUntimedCount,
    ...(defaultTz ? { timeZone: defaultTz } : {}),
  };
}

function actualDateKey(record: ActualRecord): string {
  const date = record.payload.time.start.date;
  return date ?? 'unknown';
}

function actualClock(record: ActualRecord): string {
  const start = record.payload.time.start;
  if (start.precision === 'local' || start.precision === 'instant') {
    return start.localTime.slice(0, 5);
  }
  return '시각 미상';
}

/**
 * 방문·예정 외 기록(정정 체인은 최신본만)과 기록 사진을 날짜별로 모은 여행 요약 구조를 만든다.
 * `includePrivate`가 false이면 개인 기록 메모(`payload.note`)는 제외한다.
 */
export function buildTripSummary(trip: TripDataset, options: ExportOptions): TripSummaryExport {
  const places = activeHeadContentMap(trip, 'place');
  const latestRecords = actualChains(trip.records)
    .map((chain) => chain.at(-1)!)
    .filter((record) => record.payload.outcome !== 'skipped');
  const groups = new Map<string, SummaryRecordItem[]>();
  let totalPhotos = 0;

  for (const latest of latestRecords) {
    const dateKey = actualDateKey(latest);
    const photos = recordPhotos(trip.records, trip.contents, trip.heads, latest.recordId);
    totalPhotos += photos.length;
    const placeId = latest.payload.placeRef?.entityId;
    const placeName = placeId ? places.get(placeId)?.payload.name : undefined;
    const note = options.includePrivate ? latest.payload.note.trim() : '';
    const item: SummaryRecordItem = {
      recordId: latest.recordId,
      title: latest.payload.title,
      outcome: latest.payload.outcome,
      timeLabel: actualClock(latest),
      ...(placeName ? { placeName } : {}),
      ...(note ? { note } : {}),
      photos,
    };
    const bucket = groups.get(dateKey) ?? [];
    bucket.push(item);
    groups.set(dateKey, bucket);
  }

  // 비공개 내용이 섞이지 않도록 계획은 시각·제목·장소만 옮긴다.
  const plannedByDate = new Map(
    buildPrintableSchedule(trip, { includePrivate: false }).days.map((day) => [
      day.date,
      day.items.map(({ activityId, timeLabel, title, places }) => ({ activityId, timeLabel, title, places })),
    ]),
  );
  for (const [date, items] of plannedByDate) {
    if (items.length && !groups.has(date)) {
      groups.set(date, []);
    }
  }

  const keys = [...groups.keys()].toSorted((a, b) => {
    if (a === 'unknown') {
      return 1;
    }
    if (b === 'unknown') {
      return -1;
    }
    return a.localeCompare(b);
  });

  const days: SummaryDayGroup[] = keys.map((key) => ({
    date: key,
    heading: key === 'unknown' ? '날짜 미상 기록' : formatLongDate(key),
    records: (groups.get(key) ?? []).toSorted((a, b) => a.timeLabel.localeCompare(b.timeLabel)),
    planned: groups.get(key)?.length ? [] : (plannedByDate.get(key) ?? []),
  }));

  return {
    tripName: trip.header.name,
    startDate: trip.header.startDate,
    endDate: trip.header.endDate,
    totalVisits: latestRecords.length,
    totalPhotos,
    days,
  };
}
