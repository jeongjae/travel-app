import type { PlaceLookupResult } from '../place-lookup-contract';
import { composePlaceSummary } from '../plan-update';
import { PlaceKindSelect } from './PlaceKindSelect';
import { PlaceLookup } from './PlaceLookup';
import { formatPracticalBody } from './place-body-fill';
import { useState } from 'react';
import type { ContentRevision, TripDataset } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { command, ErrorText, Modal, errorText } from './ui';
import { regionDisplayName } from './display-names';

type Region = Extract<ContentRevision, { kind: 'region' }>;

const placeSections = [
  { key: 'why_go', title: '왜 가는가', label: '왜 가는가 (필수)' },
  { key: 'deep', title: '더 깊이', label: '더 깊이' },
  { key: 'practical', title: '실용', label: '실용 정보' },
];

function newContent(tripId: string, entityId: string) {
  return { tripId, entityId, revisionId: crypto.randomUUID(), schemaVersion: 2, sourceRefs: [] };
}

/** 지역 하나를 만든다. 새 지역은 장소가 참조할 수 있는 활성 콘텐츠로 저장된다. */
export function RegionAuthoring({
  repo,
  header,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  onClose: () => void;
  onSaved: (regionId: string) => void;
}) {
  const [name, setName] = useState(''),
    [tagline, setTagline] = useState(''),
    [introduction, setIntroduction] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    // 열 때의 여행 revision을 기준으로 저장한다. 다른 탭이 먼저 저장했다면 입력을 보존한 채 충돌을 알린다.
    [expected] = useState(header.domainRevision);
  return (
    <Modal title="지역 작성" onClose={onClose}>
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) {
            return;
          }
          setBusy(true);
          try {
            if (!name.trim()) {
              throw new Error('지역 이름을 입력하세요.');
            }
            const regionId = crypto.randomUUID();
            await repo.execute(
              command(
                header.tripId,
                'CreateContentBatch',
                {
                  create: [
                    {
                      ...newContent(header.tripId, regionId),
                      kind: 'region',
                      payload: {
                        name: name.trim(),
                        ...(tagline.trim() ? { tagline: tagline.trim() } : {}),
                        ...(introduction.trim() ? { introduction: introduction.trim() } : {}),
                        guideIds: [],
                        assetRefs: [],
                      },
                    },
                  ],
                  updateOwners: [],
                },
                expected,
              ),
            );
            onSaved(regionId);
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          지역 이름
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          한 줄 소개
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} />
        </label>
        <label>
          지역 설명
          <textarea rows={5} value={introduction} onChange={(e) => setIntroduction(e.target.value)} />
        </label>
        <ErrorText error={error} />
        <button className="primary" disabled={busy}>
          지역 저장
        </button>
      </form>
    </Modal>
  );
}

/** 장소와 장소 설명(필수 세 섹션)을 한 번에 저장한다. 어느 쪽이 실패해도 둘 다 저장되지 않는다. */
export function PlaceAuthoring({
  repo,
  header,
  regions,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  regions: Region[];
  onClose: () => void;
  onSaved: (placeId: string) => void;
}) {
  const [name, setName] = useState(''),
    [mapName, setMapName] = useState(''),
    [placeKind, setPlaceKind] = useState<string>('sight'),
    [summary, setSummary] = useState(''),
    // 지역이 하나뿐이면 그 지역을 미리 고른다(Q3). 사용자가 해제할 수 있다.
    [regionIds, setRegionIds] = useState<string[]>(() => (regions.length === 1 ? [regions[0].entityId] : [])),
    [bodies, setBodies] = useState<Record<string, string>>({ why_go: '', deep: '', practical: '' }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [url, setUrl] = useState(''),
    [expected] = useState(header.domainRevision);
  function fill(found: PlaceLookupResult) {
    setName(found.name || name);
    setMapName(found.mapName);
    setPlaceKind(found.kind);
    setSummary(
      composePlaceSummary({
        description: found.description,
        regionText: '',
        hours: found.hours,
        closed: found.closed,
        booking: found.booking,
      }),
    );
    setUrl(/^https?:\/\//i.test(found.url) ? found.url : '');
    setBodies({
      why_go: found.intro,
      deep: found.highlights,
      practical: formatPracticalBody({
        practical: found.practical,
        verifiedDate: found.sources.length ? new Date().toISOString().slice(0, 10) : '',
        sources: found.sources,
      }),
    });
  }
  return (
    <Modal title="장소 작성" onClose={onClose}>
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) {
            return;
          }
          setBusy(true);
          try {
            if (!name.trim()) {
              throw new Error('장소 이름을 입력하세요.');
            }
            // 설명을 하나도 안 쓰면 빈 안내를 만들지 않는다. 나중에 AI로 채울 수 있다.
            const hasBody = Object.values(bodies).some((body) => body.trim() !== '');
            const placeId = crypto.randomUUID(),
              guideId = crypto.randomUUID();
            await repo.execute(
              command(
                header.tripId,
                'CreateContentBatch',
                {
                  create: [
                    {
                      ...newContent(header.tripId, placeId),
                      kind: 'place',
                      payload: {
                        regionIds,
                        name: name.trim(),
                        aliases: mapName.trim() ? [mapName.trim()] : [],
                        placeKind,
                        summary: summary.trim(),
                        dontMiss: [],
                        ...(url.trim() ? { wikiRef: url.trim() } : {}),
                        ...(hasBody ? { guideId } : {}),
                        assetRefs: [],
                      },
                    },
                    ...(hasBody
                      ? [
                          {
                            ...newContent(header.tripId, guideId),
                            kind: 'guide',
                            payload: {
                              documentKind: 'place-guide',
                              ownerRef: { tripId: header.tripId, targetKind: 'place', entityId: placeId },
                              title: `${name.trim()} 안내`,
                              sections: placeSections.map((section, order) => ({
                                key: section.key,
                                title: section.title,
                                order,
                                bodyMd: bodies[section.key],
                                factRefs: [],
                                assetRefs: [],
                                linkRefs: [],
                              })),
                              factBindings: [],
                              assetRefs: [],
                            },
                          },
                        ]
                      : []),
                  ],
                  updateOwners: [],
                },
                expected,
              ),
            );
            onSaved(placeId);
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          장소 이름
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <PlaceLookup
          query={name}
          timeZone={header.defaultTimeZone ?? ''}
          region={regions.find((region) => regionIds.includes(region.entityId))?.payload.name ?? ''}
          onFound={fill}
        />
        <label>
          장소 종류
          <PlaceKindSelect value={placeKind} onChange={setPlaceKind} />
        </label>
        <label>
          지도 검색어 (선택 · 해외는 영어)
          <input value={mapName} onChange={(e) => setMapName(e.target.value)} />
        </label>
        <label>
          한 줄 요약
          <input value={summary} onChange={(e) => setSummary(e.target.value)} />
        </label>
        <fieldset>
          <legend>속한 지역 (선택)</legend>
          {regions.length ? (
            regions.map((region) => (
              <label key={region.entityId}>
                <input
                  type="checkbox"
                  checked={regionIds.includes(region.entityId)}
                  onChange={(e) =>
                    setRegionIds(
                      e.target.checked
                        ? [...regionIds, region.entityId]
                        : regionIds.filter((value) => value !== region.entityId),
                    )
                  }
                />
                {regionDisplayName(region.payload.name)}
              </label>
            ))
          ) : (
            <p className="muted">아직 지역이 없습니다. 지역 없이도 장소를 저장할 수 있습니다.</p>
          )}
        </fieldset>
        {placeSections.map((section) => (
          <label key={section.key}>
            {section.label}
            <textarea
              rows={4}
              value={bodies[section.key]}
              onChange={(e) => setBodies({ ...bodies, [section.key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          참고 링크 (선택)
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <ErrorText error={error} />
        <button className="primary" disabled={busy}>
          장소 저장
        </button>
      </form>
    </Modal>
  );
}
