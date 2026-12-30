import { daySummary } from './day-summary';
import { mapDirectionsUrl, mapRouteUrl, mapSearchUrl, placeQuery } from './map-links';
import { useMapProvider, type MapProvider } from './map-provider';
import { displayMemo } from './memo-display';
import { bookingClock } from './prep-items';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Temporal } from '@js-temporal/polyfill';
import type { ContentRevision, PlanVersion, RevisionRef } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { AssetImage } from './Guide';
import type { ActualRecord } from './field-rules';
import { RecordBadge } from './TimelineRecords';
import { formatChipDate, formatLongDate } from './date-format';
import { clockLabel, legSummary, nowStatus, planTimeLabel } from './today-view';
import { bookingsOfItem, ConfirmationCodes } from './BookingCode';

/** 하단 탭: 사용 단계 순서(지금 → 훑기 → 찾기 → 남기기 → 나머지). 나머지 기능은 모두 더보기 아래에 있다. */
export const journeyTabs = [
  { label: '오늘', tab: '일정', icon: 'today' },
  { label: '일정', tab: '전체 일정', icon: 'list' },
  { label: '가이드', tab: '장소·지역', icon: 'guide' },
  { label: '기록', tab: '실제 기록', icon: 'record' },
  { label: '더보기', tab: '더보기', icon: 'more' },
] as const;

export function JourneyIcon({ name }: { name: string }) {
  if (name === 'more') {
    return (
      <svg
        className="journey-nav-icon"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle cx="6" cy="12" r="1.75" />
        <circle cx="12" cy="12" r="1.75" />
        <circle cx="18" cy="12" r="1.75" />
      </svg>
    );
  }
  const paths: Record<string, string> = {
    today: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4l3 2',
    list: 'M4 6h16M4 12h16M4 18h12',
    guide: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm2.8 5.2-1.4 4.2-4.2 1.4 1.4-4.2 4.2-1.4Z',
    map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
    check: 'M5 3h14v18H5V3Zm3 8 3 3 5-6',
    record: 'M6 4h12a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3 5h6M9 13h6M9 17h4',
  };
  return (
    <svg
      className="journey-nav-icon"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d={paths[name]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function dateLabel(date: string) {
  return formatChipDate(date);
}

/** 하루 머리의 날짜는 한 번만 쓴다. 예) 12월 31일 (목) · 1일차 */
export function dayHeading(date: string, dayNumber: number) {
  return `${formatLongDate(date)} · ${dayNumber}일차`;
}

/** 지도 대상의 외부 지도 주소. 지도 대상이 아니면 없다. */
export function mapHref(target?: ContentRevision, provider: MapProvider = 'google') {
  if (target?.kind !== 'map-target') {
    return undefined;
  }
  const payload = target.payload;
  if (payload.mapKind === 'place') {
    return mapSearchUrl(payload.query, provider);
  }
  if (payload.mapKind === 'route') {
    return mapRouteUrl(payload.routeOrigin, payload.routeDestination, [], provider);
  }
  return undefined;
}

export function MapLink({ target, primary }: { target?: ContentRevision; primary?: boolean }) {
  const href = mapHref(target, useMapProvider());
  return href ? (
    <a className={`journey-map-link${primary ? ' primary' : ''}`} href={href} target="_blank" rel="noreferrer">
      외부 지도 열기
    </a>
  ) : null;
}

const dayTypeLabels: Record<string, string> = {
  city: '도시 일정',
  transfer: '이동일',
  driving: '운전일',
  living: '생활일',
};

/**
 * 하루 머리: 날짜는 한 번(제목), 지역·숙박은 그 아래 한 줄. 지금/다음 카드는 여행 중 오늘일 때만 보인다.
 * 카드의 `방문 기록`은 타임라인 카드와 같은 처리(onVisit)를 쓴다. 예약 목록은 타임라인 아래({@link DayBookings})에 둔다.
 */
/**
 * 지금·다음 카드가 쓰는 현지 시계. 활동들의 시간대가 하나면 그 시간대,
 * 어느 활동에도 시간대가 없으면(시간대 미확인 여행) 기기 시간대를 쓴다. 시간대가 둘 이상 섞이면 카드를 보이지 않는다.
 */
function dayClock(timed: PlanVersion['items'], now: Temporal.Instant) {
  const zones = new Set(
    timed.map((item) => ('timeZone' in item.time.start ? item.time.start.timeZone : undefined)).filter(Boolean),
  );
  if (zones.size > 1) {
    return undefined;
  }
  const [zone] = [...zones];
  return now.toZonedDateTimeISO(zone ?? Temporal.Now.timeZoneId());
}

/** 지금·다음 카드에 올릴 활동을 고른다. 오늘이 아니거나 시간대가 섞였거나 이미 기록된 활동이면 건너뛴다. */
export function nextDayActivity(
  items: PlanVersion['items'],
  dayDate: string,
  recordOf: (activityId: string) => ActualRecord | undefined,
  now: Temporal.Instant = Temporal.Now.instant(),
): PlanVersion['items'][number] | undefined {
  const timed = items.filter(
    (item) => item.category !== 'hotel' && ['local', 'instant'].includes(item.time.start.precision),
  );
  const local = dayClock(timed, now);
  if (local?.toPlainDate().toString() !== dayDate) {
    return undefined;
  }
  return timed.find((item) => {
    const end = item.time.end;
    const boundary = end && (end.precision === 'local' || end.precision === 'instant') ? end : item.time.start;
    return (
      (boundary.precision === 'local' || boundary.precision === 'instant') &&
      Temporal.PlainDateTime.compare(`${boundary.date}T${boundary.localTime}`, local.toPlainDateTime()) >= 0 &&
      !recordOf(item.activityId)
    );
  });
}

/** 1분마다, 그리고 화면이 다시 보일 때 바로 갱신되는 현재 시각. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => Temporal.Now.instant());
  useEffect(() => {
    const refresh = () => setNow(Temporal.Now.instant());
    const timer = window.setInterval(refresh, 60000);
    // 화면이 꺼진 동안 멈춘 타이머를 기다리지 않고, 다시 보일 때 바로 지금·다음을 맞춘다.
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return now;
}

/** 지금·다음 일정보다 앞에 있고 시각도 지난 활동. 방금 기록했어도 시각이 남은 활동은 지난 것으로 보지 않는다. */
export function pastDayActivityIds(
  items: PlanVersion['items'],
  nextId: string | undefined,
  now: Temporal.Instant = Temporal.Now.instant(),
): string[] {
  const nextIndex = items.findIndex((item) => item.activityId === nextId);
  const local = dayClock(
    items.filter((item) => ['local', 'instant'].includes(item.time.start.precision)),
    now,
  );
  if (nextIndex <= 0 || !local) {
    return [];
  }
  return items
    .slice(0, nextIndex)
    .filter((item) => {
      const end = item.time.end;
      const boundary = end && (end.precision === 'local' || end.precision === 'instant') ? end : item.time.start;
      return (
        (boundary.precision === 'local' || boundary.precision === 'instant') &&
        Temporal.PlainDateTime.compare(`${boundary.date}T${boundary.localTime}`, local.toPlainDateTime()) < 0
      );
    })
    .map((item) => item.activityId);
}

function isRegion(content: ContentRevision): content is Extract<ContentRevision, { kind: 'region' }> {
  return content.kind === 'region';
}

export function DayLead({
  day,
  dayNumber,
  items,
  legs,
  catalog,
  headingRegion,
  overnightRegion,
  stays,
  menu,
  recordOf,
  busy,
  onVisit,
  onNavigate,
  onAddActivity,
  now,
  showNow = true,
}: {
  now: Temporal.Instant;
  /** `지금·다음` 카드를 보일지. 일정 탭의 하루 화면(계획 보기)에서는 숨긴다. */
  showNow?: boolean;
  day: PlanVersion['days'][number];
  dayNumber: number;
  items: PlanVersion['items'];
  legs: PlanVersion['legs'];
  catalog: ContentRevision[];
  /** 제목 한 줄 끝에 ` · {지역}`으로 붙일 이름. 없으면 붙이지 않는다. */
  headingRegion?: string;
  /** 하루 지역과 다른 숙박 지역이 있을 때만 보조 줄에 보인다. */
  overnightRegion?: string;
  stays: ReactNode;
  /** 제목 오른쪽의 하루 메뉴. */
  menu?: ReactNode;
  recordOf: (activityId: string) => ActualRecord | undefined;
  busy: boolean;
  onVisit: (item: PlanVersion['items'][number]) => void;
  onNavigate: (kind: ContentRevision['kind'], id: string) => void;
  onAddActivity?: () => void;
}) {
  const mapProvider = useMapProvider();
  const timed = items.filter(
    (item) => item.category !== 'hotel' && ['local', 'instant'].includes(item.time.start.precision),
  );
  const local = dayClock(timed, now);
  const isToday = local?.toPlainDate().toString() === day.date;
  // 끝 시각이 아직 안 지난 활동 가운데 방문·건너뜀 기록이 없는 첫 활동. 기록하면 바로 다음 활동으로 넘어간다.
  const next = nextDayActivity(items, day.date, recordOf, now);
  const nextRecord = next ? recordOf(next.activityId) : undefined;
  const inboundLeg = next ? legs.find((leg) => leg.toActivityId === next.activityId) : undefined;
  const nextPlace = catalog.find(
    (content): content is Extract<ContentRevision, { kind: 'place' }> =>
      content.kind === 'place' && content.entityId === next?.placeLinks[0]?.placeId,
  );
  const nextSummary = displayMemo(next?.summary?.trim().split('\n')[0] ?? '');
  const nextMenu = next?.menuText?.trim();
  const nextExecutionNote = next?.executionNote?.trim();
  const status = next && local ? nowStatus(next.time, local.toPlainDateTime()) : undefined;
  const then = next ? timed.slice(timed.indexOf(next) + 1).find((item) => !recordOf(item.activityId)) : undefined;
  const thenLeg = then ? legs.find((leg) => leg.toActivityId === then.activityId) : undefined;
  const nextBookings = next ? bookingsOfItem(next, catalog) : [];
  const mapTarget = catalog.find((content) => content.kind === 'map-target' && content.entityId === next?.mapTargetId);
  const hasMapAction = Boolean(mapHref(mapTarget, mapProvider) || (nextPlace && !next?.mapTargetId));
  // 시작 전에는 길찾기, 시작한 뒤에는 방문 기록을 강조한다. 지도 단추가 없으면 늘 방문 기록이다.
  const mapFirst = hasMapAction && !status?.started;
  const title = day.title && day.title !== day.date && day.title !== headingRegion ? day.title : '';
  const detail = [
    day.dayType ? (dayTypeLabels[day.dayType] ?? day.dayType) : '',
    day.durationText,
    day.distanceText,
    day.fatigueText ? `피로도 ${day.fatigueText}` : '',
    overnightRegion ? `숙박 지역 ${overnightRegion}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      <header className="day-intro">
        <div className="day-intro-head">
          <h2>
            {dayHeading(day.date, dayNumber)}
            {headingRegion ? (
              <>
                <span className="sr-only"> · </span>
                <span className="day-region">{headingRegion}</span>
              </>
            ) : null}
          </h2>
          {menu}
        </div>
        <div className="day-facts">
          {stays}
          {title ? <p className="day-summary">{title}</p> : null}
          {detail ? <p className="muted">{detail}</p> : null}
        </div>
      </header>
      {!showNow ? null : next ? (
        <section className="next-action" aria-label="지금·다음 일정">
          <span className="journey-label">{status?.label ?? '지금·다음'}</span>
          <p className="action-line">
            <span className="action-time">{planTimeLabel(next.time)}</span>
            <span className="action-title">{next.title}</span>
          </p>
          {inboundLeg ? <p className="action-detail">{legSummary(inboundLeg)}</p> : null}
          {nextSummary ? <p className="action-detail">{nextSummary}</p> : null}
          {nextMenu ? <p className="action-detail-wrap">식사·메뉴: {nextMenu}</p> : null}
          {next.reservationText ? <p className="action-detail">예약: {next.reservationText}</p> : null}
          {nextExecutionNote ? <p className="action-detail-wrap">{nextExecutionNote}</p> : null}
          <ConfirmationCodes bookings={nextBookings} />
          <RecordBadge record={nextRecord} planDate={day.date} />
          <div className="button-row">
            <MapLink target={mapTarget} primary={mapFirst} />
            {nextPlace && !next.mapTargetId ? (
              <a
                className={`journey-map-link${mapFirst ? ' primary' : ''}`}
                href={mapDirectionsUrl(placeQuery(nextPlace, catalog.filter(isRegion)), mapProvider)}
                target="_blank"
                rel="noreferrer"
                aria-label={`${nextPlace.payload.name} 길찾기`}
              >
                길찾기
              </a>
            ) : null}
            {nextRecord ? null : (
              <button className={mapFirst ? '' : 'primary'} disabled={busy} onClick={() => onVisit(next)}>
                방문 기록
              </button>
            )}
            {next.placeLinks.slice(0, 1).map((link) => (
              <button key={link.placeId} data-return="next-place" onClick={() => onNavigate('place', link.placeId)}>
                장소 안내
              </button>
            ))}
            {next.officialUrl ? (
              <a href={next.officialUrl} target="_blank" rel="noreferrer">
                티켓·공식
              </a>
            ) : null}
          </div>
          {then ? (
            <p className="action-then">
              <span className="muted">그다음</span> {clockLabel(then.time.start)} {then.title}
              {thenLeg ? <span className="muted"> · {legSummary(thenLeg)}</span> : null}
            </p>
          ) : null}
        </section>
      ) : isToday && items.length > 0 ? (
        <p className="notice">
          {timed.some((item) => recordOf(item.activityId))
            ? '오늘 남은 활동을 모두 기록했거나 마지막 시각이 지났습니다. 아래에서 전체 일정을 확인하세요.'
            : '오늘 계획된 시간표의 마지막 시각이 지났습니다. 아래에서 전체 일정을 확인하세요.'}
        </p>
      ) : null}
      {items.length === 0 ? (
        <div className="empty-day-card">
          <p className="muted">이 날에는 아직 일정이 없습니다.</p>
          {onAddActivity ? (
            <button type="button" className="primary" onClick={onAddActivity}>
              첫 활동 추가
            </button>
          ) : null}
        </div>
      ) : null}
      <h3 className="sr-only">하루 일정</h3>
    </>
  );
}

export function DayBookings({
  items,
  bookings = [],
  catalog,
  onSelectBooking,
}: {
  items: PlanVersion['items'];
  catalog: ContentRevision[];
  /** 활동에 붙지 않은, 이 날짜의 예약. */
  bookings?: Extract<ContentRevision, { kind: 'booking' }>[];
  onSelectBooking?: (bookingId: string) => void;
}) {
  const reservations = items.filter((item) => item.reservationText || item.bookingIds.length);
  if (!reservations.length && !bookings.length) {
    return null;
  }
  return (
    <section className="day-bookings" aria-label="오늘 예약">
      <h3>오늘 예약</h3>
      {bookings.map((booking) => (
        <p key={booking.entityId}>
          <button type="button" className="day-booking-link" onClick={() => onSelectBooking?.(booking.entityId)}>
            <strong>{[bookingClock(booking.payload), booking.payload.title].filter(Boolean).join(' · ')}</strong>
            <span>{booking.payload.note || booking.payload.type}</span>
          </button>
          <ConfirmationCodes bookings={[booking]} />
        </p>
      ))}
      {reservations.map((item) => (
        <div key={item.activityId} className="day-booking-row">
          <button
            type="button"
            className="day-booking-link"
            onClick={() => onSelectBooking?.(item.bookingIds[0] ?? '')}
          >
            <strong>
              {clockLabel(item.time.start)} · {item.title}
            </strong>
            <span>{item.reservationText || '예약 상세 내용을 확인하세요.'}</span>
          </button>
          <ConfirmationCodes bookings={bookingsOfItem(item, catalog)} />
        </div>
      ))}
    </section>
  );
}

export function DayStrip({
  plan,
  dayId,
  todayId,
  onSelect,
}: {
  plan: PlanVersion;
  dayId?: string;
  /** 여행 중의 오늘 날짜. 점으로 표시한다. */
  todayId?: string;
  onSelect: (id: string) => void;
}) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [dayId]);
  return (
    <nav className="day-strip" aria-label="날짜별 일정">
      {plan.days
        .toSorted((a, b) => a.ordinal - b.ordinal)
        .map((day) => (
          <button
            key={day.dayId}
            ref={dayId === day.dayId ? activeRef : undefined}
            data-date={day.date}
            aria-current={dayId === day.dayId ? 'date' : undefined}
            data-today={todayId === day.dayId || undefined}
            title={todayId === day.dayId ? '오늘' : undefined}
            onClick={() => onSelect(day.dayId)}
          >
            <span>{dateLabel(day.date)}</span>
          </button>
        ))}
    </nav>
  );
}

/** 날짜 카드의 지역 줄. 카드 제목이나 다른 값과 같은 이름은 다시 적지 않는다. */
function overviewRegionText(day: PlanVersion['days'][number], regionName: (regionId: string) => string) {
  const heading = day.cityText || day.title;
  const regions = day.regionIds.map(regionName).join(', ');
  const overnight = day.overnightRegionId ? regionName(day.overnightRegionId) : '';
  return [
    regions && regions !== heading ? `지역 ${regions}` : '',
    overnight && overnight !== heading && overnight !== regions ? `숙박 지역 ${overnight}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function ScheduleOverview({
  plan,
  todayId,
  onSelect,
  regionName,
  bookings = [],
}: {
  plan: PlanVersion;
  /** 여행 중의 오늘 날짜. 표시하고 그 자리로 스크롤한다. */
  todayId?: string;
  onSelect: (id: string) => void;
  bookings?: Extract<ContentRevision, { kind: 'booking' }>[];
  regionName?: (regionId: string) => string;
}) {
  const todayRef = useRef<HTMLElement>(null);
  useEffect(() => {
    todayRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [todayId]);
  return (
    <section className="schedule-overview">
      <h2>전체 일정</h2>
      <div className="journey-grid">
        {plan.days
          .toSorted((a, b) => a.ordinal - b.ordinal)
          .map((day) => {
            const heading = day.cityText || day.title;
            const moves = plan.legs.filter((leg) => leg.dayId === day.dayId).length;
            const hasItems = plan.items.some((item) => item.dayId === day.dayId && item.category !== '숙박');
            const summary = [
              hasItems ? '' : '일정 없음',
              daySummary(plan, day, bookings),
              moves ? `이동 ${moves}개` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const extra = [
              regionName ? overviewRegionText(day, regionName) : '',
              day.durationText,
              day.distanceText,
              day.fatigueText ? `피로도 ${day.fatigueText}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const isToday = day.dayId === todayId;
            return (
              <article
                className={`journey-card journey-card-clickable${isToday ? ' journey-card-today' : ''}`}
                key={day.dayId}
                ref={isToday ? todayRef : undefined}
              >
                <div className="day-meta">
                  <span>
                    {formatLongDate(day.date)}
                    {isToday ? <span className="today-badge">오늘</span> : null}
                  </span>
                  <span className="card-chevron" aria-hidden="true">
                    ›
                  </span>
                </div>
                <h3>
                  <button type="button" className="journey-card-trigger" onClick={() => onSelect(day.dayId)}>
                    {heading}
                  </button>
                </h3>
                {day.cityText && day.title && day.title !== day.cityText && day.title !== day.date ? (
                  <p>{day.title}</p>
                ) : null}
                <p className="day-summary">{summary}</p>
                {extra ? <p className="muted">{extra}</p> : null}
              </article>
            );
          })}
      </div>
    </section>
  );
}
