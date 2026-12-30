import { MapNamesDialog } from './MapNamesDialog';
import { BookingImportDialog } from './BookingImportDialog';
import { DayOuting } from './DayOuting';
import { showDevTools } from './deploy-env';
import './design-hig.css';
import { looseBookings, staysOn } from './day-summary';
import { mapDirectionsUrl, mapSearchUrl, needsMapName, placeQuery } from './map-links';
import { MapNameFill } from './MapNameFill';
import { MapProviderContext, mapProviderOf } from './map-provider';
import { browserStorage } from '../guide-import/draft';
import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Temporal } from '@js-temporal/polyfill';
import { repository, ContentRepository } from '../repository';
import { readPackage } from '../transfer/package';
import type { Review } from '../transfer/reimport';
import {
  timeSpecSchema,
  type ContentRevision,
  type FieldRecord,
  type PlanVersion,
  type RevisionRef,
  type TimeSpec,
  type TripDataset,
} from '../contracts/v2';
import { actualPayload, dayRecordView, placeOnTimeline } from './field-rules';
import { RecordBadge, TimelineRecordCard } from './TimelineRecords';
import { AssetImage, GuideDetail } from './Guide';
import { buildNewTrip } from './trip-factory';
import { PlanPasteDialog } from './PlanPaste';
import { markReturnSpot, restoreReturnSpot, type ReturnSpot } from './return-spot';
import { UpdateExportDialog } from './UpdateExport';
import { PlaceMarksDialog } from './PlaceStage';
import { PlaceLinkDialog, PlaceSchedule } from './PlaceLink';
import { SchedulePlaceDialog } from './SchedulePlaceDialog';
import { ClosedNotice, needsBooking, placeBookingPrefill } from './place-visit';
import { matchPlace } from './place-match';
import { useAutoPlaceLink } from './auto-place-link';
import type { CatalogPlace, CatalogRegion } from '../plan-update';
import { FRIENDLY_CONFLICT_MESSAGE, planErrorText, reorderEditedActivity, runFreshChangePlan } from './plan-save';
import { PlanBriefDialog } from './PlanBrief';
import { FirstPlanCard, FirstPlanDialog } from './FirstPlan';
import { TripPrepRecords } from './TripPrepRecord';
import { lastBackupText, readLastBackup, staleBackupNotice } from './last-backup';
import { TripDeletePanel } from './TripDelete';
import { TripExportPanel } from './TripExport';
import { RegionAssign } from './RegionAssign';
import { PlacePhotoSheet } from './PlacePhoto';
import { PlacePhotoBatch } from './PlacePhotoBatch';
import { autoPhotosEnabled, photoSearchAvailable, photoTargets } from './photo-batch';
import { THUMBNAIL_PREFIX } from './place-photo';
import { defaultRegionName, newRegionContent } from './regions';
import { displayMemo } from './memo-display';
import { BookingDialog, TaskDialog } from './PrepItemEditors';
import { bookingClock, bookingWhen, removePrepItem, type BookingContent, type TaskContent } from './prep-items';
import { TripPlaceMaps } from './TripMap';
import { PlaceAuthoring, RegionAuthoring } from './Authoring';
import { GuideAuthoring } from './GuideAuthoring';
import { PlaceBodyFillDialog } from './PlaceBodyFill';
import { isReadingGuide } from './guide-rules';
import {
  bookingStatusChoices,
  bookingStatusLabel,
  guideLabels,
  isSampleTrip,
  localeDisplayName,
  regionDisplayName,
  tripDisplayName,
} from './display-names';
import { prepSections } from './prep-groups';
import { activityPhoto, planDayPhotos } from './day-photos';
import {
  activityCategoryOptions,
  applyActivityDetails,
  DEFAULT_ACTIVITY_CATEGORY,
  visibleActivityCategory,
} from './activity-details';
import { TripRenameDialog } from './TripRename';
import { DayInfoDialog } from './DayInfo';
import { AddDayDialog } from './AddDay';
import { blocksPrependDay } from '../plan-day';
import { LegEditor, StayEditor, type LegEditorState, type StayEditorState } from './StayLegEditors';
import { DayDetails, DayPhotos } from './DayDetails';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { LegLine } from './LegLine';
import {
  DayBookings,
  DayLead,
  DayStrip,
  JourneyIcon,
  journeyTabs,
  MapLink,
  mapHref,
  nextDayActivity,
  pastDayActivityIds,
  useMinuteClock,
  ScheduleOverview,
} from './Journey';
import {
  clockLabel,
  daysUntilDate,
  isAdjacentLeg,
  legSummary,
  planTimeLabel,
  todayDayId,
  tripDateAt,
  tripDateChanged,
  tripPostSummary,
} from './today-view';
import { reviewWorkspace, workspaceUrl } from '../storage/workspace-name';
import { formatDateRange, formatLongDate } from './date-format';
import { GuideList } from './GuideList';
import { Retrospective } from './Retrospective';
import { retrospectiveDates, UNKNOWN_DATE } from './retro-rules';
import { ActualEditor, ActualTimeline, type RecordDraft, type RecordEditor } from './Field';
import { TimeFields } from './TimeFields';
import { AppFeedback } from './AppFeedback';
import { closeOpenDialog, hasOpenDialog, useBrowserBack } from './browser-back';
import { confirmedZone, nextDay, recordFormDefault, visitFormDefault, visitNowTimeOrDevice } from './quick-time';
import { RetimeDialog } from './RetimeDialog';
import {
  assertUnchanged,
  followingEndClock,
  overlapWarnings,
  retimeForEdit,
  retimeForOrder,
  type Retiming,
  type TimeChange,
} from './retime';
import { clockOfTime, endIsBeforeStart, endTimeSpec, overnightProblem } from './end-time';
import { notesForTarget, SavedNotes } from './Notes';
import { AiResearchPanel, AiTestToolsPanel, ProposalPanel, ReimportReview } from './Workflows';
import { aiApiAvailable } from '../hosting';
import { hasRecentAiJob } from './ai-job-key';
import { command, errorText, ErrorText, Modal, timeLabel } from './ui';
import './content.css';
import './journey.css';
import { appAssetUrl } from '../hosting';
const repo = new ContentRepository(repository.db);
const Recovery = lazy(() => import('./Recovery'));
type Target = { kind: ContentRevision['kind']; id: string };
const isGuideContent = (content: ContentRevision): content is Extract<ContentRevision, { kind: 'guide' }> =>
  content.kind === 'guide';
const tabs = [
  '일정',
  '전체 일정',
  '장소·지역',
  '준비',
  '지도',
  '실제 기록',
  '변경안',
  '가져오기 기록',
  '더보기',
  '계획 버전',
  '백업·복원',
  '내보내기',
  'AI 시험 도구',
  '여행 삭제',
] as const;
type Tab = (typeof tabs)[number];
/** 하단 탭 `더보기` 아래에 모인 화면. 이 화면들을 보는 동안 `더보기` 탭이 선택 상태로 표시된다. */
const moreTabs: readonly Tab[] = [
  '더보기',
  '준비',
  '변경안',
  '지도',
  '계획 버전',
  '가져오기 기록',
  '백업·복원',
  '내보내기',
  'AI 시험 도구',
  '여행 삭제',
];
const tripMaterialItems: readonly { tab: Tab; label: string }[] = [
  { tab: '준비', label: '준비' },
  { tab: '지도', label: '지도' },
];
const planItems: readonly { tab: Tab; label: string }[] = [{ tab: '변경안', label: 'AI 도우미' }];

/**
 * 전체 백업을 패키지 입력에 넣었을 때의 안내는 이전 메뉴 이름(`저장소·백업`)을 적는다.
 * 문구가 파일을 읽는 코드에 있으므로 화면에서 지금 이름으로 바꿔 보인다.
 */
async function readPackageFile(blob: Blob) {
  try {
    return await readPackage(blob);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('전체 백업 파일입니다.')) {
      throw new Error('전체 백업 파일입니다. `더보기 → 백업·복원 → 복원하기`에서 새 탭으로 복원하세요.', {
        cause: error,
      });
    }
    throw error;
  }
}
/** 지우는 여행을 뺀 나머지에서 열 여행: 진행 중·다가오는 여행 중 시작일이 가장 이른 것, 없으면 지난 여행 중 가장 최근. */
function nearestTrip(headers: TripDataset['header'][], hidden: string[]) {
  const rest = headers.filter((h) => !hidden.includes(h.tripId));
  if (!hidden.length) {
    return rest[0]?.tripId;
  }
  const today = new Date().toLocaleDateString('sv-SE');
  const ahead = rest.filter((h) => h.endDate >= today).toSorted((a, b) => a.startDate.localeCompare(b.startDate));
  const behind = rest.filter((h) => h.endDate < today).toSorted((a, b) => b.startDate.localeCompare(a.startDate));
  return (ahead[0] ?? behind[0])?.tripId;
}
export function ContentApp() {
  const [renameTarget, setRenameTarget] = useState<TripDataset['header'] | null>(null);
  const [dayInfoOpen, setDayInfoOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [placeBodyOpen, setPlaceBodyOpen] = useState(false);
  const [addDayOpen, setAddDayOpen] = useState(false);
  const [scheduleDayOpen, setScheduleDayOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const now = useMinuteClock();
  const [orderDraft, setOrderDraft] = useState<PlanVersion['items'][number][] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [orderProposal, setOrderProposal] = useState<{ draft: PlanVersion['items']; retiming: Retiming } | null>(null);
  const [bookingHighlightId, setBookingHighlightId] = useState('');
  // 사용자가 직접 펼치거나 접은 값(여행별). 없으면 아래 기본값을 쓴다.
  const [aiLiveToggle, setAiLiveToggle] = useState<{ tripId: string; open: boolean } | null>(null);
  const timelineListRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [selected, setSelected] = useState(''),
    [hiddenTrips, setHiddenTrips] = useState<string[]>([]),
    [regionAssign, setRegionAssign] = useState(false),
    [photoPlace, setPhotoPlace] = useState<Extract<ContentRevision, { kind: 'place' }> | undefined>(undefined),
    [linkTarget, setLinkTarget] = useState<
      { header: TripDataset['header']; item: PlanVersion['items'][number]; dayRegionId?: string } | undefined
    >(undefined),
    [tab, setTab] = useState<Tab>('일정'),
    [target, setTarget] = useState<Target | null>(null),
    [recordContext, setRecordContext] = useState<RevisionRef[] | undefined>(),
    [planId, setPlanId] = useState(''),
    [dayId, setDayId] = useState(''),
    // 여행을 연 때. 오늘 날짜는 이때로 정하므로 보는 중에 자정이 지나도 바뀌지 않고, 앱을 다시 꺼낼 때만 갱신한다.
    [openedAt, setOpenedAt] = useState(() => Temporal.Now.instant()),
    [search, setSearch] = useState(''),
    [online, setOnline] = useState(navigator.onLine),
    [busy, setBusy] = useState(false),
    [sample, setSample] = useState(false),
    [newTrip, setNewTrip] = useState(false),
    [newTripChoice, setNewTripChoice] = useState(false),
    [planPaste, setPlanPaste] = useState(false),
    [updateExport, setUpdateExport] = useState(false),
    [exportDate, setExportDate] = useState<string | undefined>(undefined),
    [exportKind, setExportKind] = useState<'places' | undefined>(undefined),
    [placeMarks, setPlaceMarks] = useState(false),
    [photoBatchTripId, setPhotoBatchTripId] = useState<string | null>(null),
    [planBrief, setPlanBrief] = useState(false),
    [firstPlan, setFirstPlan] = useState(false),
    [aiFlowStep, setAiFlowStep] = useState<1 | 3 | undefined>(undefined),
    [taskDialog, setTaskDialog] = useState(false),
    [bookingDialog, setBookingDialog] = useState<{ booking?: BookingContent; placeId?: string }>(),
    [bookingImport, setBookingImport] = useState(false),
    [mapNames, setMapNames] = useState<string[]>(),
    [authoring, setAuthoring] = useState<'region' | 'place' | 'guide' | null>(null),
    [stayEditor, setStayEditor] = useState<StayEditorState | null>(null),
    [legEditor, setLegEditor] = useState<LegEditorState | null>(null),
    [tripMenu, setTripMenu] = useState(false),
    [removeTarget, setRemoveTarget] = useState<PlanVersion['items'][number] | null>(null);
  const [backTrail, setBackTrail] = useState<
    { tab: Tab; target: Target | null; context?: RevisionRef[]; spot?: ReturnSpot }[]
  >([]);
  const returnSpot = useRef<ReturnSpot | null>(null);
  const topbarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = topbarRef.current;
    const root = el?.parentElement;
    if (!el || !root) {
      return;
    }
    const sync = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) {
        root.style.setProperty('--journey-topbar-height', `${h}px`);
      }
    };
    sync();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // 자식(날짜 띠)의 효과가 먼저 돌고 난 뒤 자리를 되돌린다.
  useEffect(() => {
    const spot = returnSpot.current;
    returnSpot.current = null;
    return spot ? restoreReturnSpot(spot) : undefined;
  }, [tab, target]);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readPackage>> | null>(null),
    [review, setReview] = useState<Review | null>(null),
    [legacy, setLegacy] = useState<Awaited<ReturnType<ContentRepository['prepareLegacy']>> | null>(null),
    [actualEditor, setActualEditor] = useState<RecordEditor | null>(null),
    [placeDraft, setPlaceDraft] = useState<RecordDraft | null>(null),
    [retroOpen, setRetroOpen] = useState(false),
    [prepReturnTab, setPrepReturnTab] = useState<'일정' | '더보기'>('더보기'),
    [retroDate, setRetroDate] = useState(''),
    [retroPlanId, setRetroPlanId] = useState(''),
    [schedulePlace, setSchedulePlace] = useState<{ placeId?: string; dayId?: string }>(),
    [planEditor, setPlanEditor] = useState<{
      header: TripDataset['header'];
      plan: PlanVersion;
      item?: PlanVersion['items'][number];
      /** 새 활동의 `계획 날짜` 기본값(지금 보는 날짜). */
      dayId?: string;
    } | null>(null),
    [noteTarget, setNoteTarget] = useState<{
      header: TripDataset['header'];
      label: string;
      ref: {
        tripId: string;
        targetKind: 'trip' | 'activity' | 'place' | 'booking';
        entityId: string;
        planVersionId?: string;
      };
    } | null>(null);
  useEffect(() => {
    let live = true;
    repo
      .init()
      .then(() => {
        if (live) {
          setReady(true);
        }
      })
      .catch((e) => setError(errorText(e)));
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      live = false;
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const meta = useLiveQuery(() => (ready ? repo.meta() : undefined), [ready]),
    // 목록이 읽히기 전(undefined)에는 여행 보관함을 그리지 않는다. 열린 채 나타났다 닫히는 깜박임(과 시험 경쟁)을 막는다.
    loadedHeaders = useLiveQuery(() => (ready ? repo.list() : undefined), [ready]),
    headers = loadedHeaders ?? [];
  // 지우는 중인 여행은 화면에서 먼저 빼서, 지운 뒤 다시 읽는 조회가 없는 여행을 찾지 않게 한다.
  const tripId =
      (selected && !hiddenTrips.includes(selected) ? selected : undefined) ?? nearestTrip(headers, hiddenTrips),
    header = headers.find((h) => h.tripId === tripId),
    currentPlanId = planId || header?.currentPlanVersionId;
  const mapProvider = mapProviderOf(header?.defaultTimeZone);
  // 홈 화면 앱은 하루 넘게 켜진 채 이어질 수 있다. 다시 보일 때 여행 날짜가 바뀌었으면 오늘을 다시 정한다.
  useEffect(() => {
    if (!header) {
      return;
    }
    const refreshToday = () => {
      // 입력 중인 창 뒤에서 날짜가 바뀌지 않도록, 창이 열려 있으면 다음에 다시 보일 때로 미룬다.
      if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) {
        return;
      }
      const now = Temporal.Now.instant();
      if (tripDateChanged(header, openedAt, now)) {
        setOpenedAt(now);
      }
    };
    document.addEventListener('visibilitychange', refreshToday);
    return () => document.removeEventListener('visibilitychange', refreshToday);
  }, [header, openedAt]);
  // 앱에서 바로 조사는 기본 접힘. 이 여행에 이어서 확인할 AI 작업이 있으면 펼친 채로 연다.
  // 그리는 순간에 정해야 펼침 상태가 화면을 연 뒤 늦게 바뀌지 않는다(눌러서 펼친 직후 다시 닫히는 일 방지).
  const aiLiveOpen = header
    ? aiLiveToggle?.tripId === header.tripId
      ? aiLiveToggle.open
      : hasRecentAiJob(repo.db.name, header.tripId)
    : false;
  const headerName = header?.name;
  useEffect(() => {
    document.title = headerName ? `${tripDisplayName(headerName)} · travel-app` : 'travel-app · 여행 계획과 기록';
  }, [headerName]);
  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const plan = useLiveQuery(
    () => (tripId && currentPlanId ? repo.plan(tripId, currentPlanId) : undefined),
    [tripId, currentPlanId],
  );
  const catalog = useLiveQuery(
    async () => {
      if (!tripId) {
        return [];
      }
      return (
        await Promise.all(
          (['place', 'region', 'booking', 'task', 'phrase-book', 'map-target'] as const).map((k) =>
            repo.catalog(tripId, k),
          ),
        )
      ).flat();
    },
    [tripId],
    [] as ContentRevision[],
  );
  const catalogPlaces: CatalogPlace[] = catalog.flatMap((content) =>
    content.kind === 'place'
      ? [
          {
            entityId: content.entityId,
            name: content.payload.name,
            aliases: content.payload.aliases,
            summary: content.payload.summary,
            wikiRef: content.payload.wikiRef,
            regionIds: content.payload.regionIds,
            placeKind: content.payload.placeKind,
            guideId: content.payload.guideId,
          },
        ]
      : [],
  );
  const catalogRegions: CatalogRegion[] = catalog.flatMap((content) =>
    content.kind === 'region' ? [{ entityId: content.entityId, name: content.payload.name }] : [],
  );
  // Q1: 장소 사진의 썸네일(원본 첨부 ID → 썸네일 첨부 ID). 목록·활동 카드는 썸네일을, 장소 본문은 원본을 쓴다.
  const thumbnails = useLiveQuery(
    async () => {
      const map = new Map<string, string>();
      if (!tripId) {
        return map;
      }
      for (const asset of await repo.catalog(tripId, 'asset')) {
        const usage = asset.kind === 'asset' ? asset.payload.usage : undefined;
        if (usage?.startsWith(THUMBNAIL_PREFIX)) {
          map.set(usage.slice(THUMBNAIL_PREFIX.length), asset.entityId);
        }
      }
      return map;
    },
    [tripId],
    new Map<string, string>(),
  );
  const activePlaces = catalog.filter((c): c is Extract<ContentRevision, { kind: 'place' }> => c.kind === 'place');
  const guides = useLiveQuery(
    () => (tripId && tab === '준비' ? repo.catalog(tripId, 'guide') : []),
    [tripId, tab],
    [] as ContentRevision[],
  );
  const records = useLiveQuery(() => (tripId ? repo.timeline(tripId) : []), [tripId], [] as FieldRecord[]),
    proposals = useLiveQuery(
      () => (tripId ? repo.proposals(tripId) : []),
      [tripId],
      [] as import('../contracts/v2').Proposal[],
    ),
    history = useLiveQuery(() => (tripId ? repo.history(tripId) : []), [tripId], []),
    imports = useLiveQuery(
      () => (tripId && tab === '가져오기 기록' ? repo.importHistory(tripId) : []),
      [tripId, tab],
      [],
    );
  const currentVersion = history.find((p) => p.planVersionId === header?.currentPlanVersionId);
  const viewedVersion = planId ? history.find((p) => p.planVersionId === planId) : currentVersion;
  // 회고는 저장소를 읽기만 한다. 회고를 열었을 때만 전체 여행 데이터를 읽는다.
  const retroTrip = useLiveQuery(
    () => (tripId && tab === '실제 기록' && retroOpen ? repo.get(tripId) : undefined),
    [tripId, tab, retroOpen, records, history],
  );
  // 기록에 연결한 장소 이름은 기록 당시 고정한 revision에서 읽는다(현재 이름과 다를 수 있다).
  const recordedPlaces = useLiveQuery(
    async () => {
      const names = new Map<string, string>();
      for (const row of records) {
        if (row.kind !== 'actual' || !row.payload.placeRef) {
          continue;
        }
        const placeId = row.payload.placeRef.entityId;
        const pinned = row.payload.contextRefs.find((ref) => ref.targetKind === 'place' && ref.entityId === placeId);
        const place = await repo.content(row.tripId, 'place', placeId, pinned?.revisionId);
        if (place?.kind === 'place') {
          names.set(row.recordId, place.payload.name);
        }
      }
      return names;
    },
    [records],
    new Map<string, string>(),
  );
  const historical = Boolean(planId);
  /** 활동이 하나도 없는 현재 계획. 고치기 대신 첫 일정 만들기를 먼저 보여 준다. */
  const planEmpty = !historical && meta?.mode === 'v2' && plan !== undefined && plan.items.length === 0;
  const canEditPrep = !historical && meta?.mode === 'v2';
  const catalogRegionContents = catalog.filter(
    (c): c is Extract<ContentRevision, { kind: 'region' }> => c.kind === 'region',
  );
  useAutoPlaceLink({
    repo,
    tripId: header?.tripId ?? '',
    plan,
    places: activePlaces.filter((place) => place.tripId === plan?.tripId),
    enabled:
      meta?.mode === 'v2' &&
      !historical &&
      !busy &&
      !orderDraft &&
      plan?.tripId === header?.tripId &&
      (tab === '일정' || tab === '전체 일정' || tab === '장소·지역'),
    onLinked: (count) => setNotice(`일정 ${count}건을 장소에 연결했습니다.`),
  });
  // 날짜를 고르지 않았으면 여행 중에는 오늘, 그 밖에는 첫째 날. 과거 계획은 늘 첫째 날부터 본다.
  const openingDayId = plan && header && !historical ? todayDayId(plan, header, openedAt) : undefined;
  const activeDay = plan?.days.find((d) => d.dayId === (dayId || openingDayId)) ?? plan?.days[0],
    context = recordContext ?? (historical ? plan?.contextRefs : undefined);
  const dayItems =
    plan?.items.filter((item) => item.dayId === activeDay?.dayId).toSorted((a, b) => a.order - b.order) ?? [];
  const dayPhotoPlan = activeDay && plan ? planDayPhotos(activeDay, plan.items, activePlaces) : undefined;
  // C8: 오늘 타임라인에 그날의 실제 기록을 함께 보인다. 계획 항목·계획 버전은 바뀌지 않는다.
  const dayRecords =
    plan && activeDay
      ? dayRecordView(
          records,
          new Set(plan.items.map((item) => item.activityId)),
          activeDay.date,
          new Map(
            plan.items.flatMap((item) => {
              const day = plan.days.find((d) => d.dayId === item.dayId);
              return day ? [[item.activityId, day.date] as const] : [];
            }),
          ),
        )
      : undefined;
  const timelinePlacement = placeOnTimeline(dayItems, dayRecords?.standalone ?? []);
  const renderRecordCard = (entry: NonNullable<typeof dayRecords>['standalone'][number]) => (
    <TimelineRecordCard
      key={entry.latest.recordId}
      entry={entry}
      plannedOn={dayRecords?.plannedOn.get(entry.latest.recordId)}
      onCorrect={(row) => void record(row.payload.outcome, undefined, row)}
      onShow={() => openTab('실제 기록')}
    />
  );
  const regionList = catalog.filter((c): c is Extract<ContentRevision, { kind: 'region' }> => c.kind === 'region');
  /** 이전 원천 상태 기록의 대상 이름: 장소·지역 이름. */
  const targetNames = new Map(
    catalog.flatMap((c) =>
      c.kind === 'place' || c.kind === 'region'
        ? [[c.entityId, c.kind === 'region' ? regionDisplayName(c.payload.name) : c.payload.name] as const]
        : [],
    ),
  );
  const regionName = (regionId: string) => {
    const region = catalog.find((c) => c.kind === 'region' && c.entityId === regionId);
    return region?.kind === 'region' ? regionDisplayName(region.payload.name) : regionId;
  };
  /** 선택한 회고 날짜. 목록에 없으면(다른 여행 등) 실제 기록이 있는 첫 날짜, 없으면 여행 시작일. */
  function retroDateFor(trip: NonNullable<typeof retroTrip>) {
    const { dates, hasUnknown } = retrospectiveDates(trip);
    if (retroDate === UNKNOWN_DATE ? hasUnknown : dates.includes(retroDate)) {
      return retroDate;
    }
    const withRecords = trip.records.flatMap((r) =>
      r.kind === 'actual' && r.payload.time.start.date ? [r.payload.time.start.date] : [],
    );
    return withRecords.toSorted()[0] ?? dates[0] ?? trip.header.startDate;
  }
  useEffect(() => {
    if (!bookingHighlightId || tab !== '준비') {
      return;
    }
    document.querySelector(`[data-booking-id="${bookingHighlightId}"]`)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'center',
    });
  }, [bookingHighlightId, tab]);
  const todayTripDate = header ? tripDateAt(header, Temporal.Now.instant(), Temporal.Now.timeZoneId()) : undefined;
  const deviceTodayDate = new Date().toLocaleDateString('sv-SE');
  const tripEnded = header !== undefined && todayTripDate !== undefined && header.endDate < todayTripDate;
  const tripPhase: 'before' | 'during' | 'after' | 'none' =
    !header || !todayTripDate
      ? 'none'
      : todayTripDate < header.startDate
        ? 'before'
        : todayTripDate > header.endDate
          ? 'after'
          : 'during';
  const duringTrip = tripPhase === 'during';
  const todayBackupPrompt = duringTrip
    ? staleBackupNotice(readLastBackup(browserStorage(), location.search), new Date())
    : undefined;
  function openTab(next: Tab, returnTo: '일정' | '더보기' = '더보기') {
    setTab(next);
    setPrepReturnTab(next === '준비' ? returnTo : '더보기');
    setTarget(null);
    setRecordContext(undefined);
    setBackTrail([]);
    setRetroOpen(false);
    setScheduleDayOpen(false);
    // 일정에서 고른 날은 오늘 화면으로 따라오지 않는다.
    if (next === '일정' && tab === '전체 일정') {
      setDayId('');
    }
    setOrderDraft(null);
    setDragIndex(null);
    setBookingHighlightId('');
    setTripMenu(false);
    window.scrollTo(0, 0);
  }
  /** 하단 탭을 누른다. `오늘`은 어디에서 눌러도 오늘 날짜로, 지난 일정은 접은 채로 연다. */
  function openNavTab(next: Tab) {
    if (next === '일정') {
      setDayId('');
      setShowPast(false);
      setOpenedAt(Temporal.Now.instant());
    }
    openTab(next);
  }
  function openDay(id: string) {
    setDayId(id);
    setShowPast(false);
    setOrderDraft(null);
    setDragIndex(null);
    if (tab !== '일정' && tab !== '전체 일정') {
      openTab('전체 일정');
      setScheduleDayOpen(true);
    }
  }
  function openScheduleDay(id: string) {
    openTab('전체 일정');
    setDayId(id);
    setScheduleDayOpen(true);
  }
  async function action(fn: () => Promise<unknown>, message = '저장했습니다.') {
    setError('');
    setBusy(true);
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      setError(planErrorText(e));
    } finally {
      setBusy(false);
    }
  }
  /** 순서를 바꿀 때 시각도 바뀌거나 새로 겹치면 먼저 확인받는다. */
  function proposeOrder(draft: PlanVersion['items']) {
    if (!activeDay) {
      return;
    }
    const recorded = new Set(dayRecords?.byActivity.keys() ?? []);
    const retiming = retimeForOrder(dayItems, draft, activeDay.date, recorded);
    const before = overlapWarnings(dayItems, activeDay.date);
    const newWarning = overlapWarnings(draft, activeDay.date).some((warning) => !before.includes(warning));
    if (retiming.changes.length || newWarning) {
      setOrderProposal({ draft, retiming });
    } else {
      void saveOrder(draft, []);
    }
  }
  async function saveOrder(draft: PlanVersion['items'], changes: TimeChange[]) {
    if (!plan || !header) {
      return;
    }
    await action(
      () =>
        runFreshChangePlan(repo, header.tripId, (_latest, latestPlan) => {
          const latestDayItems = latestPlan.items
            .filter((i) => i.dayId === draft[0]?.dayId)
            .toSorted((a, b) => a.order - b.order);
          assertUnchanged(latestDayItems, changes);
          const targetOrders = latestDayItems.map((i) => i.order);
          const operations = draft.flatMap((item, idx) => {
            const current = latestDayItems.find((i) => i.activityId === item.activityId);
            const nextOrder = targetOrders[idx];
            const time = changes.find((change) => change.activityId === item.activityId)?.after;
            return current && nextOrder !== undefined && (current.order !== nextOrder || time)
              ? [{ type: 'upsert-item' as const, item: { ...current, order: nextOrder, time: time ?? current.time } }]
              : [];
          });
          return operations.length ? { operations, reason: '사용자가 일정 순서 변경' } : null;
        }),
      changes.length ? '일정 순서와 시간을 바꿨습니다.' : '일정 순서를 바꿨습니다.',
    );
    setOrderProposal(null);
    setOrderDraft(null);
    setDragIndex(null);
  }
  function moveDraftIndex(from: number, to: number) {
    setOrderDraft((current) => {
      if (!current || to < 0 || to >= current.length || from === to) {
        return current;
      }
      const next = [...current];
      const [moved] = next.splice(from, 1);
      if (moved) {
        next.splice(to, 0, moved);
      }
      return next;
    });
    setDragIndex(to);
  }
  /** 확인 대화상자에서 누른 뒤에만 호출한다. 연결된 이동은 저장소가 함께 제거하고 이전 계획 버전에는 남는다. */
  async function removeItem(item: PlanVersion['items'][number]) {
    if (!plan || !header) {
      return;
    }
    await action(() =>
      runFreshChangePlan(repo, header.tripId, (_latest, latestPlan) =>
        latestPlan.items.some((i) => i.activityId === item.activityId)
          ? {
              operations: [{ type: 'remove-item', activityId: item.activityId }],
              reason: '사용자가 활동을 일정에서 제거',
            }
          : null,
      ),
    );
  }
  /** AI 계획으로 장소가 생긴 뒤, 검색을 쓸 수 있고 사진 없는 장소가 있으면 일괄 넣기 창을 연다. */
  async function offerPlacePhotos(id: string) {
    if (!autoPhotosEnabled() || !(await photoSearchAvailable())) {
      return;
    }
    if ((await photoTargets(repo, id)).some((target) => !target.hasPhoto)) {
      setPhotoBatchTripId(id);
    }
  }
  function select(id: string) {
    setSelected(id);
    setTarget(null);
    setRecordContext(undefined);
    setPlanId('');
    setRetroOpen(false);
    setRetroDate('');
    setRetroPlanId('');
    setDayId('');
    setScheduleDayOpen(false);
    setOrderDraft(null);
    setDragIndex(null);
    setBookingHighlightId('');
    setOpenedAt(Temporal.Now.instant());
    setSearch('');
    setTab('일정');
    setPrepReturnTab('더보기');
    setBackTrail([]);
    setTripMenu(false);
  }
  function navigate(kind: ContentRevision['kind'], id: string, returnKey?: string) {
    const spot = returnKey ? markReturnSpot(returnKey) : undefined;
    setBackTrail((trail) => [...trail, { tab, target, context: recordContext, spot }]);
    setTarget({ kind, id });
    setTab('장소·지역');
    window.scrollTo(0, 0);
  }
  function goBack() {
    const previous = backTrail.at(-1);
    setBackTrail((trail) => trail.slice(0, -1));
    setTab(previous?.tab ?? '장소·지역');
    setTarget(previous?.target ?? null);
    setRecordContext(previous?.context);
    returnSpot.current = previous?.spot ?? null;
    window.scrollTo(0, 0);
  }
  /** 브라우저 뒤로 가기 한 번이 앱 안에서 하는 일: 창 닫기 → 장소 화면에서 이전 → 하루 일정에서 전체 일정 → 더보기 하위 화면에서 더보기 → 오늘. */
  function browserBack() {
    if (closeOpenDialog()) {
      return true;
    }
    if (tab === '장소·지역' && target) {
      goBack();
      return true;
    }
    if (tab === '전체 일정' && scheduleDayOpen) {
      setScheduleDayOpen(false);
      window.scrollTo(0, 0);
      return true;
    }
    if (tab === '준비' && prepReturnTab === '일정') {
      openTab('일정');
      return true;
    }
    if (tab !== '더보기' && moreTabs.includes(tab)) {
      openTab('더보기');
      return true;
    }
    if (tab !== '일정' && header) {
      openTab('일정');
      return true;
    }
    return false;
  }
  useBrowserBack(browserBack, () => hasOpenDialog() || (Boolean(header) && (tab !== '일정' || Boolean(target))));
  async function load(blob: Blob) {
    await action(async () => {
      setPreview(await readPackageFile(blob));
    }, '여행 파일을 확인했습니다. 추가 전에 내용을 검토하세요.');
  }
  async function openSampleTrip(short: boolean) {
    await action(async () => {
      const r = await fetch(appAssetUrl(`pilot/fixture-${short ? 'b' : 'a'}.zip`));
      if (!r.ok) {
        throw new Error('체험용 여행을 열 수 없습니다.');
      }
      const p = await readPackage(await r.blob());
      if (headers.some((h) => h.tripId === p.dataset.header.tripId)) {
        setSample(false);
        select(p.dataset.header.tripId);
        return;
      }
      await repo.prepareImport(p.dataset, p.assets, p.provenance, p.prepRecords);
      await repo.execute(
        command(p.dataset.header.tripId, 'ImportNewTrip', {
          packageId: p.provenance.packageId,
          packageDigest: p.provenance.packageDigest,
        }),
      );
      setSample(false);
      select(p.dataset.header.tripId);
    }, '체험용 여행을 열었습니다.');
  }
  async function record(
    outcome: RecordEditor['outcome'],
    item?: PlanVersion['items'][number],
    original?: Extract<FieldRecord, { kind: 'actual' }>,
    draft?: RecordDraft,
  ) {
    if (!header) {
      return;
    }
    await action(async () => {
      // 새 장소를 방금 저장했을 수 있으므로 기준 revision과 맥락은 저장소의 최신 값을 읽는다.
      const latest = (await repo.list()).find((row) => row.tripId === header.tripId) ?? header;
      const current = await repo.currentContext(header.tripId);
      setActualEditor({
        header: { ...latest },
        outcome,
        ...(plan ? { plan } : {}),
        ...(item ? { item } : {}),
        ...(original ? { original } : {}),
        ...(draft ? { draft } : {}),
        ...(original || draft
          ? {}
          : {
              defaultStart:
                outcome === 'visited' && item
                  ? visitFormDefault(latest, activeDay?.date)
                  : recordFormDefault(latest, activeDay?.date),
            }),
        current,
        context: original?.payload.contextRefs ?? (item && plan ? plan.contextRefs : current),
      });
    }, '');
  }
  /**
   * `방문 기록` 한 번 누르기: 기기 시계의 지금을 여행 시간대의 현지 시각으로 바로 저장한다.
   * 여행 시간대가 확인되지 않았으면 기기 시각으로 저장하고 시간대는 미확인으로 남긴다.
   * 시각·메모는 저장 뒤 `정정`으로 고친다. 저장에 실패하면 기존 폼을 연다.
   */
  async function quickVisit(item: PlanVersion['items'][number]) {
    if (!header || !plan) {
      return;
    }
    const start = visitNowTimeOrDevice(header);
    setError('');
    setBusy(true);
    try {
      const latest = (await repo.list()).find((row) => row.tripId === header.tripId) ?? header;
      const current = await repo.currentContext(header.tripId);
      const payload = actualPayload(
        undefined,
        { title: item.title, outcome: 'visited', note: '', start, placeId: '', tripId: header.tripId },
        plan.contextRefs,
        current,
        { planVersionId: plan.planVersionId, activityId: item.activityId },
      );
      const clock = start.precision === 'local' ? start.localTime : '';
      await repo.execute(
        command(
          header.tripId,
          'RecordActual',
          { record: { tripId: header.tripId, recordId: crypto.randomUUID(), kind: 'actual', sourceRefs: [], payload } },
          latest.domainRevision,
        ),
      );
      const clockLabel = 'timeZone' in start ? clock : `기기 시각 ${clock}`;
      setNotice(`${item.title} 방문을 ${clockLabel}에 기록했습니다. 시각·메모는 기록 탭에서 정정할 수 있습니다.`);
    } catch {
      setBusy(false);
      await record('visited', item);
      return;
    }
    setBusy(false);
  }
  /**
   * 기록 당시 연결된 장소를 당시 고정 revision으로 연다. 장소는 기록에 직접 연결했거나 기록한 계획 항목이 연결한 장소만 쓴다.
   * 맥락(contextRefs)에 우연히 들어 있는 다른 장소를 대신 열지 않는다.
   */
  async function openRecordedPlace(row: Extract<FieldRecord, { kind: 'actual' }>) {
    setError('');
    try {
      let placeId = row.payload.placeRef?.entityId;
      if (!placeId && row.payload.planVersionId && row.payload.activityId) {
        const linked = await repo.plan(row.tripId, row.payload.planVersionId);
        placeId = linked?.items.find((item) => item.activityId === row.payload.activityId)?.placeLinks[0]?.placeId;
      }
      if (!placeId) {
        setNotice('이 기록에는 연결된 장소 본문이 없습니다.');
        return;
      }
      setRecordContext(row.payload.contextRefs);
      navigate('place', placeId);
    } catch (e) {
      setError(errorText(e));
    }
  }
  async function removeItemOfPrep(item: BookingContent | TaskContent) {
    if (!header || !window.confirm('삭제할까요?')) {
      return;
    }
    await action(() => removePrepItem(repo, header, item), '삭제했습니다.');
  }
  async function toggleTask(task: Extract<ContentRevision, { kind: 'task' }>) {
    if (!header) {
      return;
    }
    const states = records
      .filter(
        (r): r is Extract<FieldRecord, { kind: 'task-state' }> =>
          r.kind === 'task-state' &&
          r.payload.taskRef.entityId === task.entityId &&
          r.payload.taskRef.revisionId === task.revisionId,
      )
      .sort((a, b) => b.commitSeq - a.commitSeq);
    const previous = states[0];
    await action(async () => {
      await repo.execute(
        command(
          header.tripId,
          'SetTaskState',
          {
            record: {
              tripId: header.tripId,
              recordId: crypto.randomUUID(),
              kind: 'task-state',
              sourceRefs: [],
              ...(previous ? { supersedes: previous.recordId } : {}),
              payload: {
                taskRef: {
                  tripId: header.tripId,
                  targetKind: 'task',
                  entityId: task.entityId,
                  revisionId: task.revisionId,
                },
                meaningFingerprint: task.payload.meaningFingerprint,
                completed: !previous?.payload.completed,
                contextRefs: await repo.currentContext(header.tripId),
              },
            },
          },
          header.domainRevision,
        ),
      );
    });
  }
  if (!ready && !error) {
    return (
      <main className="main">
        <p>여행 저장소를 여는 중입니다.</p>
      </main>
    );
  }
  // 여행이 없는 첫 화면에서는 새 여행 단추를 본문에 두고, 위쪽 여행 메뉴에는 겹쳐 두지 않는다.
  const emptyStart = tab !== '백업·복원' && meta?.mode !== 'legacy' && !header;
  const packagePicker = (label: string, extraClass = '') => (
    <label className={`file-picker button-picker ${extraClass}`.trim()}>
      {label}
      <input
        type="file"
        accept=".zip,application/zip"
        disabled={busy || meta?.mode !== 'v2'}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            void load(file);
          }
        }}
      />
    </label>
  );
  return (
    <MapProviderContext.Provider value={mapProvider}>
      <div className="content-app journey-layout">
        <header ref={topbarRef} className="journey-topbar">
          <a className="brand" aria-label="여행 가이드 열기" href={workspaceUrl('content', location.search)}>
            {header ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                <path d="M4 11 12 4l8 7M6 10v10h12V10" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              'travel-app'
            )}
          </a>
          {header ? (
            <h1 className="journey-location">
              <button
                type="button"
                className="trip-switch"
                aria-expanded={tripMenu}
                aria-controls="trip-library"
                onClick={() => setTripMenu((open) => !open)}
              >
                {tripDisplayName(header.name)}
                <span className="trip-caret" aria-hidden="true">
                  ▾
                </span>
              </button>
            </h1>
          ) : (
            <span className="journey-location">여행 가이드</span>
          )}
          {(header && isSampleTrip(header.tripId)) || reviewWorkspace(location.search) ? (
            <div className="journey-topbar-badges">
              {header && isSampleTrip(header.tripId) ? <span className="review-badge">체험용</span> : null}
              {reviewWorkspace(location.search) ? (
                <span className="review-badge" title="평소 사용하는 여행 저장소와 분리된 검토 공간입니다.">
                  검토 공간
                </span>
              ) : null}
            </div>
          ) : null}
        </header>
        {loadedHeaders !== undefined && tripMenu && header ? (
          <section className="journey-library" id="trip-library" aria-label="여행 전환·새 여행">
            <div className="trip-library-head">
              <h2>여행 목록</h2>
              <button
                type="button"
                className="primary trip-add-button"
                aria-label="새 여행"
                onClick={() => setNewTripChoice(true)}
                disabled={meta?.mode !== 'v2'}
              >
                +
              </button>
            </div>
            {tripDisplayName(header.name) !== header.name ? <p className="trip-full-name">{header.name}</p> : null}
            <nav className="trip-list-groups" aria-label="여행 선택">
              {(
                [
                  {
                    key: 'ongoing',
                    label: '진행 중',
                    items: headers.filter((h) => h.startDate <= deviceTodayDate && deviceTodayDate <= h.endDate),
                  },
                  {
                    key: 'upcoming',
                    label: '다가오는',
                    items: headers.filter((h) => h.startDate > deviceTodayDate),
                  },
                  {
                    key: 'past',
                    label: '지난 여행',
                    items: headers.filter((h) => h.endDate < deviceTodayDate),
                  },
                ] as const
              )
                .filter((group) => group.items.length > 0)
                .map((group) => (
                  <div className="trip-group" key={group.key}>
                    <h3 className="menu-group-title">{group.label}</h3>
                    <div className="menu-card">
                      {group.items.map((h) => (
                        <div className="trip-row" key={h.tripId}>
                          <button
                            type="button"
                            className={`trip-item ${h.tripId === tripId ? 'selected' : ''}`}
                            title={h.name}
                            onClick={() => select(h.tripId)}
                          >
                            <span className="trip-item-name">{tripDisplayName(h.name)}</span>
                            <span className="trip-item-dates">{formatDateRange(h.startDate, h.endDate)}</span>
                          </button>
                          <button
                            type="button"
                            className="menu-toggle trip-info-btn"
                            aria-label={`${tripDisplayName(h.name)} 정보`}
                            onClick={() => setRenameTarget(h)}
                          >
                            <span aria-hidden="true">⋯</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </nav>
          </section>
        ) : null}
        <main className="main" id="content-main">
          <ErrorText error={error} />
          {notice ? (
            <p role="status" className="toast-notice">
              {notice}
            </p>
          ) : null}
          {!online ? (
            <p role="status" className="offline">
              오프라인 · 저장된 가이드 조회와 현장 기록을 이용할 수 있습니다.
            </p>
          ) : null}
          {tab === '백업·복원' ? (
            // 시작 화면에서 복원하면 여행이 생기므로, 여행 유무로 갈리기 전에 두어 완료 안내가 사라지지 않게 한다.
            <Suspense
              fallback={
                <p role="status" className="tool-loading">
                  백업·복원 화면을 여는 중입니다.
                </p>
              }
            >
              <Recovery
                repo={repo}
                tripId={tripId}
                backLabel={header ? '‹ 더보기' : '‹ 돌아가기'}
                onBack={() => openTab(header ? '더보기' : '일정')}
              />
            </Suspense>
          ) : meta?.mode === 'legacy' ? (
            <section className="notice">
              <h1>기존 여행을 확인해 주세요</h1>
              <p>기존 원문을 보존한 채 새 가이드 저장소로 전환할 수 있습니다.</p>
              <button
                onClick={() =>
                  void action(async () => setLegacy(await repo.prepareLegacy()), '전환 전 내용을 검토하세요.')
                }
              >
                기존 여행 전환 검토
              </button>
            </section>
          ) : !header ? (
            <section className="empty-start">
              <h1>첫 여행을 만들어 보세요</h1>
              <p>새 여행을 만들거나 체험용 여행으로 둘러보세요.</p>
              <div className="button-row start-buttons">
                <button
                  type="button"
                  className="primary"
                  onClick={() => setNewTrip(true)}
                  disabled={meta?.mode !== 'v2'}
                >
                  새 여행
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiFlowStep(undefined);
                    setPlanBrief(true);
                  }}
                  disabled={meta?.mode !== 'v2'}
                >
                  AI로 계획 만들기
                </button>
                <button type="button" onClick={() => setSample(true)} disabled={busy || meta?.mode !== 'v2'}>
                  체험용 여행 둘러보기
                </button>
                <button type="button" disabled={!ready} onClick={() => openTab('백업·복원')}>
                  백업 파일로 복원
                </button>
              </div>
              <div className="start-row start-advanced">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setAiFlowStep(3);
                    setPlanBrief(true);
                  }}
                  disabled={meta?.mode !== 'v2'}
                >
                  AI 결과 붙여넣기
                </button>
                {packagePicker('고급: 여행 파일 가져오기', 'text-button-picker')}
              </div>
            </section>
          ) : (
            <>
              {historical ? <p className="notice">과거 계획 · 당시 콘텐츠를 고정해 조회합니다.</p> : null}
              {(() => {
                const renderDayView = (showBackToSchedule: boolean) => {
                  if (!plan || !activeDay) {
                    return null;
                  }
                  const dayNum = plan.days.toSorted((a, b) => a.ordinal - b.ordinal).indexOf(activeDay) + 1;
                  const dayRegionNames = [...new Set(activeDay.regionIds.map(regionName).filter(Boolean))];
                  const cityFallback =
                    !dayRegionNames.length && activeDay.cityText && activeDay.cityText !== activeDay.title
                      ? activeDay.cityText
                      : '';
                  const headingRegion = dayRegionNames.join(', ') || cityFallback || undefined;
                  const overnightName = activeDay.overnightRegionId ? regionName(activeDay.overnightRegionId) : '';
                  const extraOvernight = headingRegion
                    ? overnightName
                      ? overnightName !== headingRegion
                        ? overnightName
                        : undefined
                      : undefined
                    : overnightName || undefined;
                  const dayStays = staysOn(plan, activeDay.date);
                  const todayId = duringTrip && !historical ? openingDayId : undefined;
                  const places = dayItems
                    .toSorted((a, b) => a.order - b.order)
                    .flatMap((item) => item.placeLinks)
                    .flatMap((link) => activePlaces.find((p) => p.entityId === link.placeId) ?? []);
                  const stops = places
                    .map((place) => ({ name: place.payload.name, query: placeQuery(place, catalogRegionContents) }))
                    .filter((stop, index, all) => stop.query !== all[index - 1]?.query);
                  // AI로 만든 여행은 날짜에 지역이 없을 수 있어 장소의 지역, 도시 글, 첫 장소 순으로 찾는다.
                  const placeRegion = places.flatMap((place) => place.payload.regionIds).map(regionName)[0];
                  const region = dayRegionNames[0] || placeRegion || activeDay.cityText || stops[0]?.name || '';
                  const dayMenuActions: MenuAction[] = [
                    ...(!historical && dayItems.length > 1
                      ? [{ label: '순서 바꾸기', onSelect: () => setOrderDraft([...dayItems]) }]
                      : []),
                    { label: '날짜 정보 수정', disabled: historical, onSelect: () => setDayInfoOpen(true) },
                    ...(canEditPrep && stops.length
                      ? [
                          {
                            label: '지도 검색어 고치기',
                            onSelect: () => setMapNames([...new Set(places.map((p) => p.entityId))]),
                          },
                        ]
                      : []),
                    ...dayStays.map((stay) => ({
                      label: '숙박 수정',
                      ariaLabel: `${stay.baseText} 수정`,
                      hint: dayStays.length > 1 ? stay.baseText : undefined,
                      disabled: historical,
                      onSelect: () => setStayEditor({ header: { ...header }, plan, stay }),
                    })),
                    { label: '날짜 더하기', disabled: historical, onSelect: () => setAddDayOpen(true) },
                    ...(planEmpty ? [{ label: 'AI로 첫 일정 만들기', onSelect: () => setFirstPlan(true) }] : []),
                    {
                      label: 'AI로 일정 고치기',
                      disabled: historical || meta?.mode !== 'v2',
                      onSelect: () => {
                        setExportDate(activeDay.date);
                        setUpdateExport(true);
                      },
                    },
                  ];
                  const addActions: MenuAction[] = [
                    {
                      label: '활동',
                      disabled: historical,
                      onSelect: () => setPlanEditor({ header: { ...header }, plan, dayId: activeDay.dayId }),
                    },
                    ...(activePlaces.length
                      ? [
                          {
                            label: '저장한 장소',
                            disabled: historical,
                            onSelect: () => setSchedulePlace({ dayId: activeDay.dayId }),
                          },
                        ]
                      : []),
                    {
                      label: '숙박',
                      disabled: historical,
                      onSelect: () => setStayEditor({ header: { ...header }, plan, date: activeDay.date }),
                    },
                    {
                      label: '이동',
                      hint: dayItems.length < 2 ? '활동이 2개 이상일 때' : undefined,
                      disabled: historical || dayItems.length < 2,
                      onSelect: () => setLegEditor({ header: { ...header }, plan, dayId: activeDay.dayId }),
                    },
                    ...(duringTrip ? [{ label: '예정 외 기록', onSelect: () => void record('unplanned') }] : []),
                  ];
                  const nextId =
                    !showBackToSchedule && !historical
                      ? nextDayActivity(dayItems, activeDay.date, (id) => dayRecords?.byActivity.get(id), now)
                          ?.activityId
                      : undefined;
                  const pastIds = new Set(pastDayActivityIds(dayItems, nextId, now));
                  const pastUnrecorded = [...pastIds].filter((id) => !dayRecords?.byActivity.get(id)).length;
                  return (
                    <section className="day-page">
                      {showBackToSchedule ? (
                        <button
                          type="button"
                          className="back-to-more back-link"
                          onClick={() => setScheduleDayOpen(false)}
                        >
                          ‹ 일정
                        </button>
                      ) : null}
                      {tripEnded ? (
                        <p className="notice single-line-banner">
                          여행이 끝났습니다 ·{' '}
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => {
                              openTab('실제 기록');
                              setRetroOpen(true);
                            }}
                          >
                            회고
                          </button>
                        </p>
                      ) : null}
                      <DayStrip plan={plan} dayId={activeDay.dayId} todayId={todayId} onSelect={openDay} />
                      {todayId && todayId !== activeDay.dayId ? (
                        <button type="button" className="text-button go-today" onClick={() => openDay(todayId)}>
                          오늘로 ›
                        </button>
                      ) : null}
                      <DayLead
                        day={activeDay}
                        dayNumber={dayNum}
                        items={dayItems}
                        legs={plan.legs}
                        catalog={catalog}
                        headingRegion={headingRegion}
                        overnightRegion={extraOvernight}
                        recordOf={(activityId) => dayRecords?.byActivity.get(activityId)}
                        now={now}
                        showNow={!showBackToSchedule}
                        busy={busy}
                        onVisit={(item) => void quickVisit(item)}
                        onAddActivity={
                          historical
                            ? undefined
                            : () => setPlanEditor({ header: { ...header }, plan, dayId: activeDay.dayId })
                        }
                        stays={dayStays.map((stay) => (
                          <p key={stay.stayId} className="day-stay">
                            숙박: {stay.baseText}
                            {stayClock(stay.time.start)}
                          </p>
                        ))}
                        menu={
                          orderDraft ? null : (
                            <ActionMenu
                              label="이 날 메뉴"
                              text="날짜 ⋯"
                              sheet={formatLongDate(activeDay.date)}
                              actions={dayMenuActions}
                            />
                          )
                        }
                        onNavigate={(kind, id) => navigate(kind, id, 'next-place')}
                      />
                      {canEditPrep && header ? (
                        <MapNameFill
                          repo={repo}
                          header={header}
                          places={activePlaces.filter((place) => needsMapName(place, header.defaultTimeZone))}
                          regions={catalogRegionContents}
                          onFilled={setNotice}
                        />
                      ) : null}
                      <DayOuting date={activeDay.date} region={region} stops={stops} />
                      <DayPhotos
                        repo={repo}
                        day={activeDay}
                        items={plan.items}
                        places={activePlaces}
                        context={context}
                      />
                      {orderDraft ? (
                        <div className="day-toolbar">
                          <div className="button-row">
                            <button
                              type="button"
                              className="primary"
                              disabled={busy}
                              onClick={() => proposeOrder(orderDraft)}
                            >
                              완료
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOrderDraft(null);
                                setDragIndex(null);
                              }}
                            >
                              취소
                            </button>
                          </div>
                        </div>
                      ) : null}
                      <div className="day-timeline" ref={timelineListRef}>
                        {orderDraft ? (
                          orderDraft.map((item, idx) => (
                            <article
                              key={item.activityId}
                              data-order-item={item.activityId}
                              className={`content-row drag-order-item${dragIndex === idx ? ' dragging' : ''}`}
                              onPointerMove={(e) => {
                                if (dragIndex === null || !timelineListRef.current) {
                                  return;
                                }
                                const rows = [
                                  ...timelineListRef.current.querySelectorAll<HTMLElement>('[data-order-item]'),
                                ];
                                const targetIdx = rows.findIndex((row) => {
                                  const rect = row.getBoundingClientRect();
                                  return e.clientY >= rect.top && e.clientY <= rect.bottom;
                                });
                                if (targetIdx >= 0 && targetIdx !== dragIndex) {
                                  moveDraftIndex(dragIndex, targetIdx);
                                }
                              }}
                              onPointerUp={() => setDragIndex(null)}
                              onPointerCancel={() => setDragIndex(null)}
                            >
                              <button
                                type="button"
                                className="drag-handle"
                                aria-label={`${item.title} 순서 끌기`}
                                onPointerDown={(e) => {
                                  e.currentTarget.setPointerCapture(e.pointerId);
                                  setDragIndex(idx);
                                }}
                              >
                                ≡
                              </button>
                              <div className="drag-item-info">
                                <strong>{item.title}</strong>
                                <span className="muted">{planTimeLabel(item.time)}</span>
                              </div>
                              <div className="drag-step-buttons">
                                <button
                                  type="button"
                                  aria-label={`${item.title} 위로`}
                                  disabled={idx === 0}
                                  onClick={() => moveDraftIndex(idx, idx - 1)}
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  aria-label={`${item.title} 아래로`}
                                  disabled={idx === orderDraft.length - 1}
                                  onClick={() => moveDraftIndex(idx, idx + 1)}
                                >
                                  ▼
                                </button>
                              </div>
                            </article>
                          ))
                        ) : (
                          <>
                            {pastIds.size ? (
                              <button
                                type="button"
                                className="past-toggle"
                                aria-expanded={showPast}
                                onClick={() => setShowPast(!showPast)}
                              >
                                지난 일정 {pastIds.size}개{pastUnrecorded ? ` · 기록 안 함 ${pastUnrecorded}개` : ''}
                                <span aria-hidden="true">{showPast ? ' ▾' : ' ›'}</span>
                              </button>
                            ) : null}
                            {(() => {
                              return dayItems.map((i) => {
                                if (pastIds.has(i.activityId) && !showPast) {
                                  return null;
                                }
                                const placeId = i.placeLinks[0]?.placeId;
                                const targetPlace = placeId
                                  ? activePlaces.find((p) => p.entityId === placeId)
                                  : undefined;
                                const placeName =
                                  catalog.find(
                                    (c): c is Extract<ContentRevision, { kind: 'place' }> =>
                                      c.kind === 'place' && c.entityId === placeId,
                                  )?.payload.name ?? placeId;
                                const hasPlacePhoto = Boolean(
                                  targetPlace?.payload.assetRefs.find((asset) => asset.role === 'hero') ??
                                  targetPlace?.payload.assetRefs[0],
                                );
                                const photoActionLabel = hasPlacePhoto ? '장소 사진 바꾸기' : '장소 사진 넣기';
                                const isCurrentCard = i.activityId === nextId;
                                const canLinkPlace = !placeId && !historical && meta?.mode === 'v2';
                                // 확실한 것은 자동으로 잇는다. 여럿이거나 불확실한 것만 카드에서 묻는다.
                                const match = canLinkPlace ? matchPlace(i, activePlaces) : undefined;
                                const unsure = match && 'candidates' in match ? match.candidates : [];
                                const openPlaceLink = () =>
                                  setLinkTarget({
                                    header: { ...header },
                                    item: i,
                                    dayRegionId: activeDay.regionIds[0],
                                  });
                                const mapUrl = mapHref(
                                  catalog.find(
                                    (content) => content.kind === 'map-target' && content.entityId === i.mapTargetId,
                                  ),
                                  mapProvider,
                                );
                                const menuActions: MenuAction[] = [
                                  ...(dayRecords?.byActivity.get(i.activityId)
                                    ? []
                                    : [{ label: '방문 기록', disabled: busy, onSelect: () => void quickVisit(i) }]),
                                  { label: '건너뜀 기록', onSelect: () => void record('skipped', i) },
                                  {
                                    label: '메모',
                                    onSelect: () =>
                                      setNoteTarget({
                                        header: { ...header },
                                        label: i.title,
                                        ref: {
                                          tripId: header.tripId,
                                          targetKind: 'activity',
                                          entityId: i.activityId,
                                          planVersionId: plan.planVersionId,
                                        },
                                      }),
                                  },
                                  ...(mapUrl ? [{ label: '외부 지도 열기', href: mapUrl }] : []),
                                  ...(!mapUrl && targetPlace
                                    ? [
                                        {
                                          label: '지도에서 보기',
                                          href: mapSearchUrl(
                                            placeQuery(targetPlace, catalogRegionContents),
                                            mapProvider,
                                          ),
                                        },
                                        {
                                          label: '길찾기',
                                          href: mapDirectionsUrl(
                                            placeQuery(targetPlace, catalogRegionContents),
                                            mapProvider,
                                          ),
                                        },
                                      ]
                                    : []),
                                  ...(placeId && meta?.mode === 'v2'
                                    ? [
                                        {
                                          label: photoActionLabel,
                                          ariaLabel: `${placeName} ${photoActionLabel}`,
                                          disabled: historical,
                                          onSelect: () => setPhotoPlace(targetPlace),
                                        },
                                      ]
                                    : []),
                                  ...(canLinkPlace
                                    ? [
                                        {
                                          label: '장소 연결',
                                          divider: true,
                                          onSelect: openPlaceLink,
                                        },
                                      ]
                                    : []),
                                  ...(showBackToSchedule
                                    ? [
                                        {
                                          label: '일정 수정',
                                          divider: !canLinkPlace,
                                          disabled: historical,
                                          onSelect: () => setPlanEditor({ header: { ...header }, plan, item: i }),
                                        },
                                        {
                                          label: '일정에서 제거',
                                          danger: true,
                                          disabled: historical || busy,
                                          onSelect: () => setRemoveTarget(i),
                                        },
                                      ]
                                    : []),
                                ];
                                return (
                                  <Fragment key={i.activityId}>
                                    {(timelinePlacement.before.get(i.activityId) ?? []).map(renderRecordCard)}
                                    <article
                                      className={`content-row timeline-stop${isCurrentCard ? ' timeline-current' : ''}`}
                                    >
                                      <div className="activity-actions">
                                        <ActionMenu
                                          label={`${i.title} 더보기 메뉴`}
                                          sheet={i.title}
                                          actions={menuActions}
                                        />
                                      </div>
                                      <p className="timeline-time" title={timeLabel(i.time.start)}>
                                        {planTimeLabel(i.time)}
                                      </p>
                                      {!isCurrentCard
                                        ? (() => {
                                            const category = visibleActivityCategory(i.category);
                                            return category ? (
                                              <p className="muted activity-category">{category}</p>
                                            ) : null;
                                          })()
                                        : null}
                                      <h3>{i.title}</h3>
                                      {targetPlace ? <ClosedNotice place={targetPlace} date={activeDay.date} /> : null}
                                      {placeId && !isCurrentCard ? (
                                        <button
                                          type="button"
                                          className="place-chip"
                                          aria-label={`장소 안내 · ${placeName}`}
                                          data-return={`activity-${i.activityId}`}
                                          onClick={() => navigate('place', placeId, `activity-${i.activityId}`)}
                                        >
                                          <svg className="pin-icon" viewBox="0 0 24 24" aria-hidden="true">
                                            <path d="M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11Zm0-8.8a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z" />
                                          </svg>
                                          {placeName}
                                          <span aria-hidden="true"> ›</span>
                                        </button>
                                      ) : unsure.length ? (
                                        <button
                                          type="button"
                                          className="place-chip place-chip-empty"
                                          aria-label={`${i.title} 장소 확인`}
                                          onClick={openPlaceLink}
                                        >
                                          장소 확인: {unsure.map((place) => place.payload.name).join(' · ')}
                                        </button>
                                      ) : null}
                                      {isCurrentCard ? (
                                        <p className="muted timeline-current-marker">지금·다음 카드에 표시 중</p>
                                      ) : (
                                        <>
                                          {(() => {
                                            const photo = activityPhoto(i, activePlaces, dayPhotoPlan?.photos ?? []);
                                            const visitId = i.placeLinks.find(
                                              (link) => link.relation === 'visit',
                                            )?.placeId;
                                            const photoLabel =
                                              activePlaces.find((p) => p.entityId === visitId)?.payload.name ?? i.title;
                                            return photo ? (
                                              <figure className="activity-photo">
                                                <AssetImage
                                                  repo={repo}
                                                  tripId={header.tripId}
                                                  assetId={
                                                    context
                                                      ? photo.assetId
                                                      : (thumbnails.get(photo.assetId) ?? photo.assetId)
                                                  }
                                                  context={context}
                                                  alt={photoLabel}
                                                  className="activity-thumb"
                                                  hideWhenMissing
                                                />
                                                <figcaption>{photoLabel}</figcaption>
                                              </figure>
                                            ) : null;
                                          })()}
                                          <RecordBadge
                                            record={dayRecords?.byActivity.get(i.activityId)}
                                            planDate={activeDay.date}
                                          />
                                          <p>{displayMemo(i.summary)}</p>
                                          {i.menuText ? <p>식사·메뉴: {i.menuText}</p> : null}
                                          {i.reservationText ? <p>예약 안내: {i.reservationText}</p> : null}
                                          {i.executionNote ? <p>{i.executionNote}</p> : null}
                                          {i.executionMarkers.map((marker, index) => (
                                            <p key={index} className="muted">
                                              {marker.label} · {marker.detail}
                                            </p>
                                          ))}
                                          {i.optional ? <p className="muted">선택 활동</p> : null}
                                          {i.officialUrl ? (
                                            <a
                                              className="official-link"
                                              href={i.officialUrl}
                                              target="_blank"
                                              rel="noreferrer"
                                            >
                                              공식 안내
                                            </a>
                                          ) : null}
                                        </>
                                      )}
                                      <SavedNotes
                                        notes={notesForTarget(records, {
                                          tripId: header.tripId,
                                          targetKind: 'activity',
                                          entityId: i.activityId,
                                        })}
                                      />
                                      {plan.legs
                                        .filter(
                                          (leg) => leg.dayId === activeDay.dayId && leg.fromActivityId === i.activityId,
                                        )
                                        .map((leg) => {
                                          const label = `${i.title} → ${plan.items.find((item) => item.activityId === leg.toActivityId)?.title}`;
                                          return (
                                            <div className="timeline-leg" key={leg.legId}>
                                              <LegLine
                                                label={label}
                                                adjacent={isAdjacentLeg(leg, dayItems)}
                                                summary={legSummary(leg)}
                                                onEdit={
                                                  historical
                                                    ? undefined
                                                    : () =>
                                                        setLegEditor({
                                                          header: { ...header },
                                                          plan,
                                                          dayId: leg.dayId,
                                                          leg,
                                                        })
                                                }
                                              />
                                              <MapLink
                                                target={catalog.find(
                                                  (content) =>
                                                    content.kind === 'map-target' &&
                                                    content.entityId === leg.mapTargetId,
                                                )}
                                              />
                                            </div>
                                          );
                                        })}
                                    </article>
                                  </Fragment>
                                );
                              });
                            })()}
                            {timelinePlacement.trailing.map(renderRecordCard)}
                          </>
                        )}
                      </div>
                      <DayBookings
                        items={dayItems}
                        catalog={catalog}
                        bookings={looseBookings(
                          catalog.filter((c): c is BookingContent => c.kind === 'booking'),
                          dayItems,
                          activeDay.date,
                        )}
                        onSelectBooking={(bid) => {
                          openTab('준비', tab === '일정' ? '일정' : '더보기');
                          setBookingHighlightId(bid);
                        }}
                      />
                      <DayDetails
                        repo={repo}
                        day={activeDay}
                        context={context}
                        onNavigate={(kind, id) => navigate(kind, id, `day-guide-${id}`)}
                      />
                      <div className="stay-leg-actions day-add-actions" role="group" aria-label="일정 추가">
                        <ActionMenu label="추가" text="+ 추가" sheet="추가" actions={addActions} />
                      </div>
                      {!showBackToSchedule && todayBackupPrompt ? (
                        <p className="muted today-backup-prompt">
                          <button type="button" className="text-button" onClick={() => openTab('백업·복원')}>
                            {todayBackupPrompt}
                          </button>
                        </p>
                      ) : null}
                    </section>
                  );
                };
                const sortedDays = plan ? plan.days.toSorted((a, b) => a.ordinal - b.ordinal) : [];
                const firstDay = sortedDays[0];
                const firstDayItems = firstDay
                  ? plan!.items.filter((i) => i.dayId === firstDay.dayId).toSorted((a, b) => a.order - b.order)
                  : [];
                const taskItems = catalog.filter(
                  (c): c is Extract<ContentRevision, { kind: 'task' }> => c.kind === 'task',
                );
                const remainingTasks = taskItems.filter((task) => {
                  const state = records
                    .filter(
                      (r): r is Extract<FieldRecord, { kind: 'task-state' }> =>
                        r.kind === 'task-state' &&
                        r.payload.taskRef.entityId === task.entityId &&
                        r.payload.taskRef.revisionId === task.revisionId,
                    )
                    .toSorted((a, b) => b.commitSeq - a.commitSeq)[0];
                  return !state?.payload.completed;
                }).length;
                const postSummary = tripPhase === 'after' ? tripPostSummary(plan, records) : undefined;
                const daysUntil =
                  tripPhase === 'before' && todayTripDate ? daysUntilDate(todayTripDate, header.startDate) : 0;
                return (
                  <>
                    {planEmpty && (tab === '일정' || (tab === '전체 일정' && !scheduleDayOpen)) ? (
                      <FirstPlanCard onStart={() => setFirstPlan(true)} />
                    ) : null}
                    {tab === '전체 일정' && plan ? (
                      scheduleDayOpen ? (
                        renderDayView(true)
                      ) : (
                        <ScheduleOverview
                          plan={plan}
                          todayId={duringTrip && !historical ? openingDayId : undefined}
                          onSelect={openScheduleDay}
                          regionName={regionName}
                          bookings={catalog.filter((c): c is BookingContent => c.kind === 'booking')}
                        />
                      )
                    ) : null}
                    {tab === '일정' && plan ? (
                      historical || tripPhase === 'during' ? (
                        renderDayView(false)
                      ) : tripPhase === 'before' ? (
                        <section className="day-page today-phase-page">
                          <article className="today-summary-card">
                            <p className="journey-label">여행 전</p>
                            <h2>
                              D-{daysUntil} · {formatLongDate(header.startDate)}
                            </h2>
                            <div className="button-row">
                              <button type="button" onClick={() => openTab('준비', '일정')}>
                                {remainingTasks > 0 ? `할 일 ${remainingTasks}개 남음` : '준비 보기'}
                              </button>
                            </div>
                          </article>
                          {firstDay ? (
                            <section className="today-preview" aria-label="첫째 날 일정 미리보기">
                              <h3>첫째 날 · {firstDay.title || formatLongDate(firstDay.date)}</h3>
                              {firstDayItems.length ? (
                                <ul className="today-preview-list">
                                  {firstDayItems.slice(0, 3).map((item) => (
                                    <li key={item.activityId}>
                                      <span className="muted">{clockLabel(item.time.start)}</span> {item.title}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="muted">아직 첫째 날 활동이 없습니다.</p>
                              )}
                              <div className="button-row">
                                <button
                                  type="button"
                                  className="primary"
                                  onClick={() => openScheduleDay(firstDay.dayId)}
                                >
                                  첫째 날 보기
                                </button>
                                <button type="button" onClick={() => openTab('전체 일정')}>
                                  전체 일정 보기
                                </button>
                              </div>
                            </section>
                          ) : null}
                        </section>
                      ) : (
                        <section className="day-page today-phase-page">
                          <article className="today-summary-card">
                            <p className="journey-label">여행 완료</p>
                            <h2>{tripDisplayName(header.name)}</h2>
                            {postSummary ? (
                              <p className="today-after-summary">
                                방문 {postSummary.visited} · 건너뜀 {postSummary.skipped} · 예정 외{' '}
                                {postSummary.unplanned} · 기록 없음 {postSummary.missing}
                              </p>
                            ) : null}
                            <div className="button-row">
                              <button
                                type="button"
                                className="primary"
                                onClick={() => {
                                  openTab('실제 기록');
                                  setRetroOpen(true);
                                }}
                              >
                                회고
                              </button>
                              <button type="button" onClick={() => openTab('전체 일정')}>
                                전체 일정 보기
                              </button>
                            </div>
                          </article>
                        </section>
                      )
                    ) : null}
                  </>
                );
              })()}
              {tab === '더보기' ? (
                <section className="more-page">
                  <h2>더보기</h2>
                  <nav className="more-groups" aria-label="더보기 메뉴">
                    <section className="more-list">
                      <h3>여행 준비</h3>
                      <div className="menu-card">
                        {tripMaterialItems.map((item) => (
                          <button key={item.tab} onClick={() => openTab(item.tab)}>
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </section>
                    <section className="more-list">
                      <h3>계획</h3>
                      <div className="menu-card">
                        {planItems.map((item) => (
                          <button key={item.tab} onClick={() => openTab(item.tab)}>
                            {item.label}
                          </button>
                        ))}
                        <button disabled={!ready || !header} onClick={() => setRenameTarget(header)}>
                          여행 정보
                        </button>
                      </div>
                    </section>
                    <section className="more-list">
                      <h3>데이터</h3>
                      <div className="menu-card">
                        <button
                          disabled={!ready}
                          aria-describedby="more-last-backup"
                          onClick={() => openTab('백업·복원')}
                        >
                          백업·복원
                        </button>
                        <button disabled={!ready || !header} onClick={() => openTab('내보내기')}>
                          내보내기
                        </button>
                      </div>
                      <p className="muted" id="more-last-backup">
                        {lastBackupText(readLastBackup(browserStorage(), location.search), new Date())}
                      </p>
                    </section>
                    <section className="more-list">
                      <h3>앱 의견</h3>
                      <div className="menu-card">
                        <button type="button" onClick={() => setFeedbackOpen(true)}>
                          앱 불편 메모
                        </button>
                      </div>
                      <p className="muted">여행 중 불편했던 점을 한 줄씩 남깁니다.</p>
                    </section>
                    <details className="more-advanced">
                      <summary>고급</summary>
                      <section className="more-list">
                        <div className="menu-card">
                          {packagePicker('여행 파일 가져오기')}
                          <button type="button" disabled={busy || meta?.mode !== 'v2'} onClick={() => setSample(true)}>
                            체험용 여행 열기
                          </button>
                          <button
                            type="button"
                            disabled={!header || meta?.mode !== 'v2' || historical}
                            onClick={() => setPlaceMarks(true)}
                          >
                            메모 속 장소 이름 정리
                          </button>
                          <button
                            type="button"
                            disabled={!header || meta?.mode !== 'v2' || historical}
                            onClick={() => setPhotoBatchTripId(header?.tripId ?? null)}
                          >
                            장소 사진 일괄 넣기
                          </button>

                          <button type="button" onClick={() => openTab('가져오기 기록')}>
                            가져오기 기록
                          </button>
                          <button type="button" onClick={() => openTab('계획 버전')}>
                            계획 버전
                          </button>
                          {showDevTools() ? (
                            <button type="button" onClick={() => openTab('AI 시험 도구')}>
                              개발용: 모의 변경안
                            </button>
                          ) : null}
                        </div>
                        <p className="muted">메모에 적힌 장소 이름과 안내 연결을 정리합니다.</p>
                      </section>
                    </details>
                    <div className="menu-card more-destructive">
                      <button
                        className="danger"
                        disabled={!ready || !header || meta?.mode !== 'v2'}
                        onClick={() => openTab('여행 삭제')}
                      >
                        여행 삭제
                      </button>
                    </div>
                  </nav>
                </section>
              ) : null}
              {tab === '내보내기' && header ? (
                <TripExportPanel repo={repo} tripId={header.tripId} onBack={() => openTab('더보기')} />
              ) : null}
              {tab === '여행 삭제' ? (
                <section className="more-page">
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>여행 삭제</h2>
                  <TripDeletePanel
                    repo={repo}
                    headers={headers}
                    backupText={lastBackupText(readLastBackup(browserStorage(), location.search), new Date())}
                    onBackup={() => openTab('백업·복원')}
                    onBeforeDelete={async (ids) => {
                      setHiddenTrips((previous) => [...previous, ...ids]);
                      setPlanId('');
                      setDayId('');
                      // 화면이 다른 여행으로 바뀐 뒤에 지운다.
                      await new Promise((resolve) => setTimeout(resolve, 50));
                    }}
                    onDeleted={(deletedIds, attemptedIds) => {
                      // 지우지 못한 여행은 다시 보인다. 지운 여행은 목록이 다시 읽힐 때까지 계속 뺀다.
                      const failed = attemptedIds.filter((id) => !deletedIds.includes(id));
                      setHiddenTrips((previous) => previous.filter((id) => !failed.includes(id)));
                      if (selected && deletedIds.includes(selected)) {
                        setSelected('');
                      }
                      setNotice(`여행 ${deletedIds.length}개를 삭제했습니다.`);
                    }}
                  />
                </section>
              ) : null}
              {tab === '계획 버전' ? (
                <section className="more-page">
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>계획 버전</h2>
                  <p className="muted">
                    이전 버전을 고르면 당시 일정과 콘텐츠를 그대로 조회합니다. 기록은 바꾸지 않습니다.
                  </p>
                  <div className="version-controls">
                    <label>
                      계획 버전
                      <select
                        value={planId}
                        onChange={(e) => {
                          setPlanId(e.target.value);
                          setTarget(null);
                          setRecordContext(undefined);
                          setDayId('');
                          setBackTrail([]);
                        }}
                      >
                        <option value="">현재 계획</option>
                        {history
                          .toSorted((a, b) => b.number - a.number)
                          .map((p) => (
                            <option key={p.planVersionId} value={p.planVersionId}>
                              계획 {p.number} · {p.reason}
                            </option>
                          ))}
                      </select>
                    </label>
                    {/* CL-45: iPhone의 선택 상자는 고른 글을 잘라 보여 주므로, 보고 있는 계획 전체를 아래에 글로 적는다. */}
                    {viewedVersion ? (
                      <p className="version-summary">
                        보고 있는 계획: 계획 {viewedVersion.number} · {viewedVersion.reason}
                      </p>
                    ) : null}
                    <details className="version-revision">
                      <summary>자세히</summary>
                      <p className="muted">저장 번호(revision) {header.domainRevision}</p>
                    </details>
                  </div>
                </section>
              ) : null}
              {tab === '장소·지역' ? (
                target ? (
                  <>
                    <button className="back-to-more back-link" onClick={goBack}>
                      {backTrail.at(-1)?.tab === '준비'
                        ? '‹ 준비'
                        : backTrail.at(-1)?.tab === '일정'
                          ? '‹ 오늘'
                          : backTrail.at(-1)?.tab === '전체 일정'
                            ? '‹ 일정'
                            : backTrail.at(-1)?.tab === '실제 기록'
                              ? '‹ 기록'
                              : backTrail.at(-1)?.target
                                ? '‹ 이전'
                                : '‹ 가이드'}
                    </button>
                    <GuideDetail
                      key={`${header.tripId}-${target.kind}-${target.id}`}
                      repo={repo}
                      header={header}
                      target={target}
                      context={context}
                      regions={catalog.filter(
                        (c): c is Extract<ContentRevision, { kind: 'region' }> => c.kind === 'region',
                      )}
                      onNavigate={navigate}
                      onSaved={(message) => setNotice(message ?? '본문을 저장했습니다.')}
                      onAddPhoto={historical || meta?.mode !== 'v2' ? undefined : (place) => setPhotoPlace(place)}
                    />
                    {plan && target.kind === 'place' && !historical && meta?.mode === 'v2' ? (
                      <button className="primary" onClick={() => setSchedulePlace({ placeId: target.id })}>
                        일정에 넣기
                      </button>
                    ) : null}
                    {canEditPrep && target.kind === 'place' && needsBooking(activePlaces, target.id) ? (
                      <button onClick={() => setBookingDialog({ placeId: target.id })}>예약 기록 넣기</button>
                    ) : null}
                    {plan && target.kind === 'place' ? (
                      <PlaceSchedule plan={plan} placeId={target.id} onOpenDay={openScheduleDay} />
                    ) : null}
                    {backTrail.at(-1)?.tab === '준비' ? (
                      <button className="back-to-more back-link" onClick={goBack}>
                        ‹ 준비
                      </button>
                    ) : null}
                  </>
                ) : (
                  <section>
                    <div className="guide-list-head">
                      <h2>가이드</h2>
                      <ActionMenu
                        label="가이드 추가"
                        icon="plus"
                        actions={[
                          { label: '지역 작성', disabled: historical, onSelect: () => setAuthoring('region') },
                          { label: '장소 작성', disabled: historical, onSelect: () => setAuthoring('place') },
                          {
                            label: '장소 사진 일괄 넣기',
                            disabled: historical || meta?.mode !== 'v2',
                            onSelect: () => setPhotoBatchTripId(header?.tripId ?? null),
                          },
                          {
                            label: '장소 본문 채우기',
                            disabled: historical || meta?.mode !== 'v2',
                            onSelect: () => setPlaceBodyOpen(true),
                          },
                        ]}
                      />
                    </div>
                    <label className="guide-search">
                      이름·지역 검색
                      <input value={search} onChange={(e) => setSearch(e.target.value)} />
                    </label>
                    {catalog.every((c) => c.kind !== 'place' && c.kind !== 'region') ? (
                      <p className="notice">
                        아직 지역이나 장소가 없습니다. 오른쪽 위 + 메뉴에서 첫 장소를 작성해 보세요.
                      </p>
                    ) : null}
                    <GuideList
                      repo={repo}
                      context={context}
                      catalog={catalog}
                      plan={plan}
                      records={records}
                      search={search}
                      onClearSearch={() => setSearch('')}
                      onOpen={(kind, id) => navigate(kind, id)}
                      onAssignRegions={historical || meta?.mode !== 'v2' ? undefined : () => setRegionAssign(true)}
                      thumbnails={context ? undefined : thumbnails}
                      onAddPhoto={
                        historical || meta?.mode !== 'v2'
                          ? undefined
                          : (placeId) => setPhotoPlace(activePlaces.find((p) => p.entityId === placeId))
                      }
                    />
                  </section>
                )
              ) : null}
              {tab === '준비' ? (
                <section className="more-page prep-page">
                  <button className="back-to-more back-link" onClick={() => openTab(prepReturnTab)}>
                    {prepReturnTab === '일정' ? '‹ 오늘' : '‹ 더보기'}
                  </button>
                  <h2>준비</h2>
                  {(() => {
                    const taskItems = catalog.filter(
                      (c): c is Extract<ContentRevision, { kind: 'task' }> => c.kind === 'task',
                    );
                    const latestStateOf = (task: Extract<ContentRevision, { kind: 'task' }>) =>
                      records
                        .filter(
                          (r): r is Extract<FieldRecord, { kind: 'task-state' }> =>
                            r.kind === 'task-state' &&
                            r.payload.taskRef.entityId === task.entityId &&
                            r.payload.taskRef.revisionId === task.revisionId,
                        )
                        .toSorted((a, b) => b.commitSeq - a.commitSeq)[0];
                    const sortedTasks = taskItems
                      .map((task) => ({ task, completed: latestStateOf(task)?.payload.completed ?? false }))
                      .toSorted((a, b) => Number(a.completed) - Number(b.completed));
                    const remaining = sortedTasks.filter((t) => !t.completed).length;
                    const bookings = catalog
                      .filter((c): c is Extract<ContentRevision, { kind: 'booking' }> => c.kind === 'booking')
                      .toSorted((a, b) =>
                        `${a.payload.time.start.date ?? '9999'} ${bookingClock(a.payload)}`.localeCompare(
                          `${b.payload.time.start.date ?? '9999'} ${bookingClock(b.payload)}`,
                        ),
                      );
                    return (
                      <>
                        <section className="prep-section-block" aria-label="할 일">
                          <div className="prep-section-head">
                            <h3 className="prep-group-heading">할 일</h3>
                            <span className="muted">{remaining}개 남음</span>
                            <button type="button" disabled={!canEditPrep} onClick={() => setTaskDialog(true)}>
                              + 할 일
                            </button>
                          </div>
                          {sortedTasks.length ? (
                            <div className="task-check-list">
                              {sortedTasks.map(({ task, completed }) => (
                                <div className="task-row" key={task.entityId}>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={completed}
                                    disabled={busy}
                                    className={`task-check-btn${completed ? ' completed' : ''}`}
                                    onClick={() => void toggleTask(task)}
                                  >
                                    <span className="task-checkbox-box" aria-hidden="true">
                                      {completed ? '✓' : ''}
                                    </span>
                                    <span className="task-check-text">
                                      <strong>{task.payload.label}</strong>
                                      {task.payload.detail ? (
                                        <span className="muted">{task.payload.detail}</span>
                                      ) : null}
                                    </span>
                                  </button>
                                  {canEditPrep && !task.sourceRefs.length ? (
                                    <ActionMenu
                                      label={`${task.payload.label} 할 일 메뉴`}
                                      actions={[
                                        { label: '삭제', danger: true, onSelect: () => void removeItemOfPrep(task) },
                                      ]}
                                    />
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="muted">등록된 할 일이 없습니다.</p>
                          )}
                        </section>
                        <section className="prep-section-block" aria-label="예약">
                          <div className="prep-section-head">
                            <h3 className="prep-group-heading">예약</h3>
                            <button
                              type="button"
                              disabled={!canEditPrep}
                              onClick={() => setBookingDialog({ booking: undefined })}
                            >
                              + 예약
                            </button>
                            <button type="button" disabled={!canEditPrep} onClick={() => setBookingImport(true)}>
                              메일에서 가져오기
                            </button>
                          </div>
                          {bookings.length ? (
                            bookings.map((b) => (
                              <Booking
                                key={b.entityId}
                                repo={repo}
                                header={header}
                                booking={b}
                                highlighted={bookingHighlightId === b.entityId}
                                onSaved={() => setNotice('예약 상태를 저장했습니다.')}
                                onEdit={canEditPrep ? () => setBookingDialog({ booking: b }) : undefined}
                                onRemove={
                                  canEditPrep && !b.sourceRefs.length ? () => void removeItemOfPrep(b) : undefined
                                }
                              />
                            ))
                          ) : (
                            <p className="muted">저장된 예약이 없습니다.</p>
                          )}
                        </section>
                        <section className="prep-section-block" aria-label="회화">
                          <h3 className="prep-group-heading">회화</h3>
                          {(() => {
                            const phraseBooks = catalog.filter(
                              (c): c is Extract<ContentRevision, { kind: 'phrase-book' }> => c.kind === 'phrase-book',
                            );
                            return phraseBooks.length ? (
                              phraseBooks.map((c) => (
                                <section key={c.entityId}>
                                  <h4>{localeDisplayName(c.payload.locale)}</h4>
                                  <p>{c.payload.note}</p>
                                  {c.payload.phrases.map((p) => (
                                    <article className="content-row" key={p.id}>
                                      <h5>{p.text}</h5>
                                      <p>{[p.translation, p.pronunciationHint].filter(Boolean).join(' · ')}</p>
                                      <p>{p.usageNote}</p>
                                    </article>
                                  ))}
                                </section>
                              ))
                            ) : (
                              <p className="muted">저장된 회화가 없습니다.</p>
                            );
                          })()}
                        </section>
                        <section className="prep-section-block" aria-label="가이드">
                          <h3 className="prep-group-heading">가이드</h3>
                          <div className="button-row">
                            <button disabled={historical} onClick={() => setAuthoring('guide')}>
                              여행 가이드 작성
                            </button>
                          </div>
                          <nav className="preparation-links" aria-label="여행 자료">
                            {prepSections(
                              guides.filter(isReadingGuide).filter(isGuideContent),
                              regionList,
                              plan?.days ?? [],
                            ).map((section) => (
                              <section key={section.key} className="prep-section" aria-label={section.title}>
                                <h4 className="prep-section-title">{section.title}</h4>
                                <div className="button-row">
                                  {section.entries.map(({ content, label }) => (
                                    <button key={content.entityId} onClick={() => navigate('guide', content.entityId)}>
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              </section>
                            ))}
                          </nav>
                          <details className="source-inspection">
                            <summary>참고 가이드</summary>
                            {guideLabels(
                              guides
                                .filter(isGuideContent)
                                .filter((c) => c.payload.documentKind !== 'place-guide' && !isReadingGuide(c)),
                              regionList,
                            ).map(({ content, label }) => (
                              <button key={content.entityId} onClick={() => navigate('guide', content.entityId)}>
                                {label}
                              </button>
                            ))}
                          </details>
                        </section>
                        <section className="prep-section-block" aria-label="AI 준비 자료">
                          <h3 className="prep-group-heading">AI 준비 자료</h3>
                          <TripPrepRecords repo={repo} tripId={header.tripId} onNotice={setNotice} />
                        </section>
                      </>
                    );
                  })()}
                </section>
              ) : null}
              {tab === '지도' ? (
                <section className="more-page">
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>지도·동선</h2>
                  <p className="muted">장소·이동 경로를 외부 지도에서 엽니다. 지도 연결에는 인터넷이 필요합니다.</p>
                  {canEditPrep && activePlaces.length ? (
                    <button type="button" onClick={() => setMapNames(activePlaces.map((p) => p.entityId))}>
                      지도 검색어 고치기
                    </button>
                  ) : null}
                  {plan ? <TripPlaceMaps plan={plan} places={activePlaces} regions={catalogRegionContents} /> : null}
                  {catalog
                    .filter((c): c is Extract<ContentRevision, { kind: 'map-target' }> => c.kind === 'map-target')
                    .map((m) => (
                      <p key={m.entityId}>
                        {m.payload.label} ·{' '}
                        {m.payload.mapKind === 'place' ? (
                          <a href={mapHref(m, mapProvider)} target="_blank" rel="noreferrer">
                            외부 지도 열기
                          </a>
                        ) : m.payload.mapKind === 'route' ? (
                          <a href={mapHref(m, mapProvider)} target="_blank" rel="noreferrer">
                            외부 동선 열기
                          </a>
                        ) : (
                          '지도 대상 아님'
                        )}
                      </p>
                    ))}
                </section>
              ) : null}
              {tab === '실제 기록' ? (
                <section className="record-page">
                  <div className="section-head-row">
                    <h2>여행 기록</h2>
                    <div className="section-head-actions">
                      <div
                        className="segment-control record-segment-control"
                        role="tablist"
                        aria-label="기록 보기 전환"
                      >
                        <button type="button" role="tab" aria-selected={!retroOpen} onClick={() => setRetroOpen(false)}>
                          기록
                        </button>
                        <button type="button" role="tab" aria-selected={retroOpen} onClick={() => setRetroOpen(true)}>
                          회고
                        </button>
                      </div>
                      {!retroOpen ? (
                        <ActionMenu
                          label="기록 추가"
                          icon="plus"
                          actions={[
                            { label: '예정 외 활동 기록', onSelect: () => void record('unplanned') },
                            {
                              label: '여행 메모 쓰기',
                              onSelect: () =>
                                setNoteTarget({
                                  header: { ...header },
                                  label: tripDisplayName(header.name),
                                  ref: { tripId: header.tripId, targetKind: 'trip', entityId: header.tripId },
                                }),
                            },
                          ]}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setNoteTarget({
                              header: { ...header },
                              label: tripDisplayName(header.name),
                              ref: { tripId: header.tripId, targetKind: 'trip', entityId: header.tripId },
                            })
                          }
                        >
                          여행 메모
                        </button>
                      )}
                    </div>
                  </div>
                  {retroOpen ? (
                    retroTrip && retroTrip.header.tripId === header.tripId ? (
                      <Retrospective
                        repo={repo}
                        trip={retroTrip}
                        date={retroDateFor(retroTrip)}
                        planVersionId={retroPlanId}
                        onDate={setRetroDate}
                        onPlanVersion={setRetroPlanId}
                        onOpenPlace={(r) => void openRecordedPlace(r)}
                        onOpenPlanPlace={(placeId, refs) => {
                          setRecordContext(refs);
                          navigate('place', placeId);
                        }}
                        onOpenEvidence={(ref) => {
                          setRecordContext([ref]);
                          navigate('evidence', ref.entityId);
                        }}
                      />
                    ) : (
                      <p>회고를 읽는 중입니다.</p>
                    )
                  ) : (
                    <ActualTimeline
                      repo={repo}
                      records={records}
                      targetNames={targetNames}
                      placeNames={recordedPlaces}
                      defaultZone={confirmedZone(header)}
                      onCorrect={(r) => void record(r.payload.outcome, undefined, r)}
                      onContext={(r) => void openRecordedPlace(r)}
                    />
                  )}
                </section>
              ) : null}
              {tab === '변경안' && plan ? (
                <section className="more-page ai-helper">
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>AI 도우미</h2>
                  {planEmpty ? <FirstPlanCard onStart={() => setFirstPlan(true)} /> : null}
                  <section className="ai-helper-block" aria-label="챗봇으로 일정 고치기">
                    <h3>챗봇으로 일정 고치기</h3>
                    <p className="muted">요청서를 챗봇에 붙여 넣고, 받은 답을 다시 붙여 넣습니다.</p>
                    <div className="button-row">
                      <button
                        type="button"
                        disabled={historical || meta?.mode !== 'v2'}
                        onClick={() => {
                          setExportDate(undefined);
                          setUpdateExport(true);
                        }}
                      >
                        요청서 만들기
                      </button>
                      <button
                        type="button"
                        disabled={historical || meta?.mode !== 'v2'}
                        onClick={() => setPlanPaste(true)}
                      >
                        AI 결과 붙여넣기
                      </button>
                    </div>
                  </section>
                  <section className="ai-helper-block" aria-label="받은 변경안">
                    <ProposalPanel
                      repo={repo}
                      header={header}
                      plan={plan}
                      proposals={proposals}
                      onSaved={() => setNotice('변경안 처리를 저장했습니다.')}
                    />
                  </section>
                  {aiApiAvailable ? (
                    <details
                      className="ai-helper-block ai-live-section"
                      open={aiLiveOpen}
                      onToggle={(event) => {
                        const open = event.currentTarget.open;
                        if (open !== aiLiveOpen) {
                          setAiLiveToggle({ tripId: header.tripId, open });
                        }
                      }}
                    >
                      <summary>
                        앱에서 바로 조사 <span className="muted">AI 서버로 조사 · 하루 사용 한도 안</span>
                      </summary>
                      {aiLiveOpen ? (
                        <AiResearchPanel
                          repo={repo}
                          header={header}
                          onSaved={() => setNotice('변경안 처리를 저장했습니다.')}
                        />
                      ) : null}
                    </details>
                  ) : null}
                </section>
              ) : null}
              {tab === 'AI 시험 도구' && plan ? (
                <section>
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>개발용: 모의 변경안</h2>
                  <AiTestToolsPanel
                    repo={repo}
                    header={header}
                    plan={plan}
                    onSaved={() => setNotice('모의 변경안을 저장했습니다. AI 도우미의 받은 변경안에서 검토하세요.')}
                  />
                </section>
              ) : null}
              {tab === '가져오기 기록' ? (
                <section>
                  <button className="back-to-more back-link" onClick={() => openTab('더보기')}>
                    ‹ 더보기
                  </button>
                  <h2>가져오기 기록</h2>
                  <p>새 패키지의 여행 ID가 같으면 차이를 검토한 뒤 적용합니다.</p>
                  {imports.map((p) => (
                    <article key={p.packageId} className="content-row">
                      <p>원본 계보: {p.lineageId}</p>
                      <p>패키지 {p.packageId}</p>
                      <details>
                        <summary>변환·손실 보고서</summary>
                        <pre>{JSON.stringify(p.report, null, 2)}</pre>
                      </details>
                    </article>
                  ))}
                </section>
              ) : null}
            </>
          )}
        </main>
        {header ? (
          <nav className="journey-bottomnav" aria-label="주요 메뉴">
            {journeyTabs.map((item) => {
              // 다른 화면에서 연 장소·지역은 출발한 탭에 머문 것으로 보인다.
              const openTabName = tab === '장소·지역' && target ? (backTrail[0]?.tab ?? tab) : tab;
              const navTab = openTabName === '준비' && prepReturnTab === '일정' ? '일정' : openTabName;
              const current = item.tab === '더보기' ? moreTabs.includes(navTab) : navTab === item.tab;
              return (
                <button key={item.tab} aria-current={current ? 'page' : undefined} onClick={() => openNavTab(item.tab)}>
                  <JourneyIcon name={item.icon} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}
        {orderProposal && plan && activeDay ? (
          <RetimeDialog
            retiming={orderProposal.retiming}
            items={orderProposal.draft}
            dayDate={activeDay.date}
            legCount={connectedLegCount(plan, [
              ...orderProposal.retiming.changes.map((change) => change.activityId),
              ...orderProposal.draft
                .filter((i, idx) => dayItems[idx]?.activityId !== i.activityId)
                .map((i) => i.activityId),
            ])}
            busy={busy}
            keepLabel="순서만 바꾸기"
            onApply={(changes) => void saveOrder(orderProposal.draft, changes)}
            onKeep={() => void saveOrder(orderProposal.draft, [])}
            onClose={() => setOrderProposal(null)}
          />
        ) : null}
        {removeTarget && plan ? (
          <RemoveItemDialog
            item={removeTarget}
            connectedLegs={
              plan.legs.filter(
                (leg) => leg.fromActivityId === removeTarget.activityId || leg.toActivityId === removeTarget.activityId,
              ).length
            }
            busy={busy}
            onClose={() => setRemoveTarget(null)}
            onConfirm={() => {
              const item = removeTarget;
              setRemoveTarget(null);
              void removeItem(item);
            }}
          />
        ) : null}
        {dayInfoOpen && header && plan && activeDay ? (
          <DayInfoDialog
            repo={repo}
            header={header}
            plan={plan}
            day={activeDay}
            onClose={() => setDayInfoOpen(false)}
            onSaved={() => {
              setDayInfoOpen(false);
              setNotice('날짜 정보를 저장했습니다.');
            }}
          />
        ) : null}
        {addDayOpen && header && plan ? (
          <AddDayDialog
            repo={repo}
            header={header}
            plan={plan}
            startBlocked={blocksPrependDay(records)}
            onClose={() => setAddDayOpen(false)}
            onSaved={(newDayId) => {
              setAddDayOpen(false);
              openDay(newDayId);
              setNotice('날짜를 더했습니다.');
            }}
            onRemoved={() => {
              setAddDayOpen(false);
              setNotice('날짜를 뺐습니다.');
            }}
          />
        ) : null}
        {feedbackOpen ? <AppFeedback tripName={header?.name} onClose={() => setFeedbackOpen(false)} /> : null}
        {renameTarget ? (
          <TripRenameDialog
            repo={repo}
            header={renameTarget}
            onClose={() => setRenameTarget(null)}
            onSaved={() => {
              setRenameTarget(null);
              setNotice('여행 정보를 저장했습니다.');
            }}
          />
        ) : null}
        {sample ? (
          <Modal title="체험용 여행 선택" onClose={() => setSample(false)}>
            <p>실제 여행 데이터가 없는 체험용 표본입니다. 바로 열립니다.</p>
            {[false, true].map((short) => (
              <button key={String(short)} disabled={busy} onClick={() => void openSampleTrip(short)}>
                {short ? '가상 미술 여행 B · 1일' : '가상 산책 여행 A · 3일'}
              </button>
            ))}
          </Modal>
        ) : null}
        {preview ? (
          <Modal title="여행 패키지 미리보기" onClose={() => setPreview(null)}>
            <h3 title={preview.dataset.header.name}>{tripDisplayName(preview.dataset.header.name)}</h3>
            <p>
              {
                preview.dataset.plans.find((p) => p.planVersionId === preview.dataset.header.currentPlanVersionId)?.days
                  .length
              }
              일 · 콘텐츠 {preview.dataset.heads.length}개 · 첨부 {preview.assets.size}개
            </p>
            <p>검증된 파일·참조를 확인했습니다. 실제 원천의 표시·권리 검증과는 구분됩니다.</p>
            <ErrorText error={error} />
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void action(
                  async () => {
                    const p = preview,
                      jobId = await repo.prepareImport(p.dataset, p.assets, p.provenance, p.prepRecords);
                    if (headers.some((h) => h.tripId === p.dataset.header.tripId)) {
                      setReview(await repo.reviewReimport(jobId));
                      setPreview(null);
                    } else {
                      await repo.execute(
                        command(p.dataset.header.tripId, 'ImportNewTrip', {
                          packageId: p.provenance.packageId,
                          packageDigest: p.provenance.packageDigest,
                        }),
                      );
                      setPreview(null);
                      select(p.dataset.header.tripId);
                    }
                  },
                  headers.some((h) => h.tripId === preview.dataset.header.tripId)
                    ? '차이 검토를 준비했습니다.'
                    : '여행을 추가했습니다.',
                )
              }
            >
              {headers.some((h) => h.tripId === preview.dataset.header.tripId) ? '재가져오기 차이 검토' : '여행에 추가'}
            </button>
          </Modal>
        ) : null}
        {review ? (
          <ReimportReview
            repo={repo}
            review={review}
            onClose={() => setReview(null)}
            onSaved={() => {
              setReview(null);
              setNotice('검토한 선택을 저장했습니다.');
            }}
          />
        ) : null}
        {legacy ? (
          <Modal title="기존 여행 전환 확인" onClose={() => setLegacy(null)}>
            <p>{legacy.originals.length}개 여행 · 원문과 과거 계획/실제 기록을 보존합니다.</p>
            {legacy.converted
              .flatMap((c) => c.warnings)
              .map((w, n) => (
                <p key={n}>{w}</p>
              ))}
            <ErrorText error={error} />
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                void action(async () => {
                  await repo.activateLegacy(legacy);
                  setLegacy(null);
                }, '기존 여행을 전환했습니다. 옛 화면은 읽기 전용입니다.')
              }
            >
              원문 보존 후 전환
            </button>
          </Modal>
        ) : null}
        {newTripChoice ? (
          <Modal title="새 여행" onClose={() => setNewTripChoice(false)}>
            <div className="start-choice-list">
              <button
                type="button"
                className="start-choice-card"
                onClick={() => {
                  setNewTripChoice(false);
                  setNewTrip(true);
                }}
              >
                <strong>직접 만들기</strong>
                <span className="muted">여행 이름과 날짜를 적어 빈 일정부터 채웁니다.</span>
              </button>
              <button
                type="button"
                className="start-choice-card"
                onClick={() => {
                  setNewTripChoice(false);
                  setAiFlowStep(undefined);
                  setPlanBrief(true);
                }}
              >
                <strong>AI로 계획 만들기</strong>
                <span className="muted">질문에 답해 요청서를 복사하거나 챗봇 결과를 붙여 넣습니다.</span>
              </button>
            </div>
            <div className="start-choice-foot">
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setNewTripChoice(false);
                  setAiFlowStep(3);
                  setPlanBrief(true);
                }}
              >
                AI 결과 붙여넣기
              </button>
            </div>
          </Modal>
        ) : null}
        {schedulePlace && header && plan ? (
          <SchedulePlaceDialog
            repo={repo}
            header={header}
            plan={plan}
            places={activePlaces}
            place={activePlaces.find((candidate) => candidate.entityId === schedulePlace.placeId)}
            dayId={schedulePlace.dayId}
            onClose={() => setSchedulePlace(undefined)}
            onSaved={(_dayId, message) => {
              setSchedulePlace(undefined);
              setNotice(message);
            }}
          />
        ) : null}
        {linkTarget ? (
          <PlaceLinkDialog
            repo={repo}
            header={linkTarget.header}
            item={linkTarget.item}
            places={activePlaces}
            regions={regionList}
            dayRegionId={linkTarget.dayRegionId}
            onClose={() => setLinkTarget(undefined)}
            onSaved={(name) => {
              setLinkTarget(undefined);
              setNotice(`‘${name}’ 장소를 연결했습니다.`);
            }}
          />
        ) : null}
        {photoPlace ? (
          <PlacePhotoSheet
            key={photoPlace.entityId}
            repo={repo}
            place={photoPlace}
            regionName={photoPlace.payload.regionIds.map(regionName).find(Boolean)}
            onClose={() => setPhotoPlace(undefined)}
            onSaved={() => {
              setPhotoPlace(undefined);
              setNotice('사진을 넣었습니다.');
            }}
          />
        ) : null}
        {regionAssign && header ? (
          <RegionAssign
            repo={repo}
            header={header}
            regions={regionList}
            places={activePlaces.filter(
              (place) => !place.payload.regionIds.some((id) => regionList.some((region) => region.entityId === id)),
            )}
            onClose={() => setRegionAssign(false)}
            onSaved={(count) => {
              setRegionAssign(false);
              setNotice(`장소 ${count}곳의 지역을 정했습니다.`);
            }}
          />
        ) : null}
        {newTrip ? (
          <TripCreator
            repo={repo}
            onClose={() => setNewTrip(false)}
            onSaved={(id) => {
              setNewTrip(false);
              select(id);
              setNotice('여행을 만들었습니다.');
            }}
          />
        ) : null}
        {planBrief ? (
          <PlanBriefDialog
            repo={repo}
            existing={headers.map((h) => ({ name: h.name, startDate: h.startDate, endDate: h.endDate }))}
            initialStep={aiFlowStep}
            onClose={() => setPlanBrief(false)}
            onSaved={(id, resultText) => {
              setPlanBrief(false);
              select(id);
              setNotice(`여행을 만들었습니다. ${resultText}`);
              void offerPlacePhotos(id);
            }}
          />
        ) : null}
        {firstPlan && header && plan ? (
          <FirstPlanDialog
            key={header.tripId}
            repo={repo}
            header={header}
            plan={plan}
            places={catalogPlaces}
            regions={catalogRegions}
            bookings={catalog.filter((c): c is BookingContent => c.kind === 'booking')}
            trips={headers.map((h) => ({ tripId: h.tripId, name: h.name }))}
            onClose={() => setFirstPlan(false)}
            onApplied={(resultText) => {
              setFirstPlan(false);
              void offerPlacePhotos(header.tripId);
              setNotice(`첫 일정을 저장했습니다. ${resultText}`);
            }}
          />
        ) : null}
        {updateExport && header ? (
          <UpdateExportDialog
            repo={repo}
            header={header}
            places={catalogPlaces}
            regions={catalogRegions}
            initialDate={exportDate}
            initialKind={exportKind}
            onClose={() => {
              setUpdateExport(false);
              setExportKind(undefined);
            }}
            onPaste={() => {
              setUpdateExport(false);
              setExportKind(undefined);
              setPlanPaste(true);
            }}
          />
        ) : null}
        {photoBatchTripId ? (
          <PlacePhotoBatch
            key={photoBatchTripId}
            repo={repo}
            tripId={photoBatchTripId}
            onClose={() => setPhotoBatchTripId(null)}
            onSaved={(count) => {
              setPhotoBatchTripId(null);
              setNotice(`장소 사진 ${count}장을 넣었습니다.`);
            }}
            onMakePlaces={() => {
              setPhotoBatchTripId(null);
              setExportDate(undefined);
              setExportKind('places');
              setUpdateExport(true);
            }}
          />
        ) : null}
        {placeMarks && header ? (
          <PlaceMarksDialog
            repo={repo}
            tripId={header.tripId}
            onClose={() => setPlaceMarks(false)}
            onFinished={(resultText) => {
              setPlaceMarks(false);
              setNotice(`장소를 정리했습니다. ${resultText}`);
            }}
          />
        ) : null}
        {planPaste ? (
          <PlanPasteDialog
            repo={repo}
            existing={headers.map((h) => ({ name: h.name, startDate: h.startDate, endDate: h.endDate }))}
            onClose={() => setPlanPaste(false)}
            current={
              header
                ? {
                    header,
                    places: catalogPlaces,
                    regions: catalogRegions,
                    trips: headers.map((h) => ({ tripId: h.tripId, name: h.name })),
                  }
                : undefined
            }
            onUpdated={(resultText) => {
              setPlanPaste(false);
              if (header) {
                void offerPlacePhotos(header.tripId);
              }
              setNotice(`계획을 고쳤습니다. ${resultText}. 이전 버전은 버전 목록에 남아 있습니다.`);
            }}
            onSaved={(id, resultText) => {
              setPlanPaste(false);
              select(id);
              setNotice(`여행을 만들었습니다. ${resultText}`);
              void offerPlacePhotos(id);
            }}
          />
        ) : null}
        {taskDialog && header ? (
          <TaskDialog
            repo={repo}
            header={header}
            onClose={() => setTaskDialog(false)}
            onSaved={(message) => {
              setTaskDialog(false);
              setNotice(message);
            }}
          />
        ) : null}
        {bookingDialog && header ? (
          <BookingDialog
            repo={repo}
            header={header}
            booking={bookingDialog.booking}
            prefill={placeBookingPrefill(
              activePlaces.find((candidate) => candidate.entityId === bookingDialog.placeId),
              plan,
            )}
            onClose={() => setBookingDialog(undefined)}
            onSaved={(message) => {
              setBookingDialog(undefined);
              setNotice(message);
            }}
          />
        ) : null}
        {mapNames && header ? (
          <MapNamesDialog
            repo={repo}
            header={header}
            places={activePlaces.filter((p) => mapNames.includes(p.entityId))}
            regions={catalogRegionContents}
            onClose={() => setMapNames(undefined)}
            onSaved={setNotice}
          />
        ) : null}
        {bookingImport && header ? (
          <BookingImportDialog
            repo={repo}
            header={header}
            bookings={catalog.filter((c): c is BookingContent => c.kind === 'booking')}
            onClose={() => setBookingImport(false)}
            onSaved={setNotice}
          />
        ) : null}
        {actualEditor ? (
          <ActualEditor
            repo={repo}
            editor={actualEditor}
            places={activePlaces}
            onClose={() => setActualEditor(null)}
            onNewPlace={(draft) => {
              setActualEditor(null);
              setPlaceDraft(draft);
              setAuthoring('place');
            }}
            onSaved={() => {
              const savedUnplannedToday =
                actualEditor.outcome === 'unplanned' && !actualEditor.original && tab === '일정';
              setActualEditor(null);
              setNotice(
                savedUnplannedToday
                  ? '예정 외 활동을 기록했습니다. 아래 타임라인과 기록 탭에서 볼 수 있습니다.'
                  : '실제 기록을 저장했습니다.',
              );
            }}
          />
        ) : null}
        {authoring === 'region' && header ? (
          <RegionAuthoring
            repo={repo}
            header={{ ...header }}
            onClose={() => setAuthoring(null)}
            onSaved={(regionId) => {
              setAuthoring(null);
              setNotice('지역을 저장했습니다.');
              navigate('region', regionId);
            }}
          />
        ) : null}
        {authoring === 'place' && header ? (
          <PlaceAuthoring
            repo={repo}
            header={{ ...header }}
            regions={catalog.filter((c): c is Extract<ContentRevision, { kind: 'region' }> => c.kind === 'region')}
            onClose={() => {
              setAuthoring(null);
              if (placeDraft) {
                const draft = placeDraft;
                setPlaceDraft(null);
                void record(draft.outcome, undefined, undefined, draft);
              }
            }}
            onSaved={(placeId) => {
              setAuthoring(null);
              setNotice('장소와 설명을 저장했습니다.');
              if (placeDraft) {
                const draft = { ...placeDraft, placeId };
                setPlaceDraft(null);
                void record(draft.outcome, undefined, undefined, draft);
                return;
              }
              navigate('place', placeId);
            }}
          />
        ) : null}
        {placeBodyOpen && header ? (
          <PlaceBodyFillDialog
            repo={repo}
            header={header}
            onClose={() => setPlaceBodyOpen(false)}
            onSaved={(count) => {
              setPlaceBodyOpen(false);
              setNotice(`장소 본문 ${count}곳을 저장했습니다.`);
            }}
          />
        ) : null}
        {authoring === 'guide' && header ? (
          <GuideAuthoring
            repo={repo}
            header={{ ...header }}
            onClose={() => setAuthoring(null)}
            onSaved={(guideId) => {
              setAuthoring(null);
              setNotice('여행 가이드를 저장했습니다.');
              navigate('guide', guideId);
            }}
          />
        ) : null}
        {stayEditor ? (
          <StayEditor
            repo={repo}
            editor={stayEditor}
            regions={catalog.filter((c): c is Extract<ContentRevision, { kind: 'region' }> => c.kind === 'region')}
            onClose={() => setStayEditor(null)}
            onSaved={(message) => {
              setStayEditor(null);
              setNotice(message);
            }}
          />
        ) : null}
        {legEditor ? (
          <LegEditor
            repo={repo}
            editor={legEditor}
            onClose={() => setLegEditor(null)}
            onSaved={(message) => {
              setLegEditor(null);
              setNotice(message);
            }}
          />
        ) : null}
        {planEditor ? (
          <PlanEditor
            repo={repo}
            places={catalog.filter((c): c is Extract<ContentRevision, { kind: 'place' }> => c.kind === 'place')}
            editor={planEditor}
            recorded={new Set(dayRecords?.byActivity.keys() ?? [])}
            onClose={() => setPlanEditor(null)}
            onSaved={() => {
              setPlanEditor(null);
              setNotice('새 계획 버전을 저장했습니다.');
            }}
          />
        ) : null}
        {noteTarget ? (
          <NoteEditor
            repo={repo}
            target={noteTarget}
            records={records}
            onClose={() => setNoteTarget(null)}
            onSaved={() => {
              setNoteTarget(null);
              setNotice('메모를 저장했습니다.');
            }}
          />
        ) : null}
      </div>
    </MapProviderContext.Provider>
  );
}
/** 숙박 줄의 시각. 날짜는 날짜 머리에 이미 있으므로 체크인 시각이나 원문 표현이 있을 때만 붙인다. */
function stayClock(time: TimeSpec) {
  if (time.precision === 'local' || time.precision === 'instant') {
    return ` · 체크인 ${time.localTime.slice(0, 5)}`;
  }
  if (time.precision === 'text') {
    return ` · ${time.rawText}`;
  }
  return '';
}
function connectedLegCount(plan: PlanVersion, activityIds: string[]) {
  const ids = new Set(activityIds);
  return plan.legs.filter((leg) => ids.has(leg.fromActivityId) || ids.has(leg.toActivityId)).length;
}

function RemoveItemDialog({
  item,
  connectedLegs,
  busy,
  onClose,
  onConfirm,
}: {
  item: PlanVersion['items'][number];
  connectedLegs: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal title="일정에서 제거할까요?" onClose={onClose}>
      <p>
        <strong>{item.title}</strong>을(를) 이 계획에서 제거합니다. 이전 계획 버전과 이미 남긴 기록은 그대로 남습니다.
      </p>
      {connectedLegs > 0 ? <p className="notice">연결된 이동 {connectedLegs}개 — 제거하면 함께 제거됩니다.</p> : null}
      <div className="button-row dialog-actions">
        <button className="danger" disabled={busy} onClick={onConfirm}>
          제거 확인
        </button>
        <button onClick={onClose}>취소</button>
      </div>
    </Modal>
  );
}
function Booking({
  repo,
  header,
  booking,
  highlighted = false,
  onSaved,
  onEdit,
  onRemove,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  booking: Extract<ContentRevision, { kind: 'booking' }>;
  highlighted?: boolean;
  onSaved: () => void;
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  const [edit, setEdit] = useState(false),
    [status, setStatus] = useState(bookingStatusLabel(booking.payload.status)),
    [expected, setExpected] = useState({ domain: header.domainRevision, revision: booking.revisionId }),
    [error, setError] = useState('');
  return (
    <article className={`content-row${highlighted ? ' booking-highlighted' : ''}`} data-booking-id={booking.entityId}>
      <h3>{booking.payload.title}</h3>
      <p>
        <span className="status-badge">{bookingStatusLabel(booking.payload.status)}</span>
      </p>
      <p>
        {[
          booking.sourceRefs.length ? timeLabel(booking.payload.time.start) : bookingWhen(booking.payload),
          booking.payload.nextActionText,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {booking.payload.passNote ? <p>{booking.payload.passNote}</p> : null}
      {booking.payload.planB ? <p>대안: {booking.payload.planB}</p> : null}
      {booking.payload.note && booking.payload.note !== '예약 실행 아님' ? <p>{booking.payload.note}</p> : null}
      {booking.payload.privateDetails?.confirmationCode && !booking.sourceRefs.length ? (
        <p>예약 번호: {booking.payload.privateDetails.confirmationCode}</p>
      ) : null}
      {onEdit || onRemove ? (
        <div className="button-row">
          {onEdit ? (
            <button type="button" aria-label={`${booking.payload.title} 수정`} onClick={onEdit}>
              수정
            </button>
          ) : null}
          {onRemove ? (
            <button type="button" aria-label={`${booking.payload.title} 삭제`} onClick={onRemove}>
              삭제
            </button>
          ) : null}
        </div>
      ) : null}
      <details hidden={!booking.sourceRefs.length}>
        <summary>자세히</summary>
        {booking.payload.note === '예약 실행 아님' ? <p className="muted">{booking.payload.note}</p> : null}
        <p className="muted">다음 행동 시각: {timeLabel(booking.payload.actionTiming)}</p>
        <p className="muted">
          원천:{' '}
          {booking.sourceRefs
            .map(
              (ref) =>
                (({ python: '코드', xlsx: '통합문서', json: 'JSON' }) as Record<string, string>)[ref.sourceKind] ??
                ref.sourceKind,
            )
            .join(' · ')}
        </p>
        <p className="muted">원천 표기: {bookingStatusLabel(booking.payload.sourceStatusRaw)}</p>
        {booking.payload.stageText ? <p className="muted">원천 단계: {booking.payload.stageText}</p> : null}
        {booking.sourceRefs.length ? (
          <details>
            <summary>원천 위치</summary>
            {booking.sourceRefs.map((ref, index) => (
              <p key={index} className="muted">
                {ref.sourcePath} · {ref.locator}
              </p>
            ))}
          </details>
        ) : null}
      </details>
      {booking.payload.privateDetails && booking.sourceRefs.length ? (
        <details>
          <summary>예약 번호·주소·보충 정보</summary>
          <p>{booking.payload.privateDetails.confirmationCode}</p>
          <p>{booking.payload.privateDetails.address}</p>
          <p>{booking.payload.privateDetails.note}</p>
        </details>
      ) : null}
      {booking.payload.officialUrl ? (
        <a href={booking.payload.officialUrl} target="_blank" rel="noreferrer">
          공식 예약 안내
        </a>
      ) : null}
      {edit ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const { commitSeq: _, recordedAt: _r, actor: _a, ...input } = booking;
              await repo.execute(
                command(
                  header.tripId,
                  'SetBookingState',
                  {
                    expectedRevisionId: expected.revision,
                    booking: {
                      ...input,
                      revisionId: crypto.randomUUID(),
                      previousRevisionId: expected.revision,
                      payload: { ...input.payload, status },
                    },
                  },
                  expected.domain,
                ),
              );
              setEdit(false);
              onSaved();
            } catch (err) {
              setError(errorText(err));
            }
          }}
        >
          <label>
            새 예약 상태
            <input required list="booking-status-options" value={status} onChange={(e) => setStatus(e.target.value)} />
            <datalist id="booking-status-options">
              {bookingStatusChoices.map((choice) => (
                <option key={choice} value={choice} />
              ))}
            </datalist>
          </label>
          <ErrorText error={error} />
          <button>예약 상태 저장</button>
          <button type="button" onClick={() => setEdit(false)}>
            취소
          </button>
        </form>
      ) : (
        <button
          onClick={() => {
            setExpected({ domain: header.domainRevision, revision: booking.revisionId });
            setStatus(bookingStatusLabel(booking.payload.status));
            setEdit(true);
          }}
        >
          예약 상태 수정
        </button>
      )}
    </article>
  );
}
function PlanEditor({
  repo,
  places,
  editor,
  recorded,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  places: Extract<ContentRevision, { kind: 'place' }>[];
  editor: { header: TripDataset['header']; plan: PlanVersion; item?: PlanVersion['items'][number]; dayId?: string };
  /** 방문·건너뜀 기록이 있어 시각을 옮기지 않는 활동. */
  recorded: ReadonlySet<string>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const item = editor.item;
  const [title, setTitle] = useState(item?.title ?? ''),
    [day, setDay] = useState(item?.dayId ?? editor.dayId ?? editor.plan.days[0]?.dayId ?? ''),
    [time, setTime] = useState<TimeSpec>(item?.time.start ?? { precision: 'unspecified' }),
    [endClock, setEndClock] = useState(clockOfTime(item?.time.end)),
    [endTouched, setEndTouched] = useState(false),
    [endTyped, setEndTyped] = useState(false),
    [askNextDay, setAskNextDay] = useState(false),
    [reason, setReason] = useState(''),
    [placeId, setPlaceId] = useState(item?.placeLinks[0]?.placeId ?? ''),
    [officialUrl, setOfficialUrl] = useState(item?.officialUrl ?? ''),
    [category, setCategory] = useState(item?.category ?? DEFAULT_ACTIVITY_CATEGORY),
    [summary, setSummary] = useState(item?.summary ?? ''),
    [menuText, setMenuText] = useState(item?.menuText ?? ''),
    [reservationText, setReservationText] = useState(item?.reservationText ?? ''),
    [optional, setOptional] = useState(item?.optional ?? false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [proposal, setProposal] = useState<{
    spansMidnight: boolean;
    items: PlanVersion['items'];
    retiming: Retiming;
  } | null>(null);
  const categoryOptions = activityCategoryOptions(item?.category);
  const dayDate = editor.plan.days.find((d) => d.dayId === day)?.date ?? '';
  const startClock = 'localTime' in time ? time.localTime.slice(0, 5) : '';
  const endBeforeStart = endIsBeforeStart(startClock, endClock);
  /** 자정을 넘는데 12시간을 넘으면 다음 날 확인 전에 막는다. 종료 칸을 건드리지 않은 저장은 검사하지 않는다. */
  const overnightError = overnightProblem(startClock, endClock, endTouched);
  const connectedLegs = item
    ? editor.plan.legs.filter((leg) => leg.fromActivityId === item.activityId || leg.toActivityId === item.activityId)
        .length
    : 0;
  /** 계획 날짜 칸이 날짜의 기준이다. 시각이 있는 시작값은 그 날짜로 맞춘다. */
  function alignedStart(): TimeSpec {
    if (time.precision === 'local' || time.precision === 'date') {
      return timeSpecSchema.parse({ ...time, date: dayDate });
    }
    return time;
  }
  function endSpec(start: TimeSpec, spansMidnight: boolean): TimeSpec | undefined {
    if (!endTouched) {
      return item?.time.end;
    }
    return endTimeSpec(start, endClock, dayDate, spansMidnight);
  }
  /** 저장된 일정의 시작을 옮기면 종료 칸도 같은 길이로 따라간다. 종료를 직접 고쳤으면 그대로 둔다. */
  function changeStart(next: TimeSpec) {
    const nextClock = 'localTime' in next ? next.localTime.slice(0, 5) : '';
    if (item?.time.end && !endTyped && startClock && endClock && nextClock && nextClock !== startClock) {
      setEndClock(followingEndClock(startClock, endClock, nextClock));
      setEndTouched(true);
      setAskNextDay(false);
    }
    setTime(next);
  }
  async function save(spansMidnight: boolean, changes?: TimeChange[]) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const start = alignedStart();
      const end = endSpec(start, spansMidnight);
      const createdId = crypto.randomUUID();
      await runFreshChangePlan(repo, editor.header.tripId, (latest, latestPlan) => {
        const latestItem = item ? latestPlan.items.find((i) => i.activityId === item.activityId) : undefined;
        if (item && !latestItem) {
          throw new Error(FRIENDLY_CONFLICT_MESSAGE);
        }
        assertUnchanged(latestPlan.items, changes ?? []);
        const base: PlanVersion['items'][number] = latestItem ?? {
          tripId: editor.header.tripId,
          planVersionId: latestPlan.planVersionId,
          activityId: createdId,
          dayId: day,
          order: Math.max(-1, ...latestPlan.items.filter((i) => i.dayId === day).map((i) => i.order)) + 1,
          title,
          category: DEFAULT_ACTIVITY_CATEGORY,
          time: { start },
          summary: '',
          optional: false,
          placeLinks: [],
          bookingIds: [],
          taskRefs: [],
          executionMarkers: [],
          sourceFlags: [],
        };
        const originalLinks = latestItem?.placeLinks ?? [];
        // 첫 장소 링크만 이 화면에서 바꾼다. 나머지 연결은 그대로 둔다.
        const placeLinks = placeId
          ? [{ placeId, relation: originalLinks[0]?.relation ?? ('visit' as const) }, ...originalLinks.slice(1)]
          : originalLinks.slice(1);
        const next = applyActivityDetails(
          {
            ...base,
            planVersionId: latestPlan.planVersionId,
            dayId: day,
            title,
            time: { start, ...(end ? { end } : {}) },
            placeLinks,
          },
          { category, summary, menuText, reservationText, optional },
        );
        // 공식 사이트 주소(CL-26): 비우면 필드를 지운다. 형식 검사는 저장 명령의 스키마가 한다.
        const url = officialUrl.trim();
        if (url) {
          next.officialUrl = url;
        } else {
          delete next.officialUrl;
        }
        if (latestItem && latestItem.dayId !== day) {
          next.order = Math.max(-1, ...latestPlan.items.filter((i) => i.dayId === day).map((i) => i.order)) + 1;
        }
        // 뒤 일정까지 함께 옮기면 순서가 유지되므로 이 활동만 시간순 자리로 옮기지 않는다.
        const operations = changes?.length
          ? [
              { type: 'upsert-item' as const, item: next },
              ...changes.map((change) => ({
                type: 'upsert-item' as const,
                item: {
                  ...latestPlan.items.find((i) => i.activityId === change.activityId)!,
                  time: change.after,
                },
              })),
            ]
          : latestItem && latestItem.dayId === day
            ? reorderEditedActivity(next, latest.header, latestPlan)
            : [{ type: 'upsert-item' as const, item: next }];
        return { operations, reason: reason.trim() || '사용자 일정 수정' };
      });
      onSaved();
    } catch (err) {
      setError(planErrorText(err));
    } finally {
      setBusy(false);
    }
  }
  /** 같은 날 일정의 길이를 바꾼 저장이면 뒤 일정의 새 시각을 먼저 보여 준다. */
  async function submit(spansMidnight: boolean) {
    if (item && item.dayId === day) {
      try {
        const start = alignedStart();
        const end = endSpec(start, spansMidnight);
        const edited = { ...item, title, reservationText, time: { start, ...(end ? { end } : {}) } };
        const dayItems = editor.plan.items.filter((i) => i.dayId === day).toSorted((a, b) => a.order - b.order);
        const retiming = retimeForEdit(dayItems, edited, dayDate, recorded);
        if (retiming.changes.length || retiming.pastMidnight.length) {
          const items = dayItems.map((i) => (i.activityId === item.activityId ? edited : i));
          setProposal({ spansMidnight, items, retiming });
          return;
        }
      } catch (err) {
        setError(planErrorText(err));
        return;
      }
    }
    await save(spansMidnight);
  }
  if (proposal) {
    return (
      <RetimeDialog
        retiming={proposal.retiming}
        items={proposal.items}
        dayDate={dayDate}
        legCount={connectedLegCount(
          editor.plan,
          proposal.retiming.changes.map((change) => change.activityId),
        )}
        busy={busy}
        error={error}
        keepLabel="이 일정만 저장"
        onApply={(changes) => void save(proposal.spansMidnight, changes)}
        onKeep={() => void save(proposal.spansMidnight)}
        onClose={() => setProposal(null)}
      />
    );
  }
  return (
    <Modal title={item ? '일정 수정' : '활동 추가'} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (overnightError) {
            return;
          }
          if (endTouched && endBeforeStart && !askNextDay) {
            setAskNextDay(true);
            return;
          }
          await submit(endTouched && endBeforeStart);
        }}
      >
        <label>
          활동 제목
          <input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          연결할 장소
          <select
            value={placeId}
            onChange={(e) => {
              setPlaceId(e.target.value);
              const chosen = places.find((place) => place.entityId === e.target.value);
              if (chosen && !title.trim()) {
                setTitle(chosen.payload.name);
              }
            }}
          >
            <option value="">장소 없음</option>
            {places.map((place) => (
              <option key={place.entityId} value={place.entityId}>
                {place.payload.name}
              </option>
            ))}
          </select>
        </label>
        {item && item.dayId !== day && connectedLegs > 0 ? (
          <p className="notice">날짜를 바꾸면 이 활동에 연결된 이동 {connectedLegs}개가 함께 제거됩니다.</p>
        ) : null}
        <label>
          계획 날짜
          <select value={day} onChange={(e) => setDay(e.target.value)}>
            {editor.plan.days.map((d) => (
              <option key={d.dayId} value={d.dayId}>
                {d.date}
              </option>
            ))}
          </select>
        </label>
        <TimeFields
          value={time}
          onChange={changeStart}
          defaultZone={confirmedZone(editor.header)}
          fixedDate={dayDate}
          emptyAs="unspecified"
          afterTime={
            <>
              <label>
                종료 시각 (선택)
                <input
                  type="time"
                  value={endClock}
                  disabled={!startClock}
                  onChange={(e) => {
                    setEndClock(e.target.value);
                    setEndTouched(true);
                    setEndTyped(true);
                    setAskNextDay(false);
                  }}
                />
              </label>
              {!startClock ? <p className="muted">종료 시각은 시각을 먼저 입력하면 정할 수 있습니다.</p> : null}
              <ErrorText error={overnightError ?? ''} />
            </>
          }
        />
        <label>
          종류
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categoryOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label>
          설명 (선택)
          <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </label>
        <label>
          식사·메뉴 (선택)
          <input value={menuText} onChange={(e) => setMenuText(e.target.value)} />
        </label>
        <label>
          예약 안내 (선택)
          <input value={reservationText} onChange={(e) => setReservationText(e.target.value)} />
        </label>
        <label>
          <input type="checkbox" checked={optional} onChange={(e) => setOptional(e.target.checked)} />
          선택 활동
        </label>
        <label>
          공식 사이트 주소(선택)
          <input
            type="url"
            inputMode="url"
            placeholder="https://"
            value={officialUrl}
            onChange={(e) => setOfficialUrl(e.target.value)}
          />
        </label>
        {item ? (
          <label>
            변경 이유 (선택)
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="사용자 일정 수정" />
          </label>
        ) : null}
        {askNextDay && !overnightError ? (
          <div className="notice" role="group" aria-label="다음 날 확인">
            <p>
              종료 시각 {endClock}이 시작 시각 {startClock}보다 이릅니다. 다음 날 {endClock}에 끝나는 것으로 저장할까요?
            </p>
            <div className="button-row">
              <button type="button" className="primary" onClick={() => void save(true)}>
                다음 날로 저장
              </button>
              <button type="button" onClick={() => setAskNextDay(false)}>
                시각 다시 입력
              </button>
            </div>
          </div>
        ) : null}
        <ErrorText error={error} />
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            계획 저장
          </button>
        </div>
      </form>
    </Modal>
  );
}
function NoteEditor({
  repo,
  target,
  records,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  records: FieldRecord[];
  target: {
    header: TripDataset['header'];
    label: string;
    ref: {
      tripId: string;
      targetKind: 'trip' | 'activity' | 'place' | 'booking';
      entityId: string;
      planVersionId?: string;
    };
  };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [body, setBody] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Modal title={`${target.label} 메모`} onClose={onClose}>
      <SavedNotes notes={notesForTarget(records, target.ref)} emptyText="아직 저장된 메모가 없습니다." />
      <h3>새 메모 추가</h3>
      <p className="muted">입력칸은 새 메모를 추가하는 곳입니다. 이전 메모는 위 목록에 보존됩니다.</p>
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) {
            return;
          }
          if (!body.trim()) {
            setError('메모 내용을 입력해 주세요.');
            return;
          }
          setBusy(true);
          try {
            await repo.execute(
              command(
                target.header.tripId,
                'AddNote',
                {
                  record: {
                    tripId: target.header.tripId,
                    recordId: crypto.randomUUID(),
                    kind: 'note',
                    sourceRefs: [],
                    payload: {
                      targetRef: target.ref,
                      body,
                      contextRefs: await repo.currentContext(target.header.tripId),
                    },
                  },
                },
                target.header.domainRevision,
              ),
            );
            onSaved();
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          메모 본문
          <textarea required value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <ErrorText error={error} />
        <button disabled={busy}>메모 저장</button>
      </form>
    </Modal>
  );
}
function TripCreator({
  repo,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [zone, setZone] = useState(''),
    // 기본 지역(Q3): 직접 고치기 전에는 여행 이름에서 따온다. 비우면 지역 없이 만든다.
    [region, setRegion] = useState<string | undefined>(undefined),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const regionValue = region ?? (name.trim() ? defaultRegionName(name) : '');
  return (
    <Modal title="새 여행 만들기" onClose={onClose}>
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) {
            return;
          }
          setBusy(true);
          try {
            const trip = buildNewTrip({ name, start, end, timeZone: zone });
            await repo.execute(
              command(trip.tripId, 'CreateTrip', { header: trip.header, initialPlan: trip.initialPlan }),
            );
            if (regionValue.trim()) {
              await repo.execute(
                command(
                  trip.tripId,
                  'CreateContentBatch',
                  { create: [newRegionContent(trip.tripId, regionValue)], updateOwners: [] },
                  trip.header.domainRevision,
                ),
              );
            }
            onSaved(trip.tripId);
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          여행 이름
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          시작 날짜
          <input type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          종료 날짜
          <input type="date" required value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label>
          기본 지역
          <input value={regionValue} placeholder="예: 하코다테" onChange={(e) => setRegion(e.target.value)} />
        </label>
        <p className="muted">
          장소를 넣으면 지역이 하나뿐일 때 이 지역에 들어갑니다. 이름은 가이드에서 고칠 수 있습니다.
        </p>
        <div className="field-group">
          <label htmlFor="new-trip-zone">현지 시간대</label>
          <select id="new-trip-zone" value={zone} onChange={(e) => setZone(e.target.value)}>
            <option value="">미확인(나중에 설정)</option>
            <option value="Asia/Seoul">서울 · Asia/Seoul</option>
            <option value="Asia/Tokyo">도쿄 · Asia/Tokyo</option>
            <option value="Europe/Paris">파리 · Europe/Paris</option>
            <option value="Europe/London">런던 · Europe/London</option>
            <option value="America/New_York">뉴욕 · America/New_York</option>
            <option value="America/Los_Angeles">로스앤젤레스 · America/Los_Angeles</option>
            <option value="Australia/Sydney">시드니 · Australia/Sydney</option>
            <option value="Pacific/Auckland">오클랜드 · Pacific/Auckland</option>
          </select>
        </div>
        <p className="muted">시각을 기록할 때 여행 현지 시간대가 자동으로 적용됩니다.</p>
        <p className="muted">숙박·일정은 만든 뒤 일정 화면에서 추가합니다.</p>
        <ErrorText error={error} />
        <button className="primary" disabled={busy}>
          여행 만들기
        </button>
      </form>
    </Modal>
  );
}
