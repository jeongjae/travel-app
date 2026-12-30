import type { ContentRevision, TripDataset } from '../contracts/v2/index';
import { readingSections } from './guide-view';

export const MAX_PLACE_BODY_BATCH = 15;
export const UNKNOWN_VALUE = '확인 필요';

export type PlaceContent = Extract<ContentRevision, { kind: 'place' }>;
export type GuideContent = Extract<ContentRevision, { kind: 'guide' }>;

export type ParsedPlaceBody = {
  placeId: string;
  placeName: string;
  intro: string;
  highlights: string;
  practical: string;
  verifiedDate: string;
  sources: string[];
};

export type ParsePlaceBodyResult = { ok: true; items: ParsedPlaceBody[] } | { ok: false; errors: string[] };

/** 장소에 이미 비어 있지 않은 본문 가이드가 연결되어 있는지 확인한다. */
export function placeHasBody(place: PlaceContent, guides: readonly GuideContent[]): boolean {
  if (!place.payload.guideId) {
    return false;
  }
  const guide = guides.find((g) => g.entityId === place.payload.guideId);
  if (!guide) {
    return false;
  }
  return readingSections(guide).some((section) => section.bodyMd.trim().length > 0);
}

/** 본문이 비어 있는 활성 장소 목록을 이름순으로 돌려준다. */
export function placesWithoutBody(places: readonly PlaceContent[], guides: readonly GuideContent[]): PlaceContent[] {
  return places
    .filter((place) => !placeHasBody(place, guides))
    .toSorted((a, b) => a.payload.name.localeCompare(b.payload.name, 'ko'));
}

/** 고른 장소(최대 15곳)의 본문 채우기 챗봇 요청 글을 만든다. */
export function buildPlaceBodyRequest(
  tripName: string,
  selectedPlaces: readonly PlaceContent[],
  regionName: (regionId: string) => string,
  todayDate: string,
): string {
  if (selectedPlaces.length === 0) {
    throw new Error('본문을 채울 장소를 1곳 이상 고르세요.');
  }
  if (selectedPlaces.length > MAX_PLACE_BODY_BATCH) {
    throw new Error(`한 번에 최대 ${MAX_PLACE_BODY_BATCH}곳까지 요청할 수 있습니다.`);
  }
  const list = selectedPlaces
    .map((place, index) => {
      const regions = place.payload.regionIds.map(regionName).filter(Boolean).join(', ');
      const summary = place.payload.summary.trim();
      const extra = [regions ? `지역: ${regions}` : '', summary ? `한 줄 설명: ${summary}` : '']
        .filter(Boolean)
        .join(' / ');
      return `${index + 1}. [${place.entityId}] ${place.payload.name}${extra ? ` (${extra})` : ''}`;
    })
    .join('\n');

  return [
    `여행 '${tripName}'의 아래 장소 ${selectedPlaces.length}곳에 대한 여행 가이드 본문을 한국어로 정리해 주세요.`,
    '',
    '작성 규칙:',
    '- 확인하지 못한 사실(영업시간·요금·휴무일·출처 등)은 절대 지어내지 말고 반드시 "확인 필요"로 적으세요.',
    '- 아래 출력 형식의 장소 ID([대괄호 안의 값])는 한 글자도 바꾸지 마세요.',
    `- 확인일은 정보를 확인한 날짜(${todayDate} 형식)로 적고, 출처는 공식 사이트 등 URL을 적어 주세요.`,
    '',
    '대상 장소:',
    list,
    '',
    '출력 형식 (장소마다 반복):',
    '## [장소ID] 장소 이름',
    '- 소개: 장소가 어떤 곳인지 2~3문장',
    '- 볼거리: 주요 포인트나 추천 메뉴·체험',
    '- 이용 정보: 영업시간, 휴무일, 요금, 예약 여부 등 (모르면 확인 필요)',
    `- 확인일: ${todayDate}`,
    '- 출처: https://example.com (여러 개면 쉼표로 구분, 없으면 확인 필요)',
  ].join('\n');
}

function cleanFieldValue(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  return value || UNKNOWN_VALUE;
}

function parseSources(raw: string | undefined): string[] {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed === UNKNOWN_VALUE) {
    return [];
  }
  // `[이름](주소)` 꼴의 링크는 주소만 남긴다.
  return trimmed
    .replace(/\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/gi, '$1')
    .split(/[,\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== UNKNOWN_VALUE);
}

/**
 * 챗봇이 돌려준 장소 본문 응답을 파싱·검증한다.
 * 잘못된 형식, 모르는 장소 ID, 중복 장소 ID, 이미 본문이 있는 장소는 거부하고 이유 목록을 돌려준다.
 */
export function parsePlaceBodyResponse(
  rawText: string,
  places: readonly PlaceContent[],
  guides: readonly GuideContent[],
): ParsePlaceBodyResult {
  const text = rawText.trim();
  if (!text) {
    return { ok: false, errors: ['붙여넣은 글이 비어 있습니다.'] };
  }

  // 챗봇이 자주 덧붙이는 코드 블록 표시와 굵게(**) 표시는 내용이 아니므로 걷어낸다.
  const normalized = text
    .replace(/\r\n?/g, '\n')
    .replace(/^\s*```.*$/gm, '')
    .replace(/\*\*/g, '');
  const headingRegex = /^##\s+\[([^\]]+)\]\s*(.*)$/gm;
  const matches = [...normalized.matchAll(headingRegex)];
  if (matches.length === 0) {
    return {
      ok: false,
      errors: ['장소 항목을 찾을 수 없습니다. 각 장소는 "## [장소ID] 장소 이름"으로 시작해야 합니다.'],
    };
  }

  const placeById = new Map(places.map((p) => [p.entityId, p]));
  const seen = new Set<string>();
  const errors: string[] = [];
  const items: ParsedPlaceBody[] = [];

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const placeId = match[1].trim();
    const headingName = match[2].trim();
    const startIdx = (match.index ?? 0) + match[0].length;
    const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? normalized.length) : normalized.length;
    const block = normalized.slice(startIdx, endIdx).trim();

    if (seen.has(placeId)) {
      errors.push(`같은 장소 ID가 중복되어 있습니다: ${placeId}`);
      continue;
    }
    seen.add(placeId);

    const place = placeById.get(placeId);
    if (!place) {
      errors.push(`이 여행에 없는 장소 ID입니다: ${placeId}`);
      continue;
    }
    if (placeHasBody(place, guides)) {
      errors.push(`이미 본문이 있는 장소는 덮어쓰지 않습니다: ${place.payload.name}`);
      continue;
    }

    const fields = new Map<string, string>();
    let activeKey = '';
    for (const line of block.split('\n')) {
      const fieldMatch = /^[-*]?\s*(소개|볼거리|이용\s*정보|확인일|출처)\s*[:：]\s*(.*)$/.exec(line.trim());
      if (fieldMatch) {
        activeKey = fieldMatch[1].replace(/\s+/g, '');
        fields.set(activeKey, fieldMatch[2].trim());
      } else if (activeKey && line.trim()) {
        const prev = fields.get(activeKey) ?? '';
        fields.set(activeKey, prev ? `${prev}\n${line.trim()}` : line.trim());
      }
    }

    const rawIntro = fields.get('소개')?.trim() ?? '';
    const rawHighlights = fields.get('볼거리')?.trim() ?? '';
    const rawPractical = fields.get('이용정보')?.trim() ?? '';
    if (!rawIntro && !rawHighlights && !rawPractical) {
      errors.push(`본문 항목(소개·볼거리·이용 정보)이 비어 있습니다: ${headingName || place.payload.name}`);
      continue;
    }

    const sources = parseSources(fields.get('출처'));
    const invalidSource = sources.find((url) => !/^https?:\/\/\S+$/i.test(url));
    if (invalidSource) {
      errors.push(`출처는 http(s) 링크로 적어 주세요(${place.payload.name}): ${invalidSource}`);
      continue;
    }

    items.push({
      placeId,
      placeName: place.payload.name,
      intro: cleanFieldValue(rawIntro),
      highlights: cleanFieldValue(rawHighlights),
      practical: cleanFieldValue(rawPractical),
      verifiedDate: cleanFieldValue(fields.get('확인일')),
      sources,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, items };
}

export function formatPracticalBody(item: Pick<ParsedPlaceBody, 'practical' | 'verifiedDate' | 'sources'>): string {
  const sourcesText = item.sources.length > 0 ? item.sources.join(', ') : UNKNOWN_VALUE;
  return `${item.practical}\n\n- 확인일: ${item.verifiedDate}\n- 출처: ${sourcesText}`;
}

type PlaceBodyText = Pick<ParsedPlaceBody, 'intro' | 'highlights' | 'practical' | 'verifiedDate' | 'sources'>;

/** 장소 안내 하나(`place-guide`, 소개·볼거리·이용 정보). 빈 칸은 '확인 필요'로 둔다. */
export function buildPlaceGuide(tripId: string, placeId: string, placeName: string, body: PlaceBodyText) {
  const item = {
    ...body,
    practical: cleanFieldValue(body.practical),
    verifiedDate: cleanFieldValue(body.verifiedDate),
  };
  const section = (key: string, title: string, order: number, bodyMd: string) => ({
    key,
    title,
    order,
    bodyMd,
    factRefs: [],
    assetRefs: [],
    linkRefs: [],
  });
  return {
    tripId,
    entityId: crypto.randomUUID(),
    revisionId: crypto.randomUUID(),
    schemaVersion: 2 as const,
    sourceRefs: [],
    kind: 'guide' as const,
    payload: {
      documentKind: 'place-guide' as const,
      ownerRef: { tripId, targetKind: 'place' as const, entityId: placeId },
      title: `${placeName} 안내`,
      language: 'ko',
      sections: [
        section('why_go', '소개', 0, cleanFieldValue(item.intro)),
        section('deep', '볼거리', 1, cleanFieldValue(item.highlights)),
        section('practical', '이용 정보', 2, formatPracticalBody(item)),
      ],
      factBindings: [],
      assetRefs: [],
    },
  };
}

/**
 * 선택된 장소 본문들을 기존 `CreateContentBatch` 명령 페이로드로 조립한다.
 * 새 저장 형식을 만들지 않고 `place-guide`(필수 3섹션: `why_go`, `deep`, `practical`)와 `place.guideId` 연결을 한 번에 저장한다.
 */
export function buildPlaceBodyBatchPayload(
  tripId: string,
  selectedItems: readonly ParsedPlaceBody[],
  places: readonly PlaceContent[],
  guides: readonly GuideContent[],
) {
  const placeById = new Map(places.map((p) => [p.entityId, p]));
  const create: unknown[] = [];
  const updateOwners: unknown[] = [];

  for (const item of selectedItems) {
    const place = placeById.get(item.placeId);
    if (!place) {
      throw new Error(`이 여행에 없는 장소 ID입니다: ${item.placeId}`);
    }
    if (placeHasBody(place, guides)) {
      throw new Error(`이미 본문이 있는 장소는 덮어쓰지 않습니다: ${place.payload.name}`);
    }
    const guide = buildPlaceGuide(tripId, place.entityId, place.payload.name, item);
    const guideId = guide.entityId;
    const placeRevisionId = crypto.randomUUID();
    create.push(guide);

    const { commitSeq: _seq, recordedAt: _at, actor: _actor, ...stable } = place;
    updateOwners.push({
      expectedRevisionId: place.revisionId,
      content: {
        ...stable,
        revisionId: placeRevisionId,
        previousRevisionId: place.revisionId,
        payload: { ...place.payload, guideId },
      },
    });
  }

  return { create, updateOwners };
}

export function activeContentsByKind<K extends ContentRevision['kind']>(
  trip: TripDataset,
  kind: K,
): Extract<ContentRevision, { kind: K }>[] {
  const activeRevs = new Map<string, string>();
  for (const h of trip.heads) {
    if (h.targetKind === kind && h.status === 'active') {
      activeRevs.set(h.entityId, h.revisionId);
    }
  }
  return trip.contents.filter(
    (c): c is Extract<ContentRevision, { kind: K }> => c.kind === kind && activeRevs.get(c.entityId) === c.revisionId,
  );
}
