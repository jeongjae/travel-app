import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { buildNewTrip } from '../src/content/trip-factory';
import { validateTripDataset } from '../src/contracts/v2/index';
import {
  activeContentsByKind,
  buildPlaceBodyBatchPayload,
  buildPlaceBodyRequest,
  MAX_PLACE_BODY_BATCH,
  parsePlaceBodyResponse,
  placesWithoutBody,
  UNKNOWN_VALUE,
} from '../src/content/place-body-fill';

const databases: TravelDB[] = [];
afterEach(async () => {
  for (const db of databases.splice(0)) {
    db.close();
    await db.delete();
  }
});

const uuid = () => crypto.randomUUID();
const envelope = (tripId: string, kind: string, payload: unknown, expectedDomainRevision?: number) => ({
  format: 'travel-app-command',
  commandVersion: 2,
  normalizationVersion: 'c02',
  tripId,
  requestId: uuid(),
  kind,
  payload,
  ...(expectedDomainRevision === undefined ? {} : { expectedDomainRevision }),
});

async function setupTripWithPlaces() {
  const db = new TravelDB(`place-body-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  const base = buildNewTrip({ name: '가상 장소 본문 여행', start: '2033-06-01', end: '2033-06-03' });
  await repo.execute(envelope(base.tripId, 'CreateTrip', { header: base.header, initialPlan: base.initialPlan }));

  const emptyPlaceIds = [uuid(), uuid(), uuid()];
  const filledPlaceId = uuid();
  const existingGuideId = uuid();
  const create: unknown[] = emptyPlaceIds.map((id, idx) => ({
    tripId: base.tripId,
    entityId: id,
    revisionId: uuid(),
    schemaVersion: 2,
    sourceRefs: [],
    kind: 'place',
    payload: {
      regionIds: [],
      name: `가상 장소 ${idx + 1}`,
      aliases: [],
      placeKind: '명소',
      summary: `한 줄 요약 ${idx + 1}`,
      dontMiss: [],
      assetRefs: [],
    },
  }));
  create.push(
    {
      tripId: base.tripId,
      entityId: filledPlaceId,
      revisionId: uuid(),
      schemaVersion: 2,
      sourceRefs: [],
      kind: 'place',
      payload: {
        regionIds: [],
        name: '이미 본문 있는 장소',
        aliases: [],
        placeKind: '명소',
        summary: '기존 요약',
        dontMiss: [],
        guideId: existingGuideId,
        assetRefs: [],
      },
    },
    {
      tripId: base.tripId,
      entityId: existingGuideId,
      revisionId: uuid(),
      schemaVersion: 2,
      sourceRefs: [],
      kind: 'guide',
      payload: {
        documentKind: 'place-guide',
        ownerRef: { tripId: base.tripId, targetKind: 'place', entityId: filledPlaceId },
        title: '이미 본문 있는 장소 안내',
        sections: [
          {
            key: 'why_go',
            title: '왜 가는가',
            order: 0,
            bodyMd: '기존 소개 본문',
            factRefs: [],
            assetRefs: [],
            linkRefs: [],
          },
          { key: 'deep', title: '더 깊이', order: 1, bodyMd: '', factRefs: [], assetRefs: [], linkRefs: [] },
          { key: 'practical', title: '실용', order: 2, bodyMd: '', factRefs: [], assetRefs: [], linkRefs: [] },
        ],
        factBindings: [],
        assetRefs: [],
      },
    },
  );
  const before = await repo.get(base.tripId);
  await repo.execute(
    envelope(base.tripId, 'CreateContentBatch', { create, updateOwners: [] }, before.header.domainRevision),
  );
  return { repo, tripId: base.tripId, emptyPlaceIds, filledPlaceId };
}

describe('place-body-fill', () => {
  it('본문 없는 장소만 추리고 최대 15곳 제한과 지어내지 말라는 요청 글을 만든다', async () => {
    const { repo, tripId, emptyPlaceIds } = await setupTripWithPlaces();
    const trip = await repo.get(tripId);
    const places = activeContentsByKind(trip, 'place');
    const guides = activeContentsByKind(trip, 'guide');

    const candidates = placesWithoutBody(places, guides);
    expect(candidates.map((p) => p.entityId).sort()).toEqual([...emptyPlaceIds].sort());

    const req = buildPlaceBodyRequest(trip.header.name, candidates, () => '', '2026-12-23');
    expect(req).toContain('지어내지 말고');
    expect(req).toContain(UNKNOWN_VALUE);
    for (const id of emptyPlaceIds) {
      expect(req).toContain(`[${id}]`);
    }

    const tooMany = Array.from({ length: MAX_PLACE_BODY_BATCH + 1 }, () => candidates[0]);
    expect(() => buildPlaceBodyRequest(trip.header.name, tooMany, () => '', '2026-12-23')).toThrow('최대 15곳');
  });

  it('잘못된 글·모르는 장소 ID·중복 ID·이미 본문이 있는 장소는 거부하고 이유를 돌려준다', async () => {
    const { repo, tripId, emptyPlaceIds, filledPlaceId } = await setupTripWithPlaces();
    const trip = await repo.get(tripId);
    const places = activeContentsByKind(trip, 'place');
    const guides = activeContentsByKind(trip, 'guide');

    const malformed = parsePlaceBodyResponse('형식 없는 일반 글입니다.', places, guides);
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.errors[0]).toContain('장소 항목을 찾을 수 없습니다');
    }

    const unknown = parsePlaceBodyResponse(
      `## [unknown-id-123] 모르는 곳\n- 소개: 소개\n- 볼거리: 볼거리\n- 이용 정보: 정보\n- 확인일: 2026-12-23\n- 출처: 확인 필요`,
      places,
      guides,
    );
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.errors[0]).toContain('없는 장소 ID');
    }

    const dup = parsePlaceBodyResponse(
      [
        `## [${emptyPlaceIds[0]}] 가상 장소 1\n- 소개: 첫째\n- 볼거리: A\n- 이용 정보: B`,
        `## [${emptyPlaceIds[0]}] 가상 장소 1\n- 소개: 둘째\n- 볼거리: C\n- 이용 정보: D`,
      ].join('\n\n'),
      places,
      guides,
    );
    expect(dup.ok).toBe(false);
    if (!dup.ok) {
      expect(dup.errors[0]).toContain('중복');
    }

    const overwrite = parsePlaceBodyResponse(
      `## [${filledPlaceId}] 이미 본문 있는 장소\n- 소개: 덮어쓰기 시도\n- 볼거리: A\n- 이용 정보: B`,
      places,
      guides,
    );
    expect(overwrite.ok).toBe(false);
    if (!overwrite.ok) {
      expect(overwrite.errors[0]).toContain('덮어쓰지 않습니다');
    }
  });

  it('3곳 응답을 파싱해 고른 2곳만 기존 CreateContentBatch로 저장하고 확인일·출처·확인 필요를 보존한다', async () => {
    const { repo, tripId, emptyPlaceIds, filledPlaceId } = await setupTripWithPlaces();
    const trip = await repo.get(tripId);
    const places = activeContentsByKind(trip, 'place');
    const guides = activeContentsByKind(trip, 'guide');

    const reply = [
      `## [${emptyPlaceIds[0]}] 가상 장소 1`,
      '- 소개: 언덕 위 산책 명소입니다.',
      '- 볼거리: 전망대와 정원',
      '- 이용 정보: 09:00~18:00, 입장 무료',
      '- 확인일: 2026-12-23',
      '- 출처: https://example.com/place-1',
      '',
      `## [${emptyPlaceIds[1]}] 가상 장소 2`,
      '- 소개: 조용한 박물관입니다.',
      '- 볼거리: 지역 역사 전시',
      '- 이용 정보: ',
      '- 확인일: ',
      '- 출처: 확인 필요',
      '',
      `## [${emptyPlaceIds[2]}] 가상 장소 3`,
      '- 소개: 선택 해제할 세 번째 장소입니다.',
      '- 볼거리: 야경',
      '- 이용 정보: 연중무휴',
      '- 확인일: 2026-12-23',
      '- 출처: https://example.com/place-3',
    ].join('\n');

    // 챗봇이 코드 블록·굵게·링크 꼴을 섞어 답해도 읽는다.
    const decorated = parsePlaceBodyResponse(
      `\`\`\`markdown\n## [${emptyPlaceIds[0]}] 가상 장소 1\n- **소개:** 첫째\n- 출처: [공식](https://example.com/a)\n\`\`\``,
      places,
      guides,
    );
    expect(decorated.ok && decorated.items[0].intro).toBe('첫째');
    expect(decorated.ok && decorated.items[0].sources).toEqual(['https://example.com/a']);

    const parsed = parsePlaceBodyResponse(reply, places, guides);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      return;
    }
    expect(parsed.items).toHaveLength(3);
    expect(parsed.items[1].practical).toBe(UNKNOWN_VALUE);
    expect(parsed.items[1].verifiedDate).toBe(UNKNOWN_VALUE);

    // 3곳 중 2곳만 골라 저장
    const payload = buildPlaceBodyBatchPayload(tripId, parsed.items.slice(0, 2), places, guides);
    await repo.execute(envelope(tripId, 'CreateContentBatch', payload, trip.header.domainRevision));

    const after = await repo.get(tripId);
    expect(() => validateTripDataset(after)).not.toThrow();
    const afterPlaces = activeContentsByKind(after, 'place');
    const afterGuides = activeContentsByKind(after, 'guide');

    const p1 = afterPlaces.find((p) => p.entityId === emptyPlaceIds[0])!;
    const p2 = afterPlaces.find((p) => p.entityId === emptyPlaceIds[1])!;
    const p3 = afterPlaces.find((p) => p.entityId === emptyPlaceIds[2])!;
    const pFilled = afterPlaces.find((p) => p.entityId === filledPlaceId)!;

    expect(p1.payload.guideId).toBeTruthy();
    expect(p2.payload.guideId).toBeTruthy();
    expect(p3.payload.guideId).toBeUndefined();

    const g1 = afterGuides.find((g) => g.entityId === p1.payload.guideId)!;
    expect(g1.payload.sections.find((s) => s.key === 'why_go')?.bodyMd).toBe('언덕 위 산책 명소입니다.');
    expect(g1.payload.sections.find((s) => s.key === 'practical')?.bodyMd).toContain('확인일: 2026-12-23');
    expect(g1.payload.sections.find((s) => s.key === 'practical')?.bodyMd).toContain('https://example.com/place-1');

    const gFilled = afterGuides.find((g) => g.entityId === pFilled.payload.guideId)!;
    expect(gFilled.payload.sections.find((s) => s.key === 'why_go')?.bodyMd).toBe('기존 소개 본문');
  });
});
