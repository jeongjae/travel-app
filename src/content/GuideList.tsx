import { useState } from 'react';
import { categoryOf, PLACE_KIND_LABEL, PLACE_KINDS, splitPlaceSummary, type PlaceKindCode } from '../plan-update';
import type { ContentRevision, FieldRecord, PlanVersion, RevisionRef } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { AssetImage } from './Guide';
import { groupGuideCatalog } from './guide-rules';
import { regionDisplayName } from './display-names';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/** 지역 머리의 설명 한 줄: 한 줄 소개가 없으면 지역 설명의 첫 줄. */
const oneLine = (region: Region) => region.payload.tagline || region.payload.introduction?.split('\n')[0] || '';
const firstSummaryLine = (text: string) => text.split('\n')[0]?.trim() ?? '';

/** 장소별 방문/일정 배지: 실제 방문 기록이 있으면 '방문함', 아니면 일정 첫 등장 '일정 N일차'. */
function buildPlaceStatusMap(plan: PlanVersion | undefined, records: readonly FieldRecord[] = []) {
  const statusByPlaceId = new Map<string, string>();
  const activityPlaceIds = new Map<string, string[]>();
  const dayNumberById = new Map<string, number>(
    (plan?.days ?? []).toSorted((a, b) => a.ordinal - b.ordinal).map((day, index) => [day.dayId, index + 1]),
  );
  for (const item of plan?.items ?? []) {
    const placeIds = item.placeLinks.map((link) => link.placeId);
    activityPlaceIds.set(item.activityId, placeIds);
    const dayNo = dayNumberById.get(item.dayId);
    if (!dayNo) {
      continue;
    }
    for (const placeId of placeIds) {
      if (!statusByPlaceId.has(placeId)) {
        statusByPlaceId.set(placeId, `일정 ${dayNo}일차`);
      }
    }
  }
  const superseded = new Set(records.flatMap((record) => (record.supersedes ? [record.supersedes] : [])));
  for (const record of records) {
    if (record.kind !== 'actual' || superseded.has(record.recordId) || record.payload.outcome !== 'visited') {
      continue;
    }
    if (record.payload.placeRef?.entityId) {
      statusByPlaceId.set(record.payload.placeRef.entityId, '방문함');
    }
    if (record.payload.activityId) {
      for (const placeId of activityPlaceIds.get(record.payload.activityId) ?? []) {
        statusByPlaceId.set(placeId, '방문함');
      }
    }
  }
  return statusByPlaceId;
}

/**
 * 가이드 첫 화면: 지역 머리(이름·설명·지역 가이드 수) 아래에 소속 장소를 늘어놓고, 지역 없는 장소를 맨 아래에 둔다.
 * 읽기 전용이며 열기만 부모에 알린다. 지역 가이드 작성은 지역 상세 안에서만 한다.
 */
export function GuideList({
  repo,
  context,
  catalog,
  plan,
  records,
  search,
  onClearSearch,
  onOpen,
  onAssignRegions,
  thumbnails,
  onAddPhoto,
}: {
  repo: ContentRepository;
  context?: RevisionRef[];
  catalog: ContentRevision[];
  plan?: PlanVersion;
  records?: readonly FieldRecord[];
  search: string;
  onClearSearch: () => void;
  onOpen: (kind: 'place' | 'region', id: string) => void;
  /** 지역 없는 장소의 "지역 정하기"(Q3). 없으면 단추를 숨긴다. */
  onAssignRegions?: () => void;
  /** 원본 첨부 ID → 썸네일 첨부 ID(Q1). 없으면 원본을 줄여 보인다. */
  thumbnails?: ReadonlyMap<string, string>;
  /** 사진 없는 장소 행의 "+ 사진"(Q1). 없으면 단추를 숨긴다. */
  onAddPhoto?: (placeId: string) => void;
}) {
  const [kind, setKind] = useState<PlaceKindCode | ''>('');
  const [unscheduledOnly, setUnscheduledOnly] = useState(false);
  const placeStatusMap = buildPlaceStatusMap(plan, records);
  const places = catalog.filter((content): content is Place => content.kind === 'place');
  const kinds = PLACE_KINDS.filter((code) => places.some((place) => categoryOf(place.payload.placeKind) === code));
  const unscheduled = places.filter((place) => !placeStatusMap.has(place.entityId)).length;
  // 고른 분류의 장소가 없어지면 거르지 않는다.
  const activeKind = kind && kinds.includes(kind) ? kind : '';
  const filtering = activeKind !== '' || unscheduledOnly;
  const shown = catalog.filter(
    (content) =>
      content.kind !== 'place' ||
      ((!activeKind || categoryOf(content.payload.placeKind) === activeKind) &&
        (!unscheduledOnly || !placeStatusMap.has(content.entityId))),
  );
  const grouping = groupGuideCatalog(shown, search);
  if (filtering) {
    grouping.regions = grouping.regions.filter((group) => group.places.length > 0);
    grouping.matchCount = grouping.regions.length + grouping.unassigned.length;
  }
  const chip = (label: string, pressed: boolean, onClick: () => void) => (
    <button type="button" key={label} className="guide-chip" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );
  const chips =
    places.length > 0 ? (
      <div className="guide-chips" role="group" aria-label="장소 거르기">
        {chip('전체', !filtering, () => {
          setKind('');
          setUnscheduledOnly(false);
        })}
        {kinds.map((code) =>
          chip(PLACE_KIND_LABEL[code], activeKind === code, () => setKind(activeKind === code ? '' : code)),
        )}
        {unscheduled > 0
          ? chip(`일정에 없는 곳 ${unscheduled}`, unscheduledOnly, () => setUnscheduledOnly(!unscheduledOnly))
          : null}
      </div>
    ) : null;
  if (!grouping.matchCount) {
    return (
      <>
        {chips}
        <p className="notice guide-empty">
          일치하는 장소가 없습니다 ·{' '}
          <button
            type="button"
            onClick={() => {
              setKind('');
              setUnscheduledOnly(false);
              onClearSearch();
            }}
          >
            검색어 지우기
          </button>
        </p>
      </>
    );
  }
  const placeRow = (place: Place, keyPrefix: string) => {
    const photo = place.payload.assetRefs.find((asset) => asset.role === 'hero') ?? place.payload.assetRefs[0];
    return (
      <li key={`${keyPrefix}-${place.entityId}`} className="guide-place-row">
        {photo ? (
          <AssetImage
            repo={repo}
            tripId={place.tripId}
            assetId={thumbnails?.get(photo.assetId) ?? photo.assetId}
            context={context}
            alt={photo.caption ?? place.payload.name}
            className="guide-place-thumb"
            hideWhenMissing
          />
        ) : null}
        <div className="guide-place-text">
          <button type="button" onClick={() => onOpen('place', place.entityId)}>
            {place.payload.name}
          </button>
          {(() => {
            const visitStatus = placeStatusMap.get(place.entityId);
            const summaryLine = firstSummaryLine(splitPlaceSummary(place.payload.summary).description);
            const category = categoryOf(place.payload.placeKind);
            return (
              <span className="muted guide-place-sub">
                {category === 'spot' ? null : `${PLACE_KIND_LABEL[category]}`}
                {category !== 'spot' && (visitStatus || summaryLine) ? ' · ' : null}
                {visitStatus ? <strong className="guide-place-status">{visitStatus}</strong> : null}
                {visitStatus && summaryLine ? ' · ' : null}
                {summaryLine}
              </span>
            );
          })()}
          {place.payload.gradeLabel ? <span className="journey-label">{place.payload.gradeLabel}</span> : null}
        </div>
        {!photo && onAddPhoto ? (
          // 장소 이름 단추가 먼저 읽히도록 뒤에 두고, 화면에서는 CSS order로 맨 앞에 보인다.
          <button
            type="button"
            className="guide-place-add-photo"
            aria-label={`${place.payload.name} 장소 사진 넣기`}
            onClick={() => onAddPhoto(place.entityId)}
          >
            + 사진
          </button>
        ) : null}
      </li>
    );
  };
  return (
    <div className="guide-regions">
      {chips}
      {grouping.regions.map(({ region, places }) => (
        <section key={region.entityId} className="guide-region">
          <header className="guide-region-head">
            <h3>
              <button type="button" onClick={() => onOpen('region', region.entityId)}>
                {regionDisplayName(region.payload.name)}
              </button>
            </h3>
            {oneLine(region) ? <p className="muted">{oneLine(region)}</p> : null}
            <p className="muted">
              지역 가이드 {region.payload.guideIds.length}개 · 장소 {places.length}곳
            </p>
          </header>
          {places.length ? (
            <ul>{places.map((place) => placeRow(place, region.entityId))}</ul>
          ) : (
            <p className="muted">이 지역에 연결된 장소가 없습니다.</p>
          )}
        </section>
      ))}
      {grouping.unassigned.length ? (
        <section className="guide-region">
          <header className="guide-region-head">
            <h3>지역 없는 장소</h3>
            {onAssignRegions ? (
              <button type="button" onClick={onAssignRegions}>
                지역 정하기
              </button>
            ) : null}
          </header>
          <ul>{grouping.unassigned.map((place) => placeRow(place, 'none'))}</ul>
        </section>
      ) : null}
    </div>
  );
}
