import type { PlanVersion } from '../contracts/v2';
import type { CheckedPlanFile, GuideRow } from '../plan-import';
import { joinText, PLACE_MARK, placeCellOf, viaTable } from './cells';
import { categoryOf, parsePlaceKind, PLACE_KIND_LABEL, type PlaceKindCode } from './place-categories';
import type { UpdateOperation } from './update-types';

type PlanItem = PlanVersion['items'][number];

/** 한 번의 `CreateContentBatch`에 넣는 최대 장소 수(지시서 B1). */
export const PLACE_BATCH_SIZE = 20;

export type CatalogPlace = {
  entityId: string;
  name: string;
  /** 첫 항목이 지도 검색어다. */
  aliases?: string[];
  summary: string;
  wikiRef?: string;
  regionIds: string[];
  placeKind?: string;
  /** 장소 안내 본문이 있으면 그 가이드 ID. */
  guideId?: string;
};

export type CatalogRegion = { entityId: string; name: string };

/** 양식의 종류 값 → 장소 종류. 활동의 종류는 저장될 때 변환 없이 글 그대로이므로 그 글을 그대로 판정한다. */
const KIND_BY_CATEGORY: Record<string, PlaceKindCode> = {
  관광: 'sight',
  식사: 'food',
  이동: 'transport',
  숙박: 'lodging',
  쇼핑: 'shopping',
};

export function placeKindOf(category: string | undefined): PlaceKindCode {
  return KIND_BY_CATEGORY[(category ?? '').trim()] ?? 'spot';
}

const BOOKING_TAIL = /\s*\[예약: ([^\]]*)\]$/;
const CLOSED_TAIL = /\s*\[휴무: ([^\]]*)\]$/;
const HOURS_TAIL = /\s*\[영업시간\(미확인\): ([^\]]*)\]$/;
const REGION_TAIL = /\s*\[지역: ([^\]]*)\]$/;

function plain(value: string) {
  return value.replace(/\[/g, '(').replace(/\]/g, ')').trim();
}

export type SummaryParts = {
  description: string;
  regionText: string;
  hours: string;
  closed?: string;
  booking?: string;
};

/** 장소 설명 끝에 표시를 붙인다. 순서는 `설명 [지역] [영업시간(미확인)] [휴무] [예약]`. 빈 값은 표시를 만들지 않는다. */
export function composePlaceSummary(parts: SummaryParts) {
  const mark = (label: string, value: string | undefined) => {
    const text = plain(value ?? '');
    return text === '' ? '' : `[${label}: ${text}]`;
  };
  return joinText([
    parts.description.trim(),
    mark('지역', parts.regionText),
    mark('영업시간(미확인)', parts.hours),
    mark('휴무', parts.closed),
    mark('예약', parts.booking),
  ]);
}

/** 설명 끝의 표시를 뗀다. 표시가 없으면 값은 빈 글이다. */
export function splitPlaceSummary(summary: string) {
  let rest = summary.trim();
  const take = (pattern: RegExp) => {
    const match = pattern.exec(rest);
    if (!match) {
      return '';
    }
    rest = rest.slice(0, match.index).trim();
    return match[1].trim();
  };
  const booking = take(BOOKING_TAIL);
  const closed = take(CLOSED_TAIL);
  const hours = take(HOURS_TAIL);
  const regionText = take(REGION_TAIL);
  return { description: rest, regionText, hours, ...(closed ? { closed } : {}), ...(booking ? { booking } : {}) };
}

/** 내보내기·비교에 쓰는 장소 한 줄의 칸 값. 지역은 연결된 지역의 이름(첫째), 없으면 설명 끝 표시의 값. */
export function placeCellsOf(place: CatalogPlace, regions: readonly CatalogRegion[]) {
  const { description, regionText, hours, closed, booking } = splitPlaceSummary(place.summary);
  const linkedRegion = place.regionIds
    .map((id) => regions.find((region) => region.entityId === id)?.name)
    .find((name) => name !== undefined);
  const mapName = place.aliases?.[0] ?? '';
  const category = place.placeKind === undefined ? '' : PLACE_KIND_LABEL[categoryOf(place.placeKind)];
  return {
    mapName,
    description,
    region: linkedRegion ?? regionText,
    hours,
    link: place.wikiRef ?? '',
    category,
    closed: closed ?? '',
    booking: booking ?? '',
  };
}

export type PlaceCandidate = {
  /** 고르기에서 쓰는 열쇠(이름). */
  name: string;
  kind: PlaceKindCode;
  mapName: string;
  region: string;
  description: string;
  hours: string;
  closed?: string;
  booking?: string;
  link: string;
  /** 챗봇이 함께 준 장소 안내 본문. */
  guide?: GuideRow;
  /** 이름이 같은 기존 장소. 있으면 "연결" 후보로 보이고 자동으로 합치지 않는다. */
  existing?: { entityId: string; name: string };
  /** 이 장소를 장소 칸에 적은 활동 수. */
  usedBy: number;
  fromTable: boolean;
  warnings: string[];
};

/** 글에 있지만 받지 않는 기존 장소 줄: 이름만 다른 줄(이름은 글로 고치지 않는다)과 이 여행에 없는 ID. */
export type ExistingPlaceLines = { nameIgnored: number; unknown: number };

export type PlaceEditColumn = '지도 검색어' | '지역' | '설명' | '영업시간' | '링크' | '종류' | '휴무일' | '예약';

export type PlaceEditChange = { column: PlaceEditColumn; before: string; after: string; cleared: boolean };

/** 기존 장소 한 줄의 수정 후보. 바뀌는 칸의 전·후와, 저장할 값(`patch`)을 담는다. */
export type PlaceEdit = {
  entityId: string;
  name: string;
  changes: PlaceEditChange[];
  patch: PlaceEditPatch;
  /** 후보를 만들 때 본 장소의 저장값. 저장 직전 값과 같은지 본다. */
  base: PlaceEditPatch;
  warnings: string[];
};

export type PlaceEditPatch = {
  aliases: string[];
  summary: string;
  regionIds: string[];
  wikiRef: string | undefined;
  /** 종류를 바꿀 때만 담는다. */
  placeKind?: string;
};

export type PlaceCollection = {
  candidates: PlaceCandidate[];
  existingLines: ExistingPlaceLines;
  edits: PlaceEdit[];
  /** 안내 본문이 아직 없는 기존 장소에 넣을 본문. */
  guideFills: { entityId: string; name: string; guide: GuideRow }[];
};

export type CollectContext = {
  /** 열려 있는 여행의 현재 계획. 새 여행이면 없다. */
  plan?: PlanVersion;
  places: readonly CatalogPlace[];
  regions: readonly CatalogRegion[];
};

function isWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

type Use = { date: string; line: number; category: string };

/**
 * 새 장소 후보를 모은다: 장소 표의 ID 없는 줄과, 일정의 장소 칸 중 현재 값과 다른 이름.
 * 같은 이름은 하나로 합치고, 종류는 그 이름을 적은 첫 활동(날짜순, 같은 날은 줄 순서)의 종류로 정한다.
 */
export function collectPlaceCandidates(file: CheckedPlanFile, context: CollectContext): PlaceCollection {
  const { plan, places } = context;
  const placeNames = new Map(places.map((place) => [place.entityId, place.name]));
  const items = new Map((plan?.items ?? []).map((item) => [item.activityId, item]));
  const uses = new Map<string, Use[]>();
  for (const day of file.days) {
    if (day.broken) {
      continue;
    }
    for (const row of day.rows) {
      const name = row.place.trim();
      if (name === '' || row.cleared.includes('장소')) {
        continue;
      }
      const current = row.id === '' ? undefined : items.get(row.id);
      if (current && placeCellOf(current, placeNames) === name) {
        continue;
      }
      const list = uses.get(name) ?? [];
      list.push({ date: day.date, line: row.line, category: row.category });
      uses.set(name, list);
    }
  }
  const existingLines: ExistingPlaceLines = { nameIgnored: 0, unknown: 0 };
  const edits: PlaceEdit[] = [];
  const tableRows = new Map<string, CheckedPlanFile['places'][number]>();
  for (const row of file.places) {
    if (row.id !== '' && plan) {
      const known = places.find((place) => place.entityId === row.id);
      if (!known) {
        existingLines.unknown++;
      } else {
        if (nameDiffers(row, known)) {
          existingLines.nameIgnored++;
        }
        const edit = buildPlaceEdit(row, known, context.regions);
        if (edit) {
          edits.push(edit);
        }
      }
      continue;
    }
    const name = row.name.trim();
    if (name !== '' && !tableRows.has(name)) {
      tableRows.set(name, row);
    }
  }
  const guides = new Map(file.guides.map((guide) => [guide.name, guide]));
  const known = (name: string) => places.find((place) => place.name.trim() === name);
  const names = [
    ...new Set([...tableRows.keys(), ...uses.keys(), ...[...guides.keys()].filter((name) => !known(name))]),
  ];
  const candidates = names.map((name) =>
    buildCandidate(name, tableRows.get(name), uses.get(name) ?? [], places, guides.get(name)),
  );
  const guideFills = [...guides.values()].flatMap((guide) => {
    const place = known(guide.name);
    return place && !place.guideId ? [{ entityId: place.entityId, name: place.name, guide }] : [];
  });
  return { candidates, existingLines, edits, guideFills };
}

function nameDiffers(row: CheckedPlanFile['places'][number], place: CatalogPlace) {
  return !row.cleared.includes('이름') && row.name !== '' && viaTable(row.name) !== viaTable(place.name);
}

const EDIT_COLUMNS: PlaceEditColumn[] = ['지도 검색어', '지역', '설명', '영업시간', '링크', '종류', '휴무일', '예약'];

/**
 * 기존 장소 줄에서 지도 검색어·지역·설명·영업시간·링크가 현재와 다른 칸을 모은다. 이름 칸은 보지 않는다.
 * 빈 칸은 변경 없음, `(비움)`은 지움. 링크는 http(s) 주소만 받고 아니면 그 칸은 넣지 않는다.
 */
export function buildPlaceEdit(
  row: CheckedPlanFile['places'][number],
  place: CatalogPlace,
  regions: readonly CatalogRegion[],
): PlaceEdit | undefined {
  const current = placeCellsOf(place, regions);
  const given: Record<PlaceEditColumn, string> = {
    '지도 검색어': row.mapName,
    지역: row.region,
    설명: row.description,
    영업시간: row.hours,
    링크: row.link,
    // 모르는 종류 글은 받지 않고, 아는 글은 분류 이름으로 맞춘다.
    종류: parsePlaceKind(row.category) ? PLACE_KIND_LABEL[parsePlaceKind(row.category)!] : '',
    휴무일: row.closed,
    예약: row.booking,
  };
  const now: Record<PlaceEditColumn, string> = {
    '지도 검색어': current.mapName,
    지역: current.region,
    설명: current.description,
    영업시간: current.hours,
    링크: current.link,
    종류: current.category,
    휴무일: current.closed,
    예약: current.booking,
  };
  const warnings: string[] = [];
  const changes: PlaceEditChange[] = [];
  for (const column of EDIT_COLUMNS) {
    const cleared = row.cleared.includes(column);
    const value = viaTable(given[column]);
    if (cleared) {
      if (now[column] !== '' && column !== '종류') {
        changes.push({ column, before: now[column], after: '', cleared: true });
      }
      continue;
    }
    if (value === '' || value === viaTable(now[column])) {
      continue;
    }
    if (column === '링크' && !isWebUrl(value)) {
      warnings.push(`링크 "${value}"는 http(s) 주소가 아니라 넣지 않습니다.`);
      continue;
    }
    changes.push({ column, before: now[column], after: value, cleared: false });
  }
  if (changes.length === 0 && warnings.length === 0) {
    return undefined;
  }
  return {
    entityId: place.entityId,
    name: place.name,
    changes,
    patch: buildPatch(place, regions, changes),
    base: {
      aliases: [...(place.aliases ?? [])],
      summary: place.summary,
      regionIds: [...place.regionIds],
      wikiRef: place.wikiRef,
      ...(place.placeKind === undefined ? {} : { placeKind: place.placeKind }),
    },
    warnings,
  };
}

function buildPatch(
  place: CatalogPlace,
  regions: readonly CatalogRegion[],
  changes: readonly PlaceEditChange[],
): PlaceEditPatch {
  const after = (column: PlaceEditColumn) => changes.find((change) => change.column === column);
  const parts = splitPlaceSummary(place.summary);
  const description = after('설명') ? after('설명')!.after : parts.description;
  const hours = after('영업시간') ? after('영업시간')!.after : parts.hours;
  let regionIds = place.regionIds;
  let regionText = parts.regionText;
  const region = after('지역');
  if (region) {
    const match = region.after === '' ? undefined : matchRegion(region.after, regions);
    regionIds = match ? [match.entityId] : [];
    regionText = match ? '' : region.after;
  }
  const closed = after('휴무일') ? after('휴무일')!.after : parts.closed;
  const booking = after('예약') ? after('예약')!.after : parts.booking;
  const kind = parsePlaceKind(after('종류')?.after);
  const link = after('링크');
  const mapName = after('지도 검색어');
  return {
    aliases: mapName ? withMapName(place.aliases ?? [], mapName.after) : [...(place.aliases ?? [])],
    ...(kind ? { placeKind: kind } : {}),
    summary: composePlaceSummary({ description, regionText, hours, closed, booking }),
    regionIds: [...regionIds],
    wikiRef: link ? (link.after === '' ? undefined : link.after) : place.wikiRef,
  };
}

/** 지도 검색어(첫 별칭)만 바꾼다. 빈 값이면 첫 별칭을 뺀다. */
function withMapName(aliases: readonly string[], next: string) {
  const rest = aliases.slice(1).filter((alias) => alias !== next);
  return next ? [next, ...rest] : rest;
}

/** 저장 직전 다시 읽은 장소가 후보를 만들 때와 같은지 본다(그사이 바뀌었으면 막는다). */
export function placeEditIsFresh(edit: PlaceEdit, place: CatalogPlace) {
  return (
    JSON.stringify(edit.base.aliases) === JSON.stringify(place.aliases ?? []) &&
    edit.base.summary === place.summary &&
    edit.base.wikiRef === place.wikiRef &&
    edit.base.placeKind === place.placeKind &&
    JSON.stringify(edit.base.regionIds) === JSON.stringify(place.regionIds)
  );
}

function buildCandidate(
  name: string,
  row: CheckedPlanFile['places'][number] | undefined,
  used: Use[],
  places: readonly CatalogPlace[],
  guide?: GuideRow,
): PlaceCandidate {
  const first = [...used].sort((a, b) => (a.date === b.date ? a.line - b.line : a.date < b.date ? -1 : 1))[0];
  const match = places.find((place) => place.name.trim() === name);
  const link = row?.link ?? '';
  const warnings: string[] = [];
  if (link !== '' && !isWebUrl(link)) {
    warnings.push(`링크 "${link}"는 http(s) 주소가 아니라 넣지 않습니다.`);
  }
  return {
    name,
    kind: parsePlaceKind(row?.category) ?? placeKindOf(first?.category),
    closed: row?.closed ?? '',
    booking: row?.booking ?? '',
    ...(guide ? { guide } : {}),
    mapName: row?.mapName.trim() ?? '',
    region: row?.region ?? '',
    description: row?.description ?? '',
    hours: row?.hours ?? '',
    link: link !== '' && isWebUrl(link) ? link : '',
    ...(match ? { existing: { entityId: match.entityId, name: match.name } } : {}),
    usedBy: used.length,
    fromTable: row !== undefined,
    warnings,
  };
}

/** 이미 들어온 활동의 메모 앞 `[장소: 이름]`을 "장소로 만들기" 후보로 모은다(B2, 새 여행의 연결 단계). */
export function collectMarkCandidates(
  plan: PlanVersion,
  context: Pick<CollectContext, 'places'>,
  details: ReadonlyMap<string, CheckedPlanFile['places'][number]> = new Map(),
): PlaceCandidate[] {
  const dayOrder = new Map(plan.days.map((day) => [day.dayId, day.ordinal]));
  const dayDate = new Map(plan.days.map((day) => [day.dayId, day.date]));
  const ordered = [...plan.items].sort(
    (a, b) => (dayOrder.get(a.dayId) ?? 0) - (dayOrder.get(b.dayId) ?? 0) || a.order - b.order,
  );
  const uses = new Map<string, Use[]>();
  ordered.forEach((item, index) => {
    const marked = PLACE_MARK.exec(item.summary.trim());
    if (!marked) {
      return;
    }
    const name = marked[1].trim();
    const list = uses.get(name) ?? [];
    list.push({ date: dayDate.get(item.dayId) ?? '', line: index, category: item.category });
    uses.set(name, list);
  });
  return [...uses.entries()].map(([name, used]) => buildCandidate(name, details.get(name), used, context.places));
}

export type PlaceContent = {
  tripId: string;
  entityId: string;
  revisionId: string;
  schemaVersion: 2;
  sourceRefs: [];
  kind: 'place';
  payload: {
    regionIds: string[];
    name: string;
    aliases: string[];
    placeKind: PlaceKindCode;
    summary: string;
    dontMiss: string[];
    assetRefs: [];
    wikiRef?: string;
  };
};

/** 지역 이름 비교용 열쇠: 앞뒤 공백·연속 공백·대소문자를 무시한다. */
function regionKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** 이름이 맞는 지역(공백·대소문자 무시). */
export function matchRegion<T extends CatalogRegion>(name: string, regions: readonly T[]): T | undefined {
  const key = regionKey(name);
  return key === '' ? undefined : regions.find((region) => regionKey(region.name) === key);
}

/** 후보의 지역 이름 중 기존 지역에 없는 것(처음 나온 표기, 중복 없이). 가져오기에서 새 지역으로 만든다(Q3). */
export function missingRegionNames(
  candidates: readonly Pick<PlaceCandidate, 'region'>[],
  regions: readonly CatalogRegion[],
) {
  const seen = new Map<string, string>();
  for (const candidate of candidates) {
    const name = candidate.region.trim().replace(/\s+/g, ' ');
    if (name === '' || matchRegion(name, regions) || seen.has(regionKey(name))) {
      continue;
    }
    seen.set(regionKey(name), name);
  }
  return [...seen.values()];
}

/**
 * 새 장소 콘텐츠 하나. 지역 이름이 맞으면 연결하고, 아니면 설명 끝에 표시로 남긴다.
 * 지역 이름이 비어 있고 여행의 지역이 하나뿐이면 그 지역에 넣는다(Q3).
 */
export function buildPlaceContent(
  tripId: string,
  candidate: PlaceCandidate,
  regions: readonly CatalogRegion[],
): PlaceContent {
  const regionName = candidate.region.trim();
  const region = regionName === '' ? (regions.length === 1 ? regions[0] : undefined) : matchRegion(regionName, regions);
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2,
    sourceRefs: [],
    kind: 'place',
    payload: {
      regionIds: region ? [region.entityId] : [],
      name: candidate.name,
      aliases: candidate.mapName === '' ? [] : [candidate.mapName],
      placeKind: candidate.kind,
      summary: composePlaceSummary({
        description: candidate.description,
        regionText: region ? '' : regionName,
        hours: candidate.hours,
        closed: candidate.closed,
        booking: candidate.booking,
      }),
      dontMiss: [],
      assetRefs: [],
      ...(candidate.link === '' ? {} : { wikiRef: candidate.link }),
    },
  };
}

/**
 * 저장 한 번(`CreateContentBatch`)의 한도는 콘텐츠 20개다. 장소와 장소 안내처럼 함께 저장할 묶음은 `sizeOf`로
 * 콘텐츠 수를 알려 한 저장 안에 둔다.
 */
export function chunkPlaces<T>(items: readonly T[], sizeOf: (item: T) => number = () => 1): T[][] {
  const chunks: T[][] = [];
  let used = PLACE_BATCH_SIZE;
  for (const item of items) {
    const size = sizeOf(item);
    if (used + size > PLACE_BATCH_SIZE) {
      chunks.push([]);
      used = 0;
    }
    chunks[chunks.length - 1].push(item);
    used += size;
  }
  return chunks;
}

export type LinkPlan = {
  operations: UpdateOperation[];
  /** 연결되는 활동. 미리보기에 보인다. */
  linked: { date: string; title: string; place: string }[];
};

/**
 * 메모 앞 `[장소: 이름]`이 `placeIds`에 있는 이름이면 그 활동을 그 장소에 연결하고 메모에서 표시를 뺀다.
 * 계획의 다른 부분은 건드리지 않는다. 연산이 없으면 `ChangePlan`을 부르지 않는다.
 */
export function buildLinkPlan(plan: PlanVersion, placeIds: ReadonlyMap<string, string>): LinkPlan {
  const dayDate = new Map(plan.days.map((day) => [day.dayId, day.date]));
  const operations: UpdateOperation[] = [];
  const linked: LinkPlan['linked'] = [];
  for (const item of plan.items) {
    const marked = PLACE_MARK.exec(item.summary.trim());
    const placeId = marked ? placeIds.get(marked[1].trim()) : undefined;
    if (!marked || placeId === undefined) {
      continue;
    }
    const next: PlanItem = structuredClone(item);
    next.summary = (marked[2] ?? '').trim();
    next.placeLinks = [{ placeId, relation: 'visit' }, ...item.placeLinks.filter((link) => link.placeId !== placeId)];
    operations.push({ type: 'upsert-item', item: next });
    linked.push({ date: dayDate.get(item.dayId) ?? '', title: item.title, place: marked[1].trim() });
  }
  return { operations, linked };
}

/** `UpdateContent`에 넣을 새 장소 본문: 기존 장소의 다른 칸은 그대로 두고 설명·지역·링크만 바꾼다. */
export function applyPlaceEdit<T extends { payload: { wikiRef?: string } }>(content: T, patch: PlaceEditPatch) {
  const { wikiRef: _old, ...rest } = content.payload;
  return {
    ...content,
    payload: {
      ...rest,
      summary: patch.summary,
      regionIds: patch.regionIds,
      ...(patch.wikiRef === undefined ? {} : { wikiRef: patch.wikiRef }),
    },
  };
}
