import type { ContentRevision, PlanVersion, TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { formatLongDate } from './date-format';
import { command } from './ui';

export type BookingContent = Extract<ContentRevision, { kind: 'booking' }>;
export type TaskContent = Extract<ContentRevision, { kind: 'task' }>;

type Stored = 'commitSeq' | 'recordedAt' | 'actor';
/** 저장 전 예약·할 일(기록 순번·시각은 저장소가 붙인다). */
export type NewBooking = Omit<BookingContent, Stored>;
export type NewTask = Omit<TaskContent, Stored>;

export const BOOKING_TYPES = ['항공', '숙소', '교통', '티켓', '식당', '기타'] as const;

export type BookingFields = {
  type: string;
  title: string;
  date: string;
  time: string;
  status: string;
  confirmationCode: string;
  officialUrl: string;
  note: string;
};

function identity(tripId: string) {
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2 as const,
    sourceRefs: [],
  };
}

type TimeSpec = BookingContent['payload']['time']['start'];

/** 날짜·시각 칸을 저장 형식으로 바꾼다. 시간대는 정하지 않는다(적은 그대로의 현지 시각). */
function bookingStart(date: string, time: string): TimeSpec {
  if (date && time) {
    return { precision: 'local', date, localTime: time, timeZoneStatus: 'unknown' };
  }
  if (date) {
    return { precision: 'date', date };
  }
  if (time) {
    return { precision: 'text', rawText: time };
  }
  return { precision: 'unspecified' };
}

export function bookingPayload(fields: BookingFields, previous?: BookingContent['payload']): BookingContent['payload'] {
  const url = fields.officialUrl.trim();
  if (url && !/^https?:\/\//i.test(url)) {
    throw new Error('링크는 http:// 또는 https://로 시작해야 합니다.');
  }
  const sameStart =
    previous && (previous.time.start.date ?? '') === fields.date && bookingClock(previous) === fields.time;
  const privateDetails = { ...previous?.privateDetails };
  if (fields.confirmationCode.trim()) {
    privateDetails.confirmationCode = fields.confirmationCode.trim();
  } else {
    delete privateDetails.confirmationCode;
  }
  const next: BookingContent['payload'] = {
    ...previous,
    type: fields.type,
    title: fields.title.trim(),
    activityIds: previous?.activityIds ?? [],
    time: sameStart ? previous.time : { start: bookingStart(fields.date, fields.time) },
    status: fields.status,
    sourceStatusRaw: previous?.sourceStatusRaw ?? '',
    actionTiming: previous?.actionTiming ?? { precision: 'unspecified' },
  };
  delete next.note;
  delete next.officialUrl;
  delete next.privateDetails;
  return {
    ...next,
    ...(fields.note.trim() ? { note: fields.note.trim() } : {}),
    ...(url ? { officialUrl: url } : {}),
    ...(Object.keys(privateDetails).length ? { privateDetails } : {}),
  };
}

export function bookingClock(payload: BookingContent['payload']) {
  const start = payload.time.start;
  return start.precision === 'local' || start.precision === 'instant' ? start.localTime.slice(0, 5) : '';
}

/** 직접 넣은 예약의 날짜·시각 글: `4월 8일 (목) 19:00`. */
export function bookingWhen(payload: BookingContent['payload']) {
  const start = payload.time.start;
  const day = start.date ? formatLongDate(start.date) : '';
  const clock = start.precision === 'text' ? start.rawText : bookingClock(payload);
  return [day, clock].filter(Boolean).join(' ') || '날짜 미정';
}

export function newBooking(tripId: string, payload: BookingContent['payload']): NewBooking {
  return { ...identity(tripId), kind: 'booking', payload };
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function newTask(tripId: string, label: string, detail: string): Promise<NewTask> {
  return {
    ...identity(tripId),
    kind: 'task',
    payload: {
      targetRef: { tripId, targetKind: 'trip', entityId: tripId },
      actionType: 'todo',
      label,
      detail,
      meaningFingerprint: await sha256(`${label}\n${detail}`),
    },
  };
}

/** 새 예약·할 일을 저장한다. 한 명령에 20개까지라 나눠 보낸다. */
export async function createPrepItems(repo: ContentRepository, tripId: string, items: (NewBooking | NewTask)[]) {
  for (let index = 0; index < items.length; index += 20) {
    const latest = (await repo.list()).find((row) => row.tripId === tripId);
    if (!latest) {
      throw new Error('여행을 찾을 수 없습니다.');
    }
    await repo.execute(
      command(
        tripId,
        'CreateContentBatch',
        { create: items.slice(index, index + 20), updateOwners: [] },
        latest.domainRevision,
      ),
    );
  }
}

export async function removePrepItem(
  repo: ContentRepository,
  header: TripDataset['header'],
  item: BookingContent | TaskContent,
) {
  await repo.execute(
    command(
      header.tripId,
      'DeactivateContent',
      { target: { targetKind: item.kind, entityId: item.entityId, revisionId: item.revisionId } },
      header.domainRevision,
    ),
  );
}

/** AI 계획의 예약 칸(활동·숙소)을 예약 항목으로 옮긴다. 예약 칸의 글은 그대로 메모에 남긴다. */
export function bookingsFromPlan(
  tripId: string,
  plan: Pick<PlanVersion, 'planVersionId' | 'items'>,
  stays: readonly { name: string; checkIn: string; booking: string }[],
): NewBooking[] {
  const fromActivities = plan.items
    .filter((item) => item.reservationText)
    .map((item) =>
      newBooking(tripId, {
        type: item.category === '식사' ? '식당' : item.category === '이동' ? '교통' : '기타',
        title: item.title,
        activityIds: [item.activityId],
        planVersionId: plan.planVersionId,
        time: item.time,
        status: 'needs-review',
        sourceStatusRaw: '',
        actionTiming: { precision: 'unspecified' },
        note: item.reservationText,
      }),
    );
  const fromStays = stays
    .filter((stay) => stay.booking)
    .map((stay) =>
      newBooking(tripId, {
        type: '숙소',
        title: stay.name,
        activityIds: [],
        time: { start: { precision: 'date', date: stay.checkIn } },
        status: 'needs-review',
        sourceStatusRaw: '',
        actionTiming: { precision: 'unspecified' },
        note: stay.booking,
      }),
    );
  return [...fromStays, ...fromActivities];
}
