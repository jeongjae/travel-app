import { afterEach, describe, expect, it } from 'vitest';
import { ContentRepository, TravelDB } from '../src/repository';
import { digestBytes, type ContentRevision, type TripDataset } from '../src/contracts/v2/index';
import { currentMappings } from '../src/transfer/normalize';
import { originalBox, thumbnailBox } from '../src/content/photo-resize';
import { parseCommonsResponse, plainText } from '../src/content/photo-search';
import {
  findThumbnail,
  photoCaption,
  removePlaceHero,
  savePlacePhoto,
  thumbnailUsage,
  withHeroPhoto,
} from '../src/content/place-photo';
import { command } from '../src/content/ui';
import { fixtureAssets, pilotTrip } from './fixtures/pilot';

/** Q1 장소 사진: 크기 계산, 위키미디어 응답 해석, SetPlacePhoto 저장. 가상 여행만 사용한다. */
type Place = Extract<ContentRevision, { kind: 'place' }>;

const databases: TravelDB[] = [];
afterEach(async () => {
  for (const database of databases.splice(0)) {
    database.close();
    await database.delete();
  }
});
const uuid = () => crypto.randomUUID();

async function setup() {
  const db = new TravelDB(`place-photo-${uuid()}`);
  databases.push(db);
  const repo = new ContentRepository(db);
  await repo.init();
  return repo;
}

async function importPilot(repo: ContentRepository, trip: TripDataset) {
  const assets = new Map<string, Uint8Array>();
  for (const bytes of Object.values(fixtureAssets)) {
    assets.set(await digestBytes(bytes), bytes);
  }
  const provenance = {
    packageId: uuid(),
    packageDigest: 'a'.repeat(64),
    lineageId: 'synthetic',
    adapterVersion: '1',
    manifest: {},
    report: {},
    mappings: currentMappings(trip),
  };
  await repo.prepareImport(trip, assets, provenance);
  await repo.execute({
    format: 'travel-app-command',
    commandVersion: 2,
    normalizationVersion: 'c02',
    tripId: trip.header.tripId,
    requestId: uuid(),
    kind: 'ImportNewTrip',
    payload: { packageId: provenance.packageId, packageDigest: provenance.packageDigest },
  });
}

async function fixture() {
  const repo = await setup();
  const pilot = await pilotTrip();
  await importPilot(repo, pilot);
  const tripId = pilot.header.tripId;
  return { repo, tripId };
}

function activePlace(trip: TripDataset, name?: string) {
  const active = new Set(trip.heads.filter((h) => h.status === 'active').map((h) => h.revisionId));
  return trip.contents.find(
    (c): c is Place => c.kind === 'place' && active.has(c.revisionId) && (!name || c.payload.name === name),
  )!;
}

const bytes = (text: string) => new Blob([new TextEncoder().encode(text)], { type: 'image/jpeg' });
const credit = {
  artist: '가상 저작자',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
  pageUrl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
};

describe('사진 크기', () => {
  it('원본은 긴 변 1600px 이하로 비율을 지키고, 작은 사진은 키우지 않는다', () => {
    expect(originalBox(4000, 3000)).toMatchObject({ width: 1600, height: 1200 });
    expect(originalBox(1000, 3000)).toMatchObject({ width: 533, height: 1600 });
    expect(originalBox(800, 600)).toMatchObject({ width: 800, height: 600 });
  });
  it('썸네일은 가운데 정사각을 잘라 160px로 만든다', () => {
    expect(thumbnailBox(400, 300)).toEqual({ sx: 50, sy: 0, sw: 300, sh: 300, width: 160, height: 160 });
    expect(thumbnailBox(300, 500)).toEqual({ sx: 0, sy: 100, sw: 300, sh: 300, width: 160, height: 160 });
  });
});

describe('위키미디어 응답', () => {
  const page = (title: string, index: number, meta: Record<string, string>, mime = 'image/jpeg') => ({
    title,
    index,
    imageinfo: [
      {
        thumburl: `https://upload.example/${index}.jpg`,
        descriptionurl: `https://commons.example/${index}`,
        mime,
        extmetadata: Object.fromEntries(Object.entries(meta).map(([key, value]) => [key, { value }])),
      },
    ],
  });
  it('라이선스가 없거나 사용 제한이 있거나 그림이 아닌 파일은 빼고 검색 순서를 지킨다', () => {
    const photos = parseCommonsResponse({
      query: {
        pages: {
          a: page('File:B.jpg', 2, { LicenseShortName: 'CC0', Artist: '<a href="x">Kim &amp; Lee</a>' }),
          b: page('File:A.jpg', 1, { LicenseShortName: 'CC BY 4.0', LicenseUrl: 'https://cc.example/by' }),
          c: page('File:NoLicense.jpg', 3, {}),
          d: page('File:Restricted.jpg', 4, { LicenseShortName: 'CC BY 4.0', Restrictions: 'trademarked' }),
          e: page('File:Video.webm', 5, { LicenseShortName: 'CC0' }, 'video/webm'),
        },
      },
    });
    expect(photos.map((p) => p.title)).toEqual(['File:A.jpg', 'File:B.jpg']);
    expect(photos[0]).toMatchObject({
      artist: '저작자 미상',
      license: 'CC BY 4.0',
      licenseUrl: 'https://cc.example/by',
    });
    expect(photos[1].artist).toBe('Kim & Lee');
    expect(parseCommonsResponse({})).toEqual([]);
  });
  it('HTML 글자를 평문으로 바꾼다', () => {
    expect(plainText('<span>A&#39;s&nbsp;<b>photo</b></span>')).toBe("A's photo");
    expect(plainText(undefined)).toBe('');
  });
});

describe('장소 사진 저장', () => {
  it('새 사진은 대표로 앞에 두고 기존 대표는 본문 사진으로 내린다', () => {
    const refs = withHeroPhoto(
      [
        { assetId: 'old', role: 'hero', caption: '옛 사진' },
        { assetId: 'inline', role: 'inline', caption: '본문' },
      ],
      { assetId: 'new', role: 'hero', caption: '새 사진' },
    );
    expect(refs.map((r) => [r.assetId, r.role, r.order])).toEqual([
      ['new', 'hero', 0],
      ['old', 'inline', 1],
      ['inline', 'inline', 2],
    ]);
    expect(photoCaption('가상 장소', undefined)).toBe('가상 장소 · 직접 넣음');
    expect(photoCaption('가상 장소', credit)).toBe('가상 장소 · 가상 저작자 · CC BY-SA 4.0');
  });

  it('원본·썸네일 첨부와 장소 새 revision을 한 번에 저장하고, 썸네일은 원본을 가리킨다', async () => {
    const { repo, tripId } = await fixture();
    const place = activePlace(await repo.get(tripId));
    await savePlacePhoto(repo, place, { original: bytes('original'), thumbnail: bytes('thumb') }, credit);

    const trip = await repo.get(tripId);
    const saved = activePlace(trip, place.payload.name);
    expect(saved.previousRevisionId).toBe(place.revisionId);
    const hero = saved.payload.assetRefs[0];
    expect(hero).toMatchObject({
      role: 'hero',
      order: 0,
      caption: `${place.payload.name} · 가상 저작자 · CC BY-SA 4.0`,
    });
    const original = trip.contents.find((c) => c.kind === 'asset' && c.entityId === hero.assetId);
    expect(original?.kind === 'asset' && original.payload).toMatchObject({
      license: 'CC BY-SA 4.0',
      rightsHolder: '가상 저작자',
      originalPath: credit.pageUrl,
    });
    const thumb = findThumbnail(trip.contents, hero.assetId);
    expect(thumb?.payload.usage).toBe(thumbnailUsage(hero.assetId));
    expect(await repo.asset(tripId, hero.assetId)).toBeTruthy();
    expect(await repo.asset(tripId, thumb!.entityId)).toBeTruthy();
    const { assetRefs: _a, ...before } = place.payload;
    const { assetRefs: _b, ...after } = saved.payload;
    expect(after).toEqual(before);
  });

  it('오래된 장소 revision으로 저장하면 충돌로 거절한다', async () => {
    const { repo, tripId } = await fixture();
    const place = activePlace(await repo.get(tripId));
    await savePlacePhoto(repo, place, { original: bytes('one'), thumbnail: bytes('one-t') }, undefined);
    await expect(
      savePlacePhoto(repo, place, { original: bytes('two'), thumbnail: bytes('two-t') }, undefined),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('사진 명령으로 장소의 다른 칸을 바꾸면 거절한다', async () => {
    const { repo, tripId } = await fixture();
    const place = activePlace(await repo.get(tripId));
    const header = (await repo.list()).find((h) => h.tripId === tripId)!;
    const { commitSeq: _s, recordedAt: _r, actor: _x, ...stable } = place;
    await expect(
      repo.execute(
        command(
          tripId,
          'SetPlacePhoto',
          {
            expectedRevisionId: place.revisionId,
            place: {
              ...stable,
              revisionId: uuid(),
              previousRevisionId: place.revisionId,
              payload: { ...place.payload, name: '바뀐 이름' },
            },
            assets: [],
          },
          header.domainRevision,
        ),
      ),
    ).rejects.toThrow('사진 저장은 장소의 사진 목록만 바꿉니다.');
  });

  it('대표 사진 빼기는 사진 목록에서만 빼고, 전체 백업·복원 뒤에도 사진이 남는다', async () => {
    const { repo, tripId } = await fixture();
    const place = activePlace(await repo.get(tripId));
    await savePlacePhoto(repo, place, { original: bytes('keep'), thumbnail: bytes('keep-t') }, credit);
    const expected = await repo.get(tripId);
    const saved = activePlace(expected, place.payload.name);

    const backup = await repo.createBackup();
    const target = await setup();
    const job = await target.prepareRestore(backup.blob);
    await target.activateRestore(job);
    const restored = await target.get(tripId);
    const restoredPlace = activePlace(restored, place.payload.name);
    expect(restoredPlace.payload.assetRefs).toEqual(saved.payload.assetRefs);
    expect(await target.asset(tripId, saved.payload.assetRefs[0].assetId)).toBeTruthy();

    await removePlaceHero(repo, saved);
    const removed = activePlace(await repo.get(tripId), place.payload.name);
    expect(removed.payload.assetRefs.some((r) => r.assetId === saved.payload.assetRefs[0].assetId)).toBe(false);
  });
});
