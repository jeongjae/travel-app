import { placeQuery } from './map-links';
import { PlaceMapLinks } from './PlaceMapLinks';
import { useEffect, useState, type ReactNode } from 'react';
import { googleAiSearchUrl } from './place-links';
import { useLiveQuery } from 'dexie-react-hooks';
import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ContentRepository } from '../repository';
import type { ContentRevision, RevisionRef, TripDataset } from '../contracts/v2';
import { command, ErrorText, Modal, errorText } from './ui';
import { removePlaceHero } from './place-photo';
import { literalHtml } from './markdown';
import { PhraseContext } from './PhraseContext';
import { GuideAuthoring } from './GuideAuthoring';
import { GuideTitleEditor, PlaceInfoEditor, RegionInfoEditor } from './InfoEditors';
import { isEditableGuide } from './guide-rules';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { guideDisplayTitle, guideRegion } from './display-names';
import { extractHeadings, headingId, readingSections, remarkHeadingIds, sourceSections } from './guide-view';
import './design-n3.css';

export function AssetImage({
  repo,
  tripId,
  assetId,
  context,
  alt,
  className,
  hideWhenMissing = false,
  eager = false,
}: {
  repo: ContentRepository;
  tripId: string;
  assetId: string;
  context?: RevisionRef[];
  alt?: string;
  className?: string;
  /** 썸네일처럼 자리만 차지하면 안 되는 곳에서는 준비되지 않은 첨부 안내를 숨긴다. */
  hideWhenMissing?: boolean;
  /** 인쇄처럼 화면 밖 그림도 바로 읽어야 하는 곳에서 쓴다. */
  eager?: boolean;
}) {
  const data = useLiveQuery(() => repo.asset(tripId, assetId, context), [repo, tripId, assetId, context]);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!data) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(data.blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);
  return url ? (
    <img
      src={url}
      loading={eager ? 'eager' : 'lazy'}
      alt={alt ?? data?.content.payload.title ?? '첨부'}
      className={className}
      style={className ? undefined : { maxWidth: '100%', height: 'auto' }}
    />
  ) : hideWhenMissing ? null : (
    <span>첨부가 준비되지 않았습니다: {alt ?? assetId}</span>
  );
}
export function GuideMarkdown({
  repo,
  tripId,
  guide,
  body,
  context,
  onNavigate,
  headingIdFor,
}: {
  repo: ContentRepository;
  tripId: string;
  guide: Extract<ContentRevision, { kind: 'guide' }>;
  body: string;
  context?: RevisionRef[];
  onNavigate: (kind: ContentRevision['kind'], id: string) => void;
  /** 주면 본문의 `##`/`###` 머리말에 순서대로 id를 붙여 목차가 이동할 수 있게 한다. */
  headingIdFor?: (index: number) => string;
}) {
  const facts = useLiveQuery(
    () =>
      Promise.all(
        guide.payload.factBindings.map(
          async (binding) =>
            [
              binding.token,
              await repo.content(
                tripId,
                'fact',
                binding.ref.entityId,
                context?.find((r) => r.targetKind === 'fact' && r.entityId === binding.ref.entityId)?.revisionId,
              ),
            ] as const,
        ),
      ),
    [repo, tripId, guide.entityId, guide.revisionId, context],
  );
  const rendered = body.replace(/\{\{fact:([^{}]+)\}\}/g, (_, token: string) => {
    const fact = facts?.find(([t]) => t === token)?.[1];
    return fact?.kind === 'fact'
      ? fact.payload.valueText.replace(/[\\`*_{}\[\]()#+.!|>~-]/g, '\\$&')
      : '[사실 정보 확인 중]';
  });
  return (
    <div>
      <Markdown
        remarkPlugins={[
          remarkGfm,
          literalHtml,
          ...(headingIdFor
            ? [
                [remarkHeadingIds, { idFor: headingIdFor }] as [
                  typeof remarkHeadingIds,
                  { idFor: (index: number) => string },
                ],
              ]
            : []),
        ]}
        skipHtml
        urlTransform={(url) =>
          url.startsWith('travel://') || url.startsWith('asset://') ? url : defaultUrlTransform(url)
        }
        components={{
          a({ href, children }) {
            if (href?.startsWith('asset://')) {
              return <AssetLink repo={repo} tripId={tripId} assetId={href.slice(8)} context={context} />;
            }
            if (href?.startsWith('travel://')) {
              const [, kind, entityId] = /^travel:\/\/([^/]+)\/(.+)$/.exec(href) ?? [];
              return (
                <a
                  href={`#${entityId}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(kind as ContentRevision['kind'], entityId);
                  }}
                >
                  {children}
                </a>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
          img({ src, alt }) {
            return typeof src === 'string' && src.startsWith('asset://') ? (
              <AssetImage repo={repo} tripId={tripId} assetId={src.slice(8)} context={context} alt={alt} />
            ) : (
              <span>{alt ?? '외부 이미지'}</span>
            );
          },
        }}
      >
        {rendered}
      </Markdown>
      {facts
        ?.filter(
          (entry): entry is readonly [string, Extract<ContentRevision, { kind: 'fact' }>] => entry[1]?.kind === 'fact',
        )
        .map(([token, fact]) => {
          if (!body.includes(`{{fact:${token}}}`)) {
            return null;
          }
          const reviewLabel = {
            unverified: '확인 안 됨',
            verified: '확인됨',
            'needs-review': '검토 필요',
          }[fact.payload.appReviewStatus];
          const verifiedDate = fact.payload.verifiedAt?.date;
          return (
            <div className="fact-meta" key={token}>
              <small className="fact-status">
                {reviewLabel} · {verifiedDate ? `${verifiedDate} 기준` : '확인일 없음'}
              </small>
              <details className="fact-details">
                <summary>자세히</summary>
                <small>
                  원천 신뢰 표기: {fact.payload.sourceConfidence} · 사실 확인 상태: {reviewLabel} · 원천 확인일:{' '}
                  {verifiedDate ?? '미확인'}
                  {fact.payload.blockedReason ? ` · ${fact.payload.blockedReason}` : ''}
                </small>
              </details>
            </div>
          );
        })}
    </div>
  );
}
/**
 * Q1 장소 본문의 사진 칸: 대표 사진을 4:3 고정 칸에 보이고, 누르면 원본 비율로 크게 본다.
 * 사진이 없으면 같은 크기의 빈 칸에 "+ 사진 넣기"를 둔다.
 */
function PlacePhotoFrame({
  repo,
  place,
  photo,
  context,
  onAdd,
  onRemoved,
}: {
  repo: ContentRepository;
  place: Extract<ContentRevision, { kind: 'place' }>;
  /** 보일 대표 사진. 본문에 이미 들어 있는 사진은 부모가 뺀다. */
  photo: Extract<ContentRevision, { kind: 'place' }>['payload']['assetRefs'][number] | undefined;
  context?: RevisionRef[];
  onAdd?: () => void;
  onRemoved: () => void;
}) {
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  // 사진 빼기는 한 번 더 확인한다(여행 중 한 손 오터치 방지).
  const [confirmRemove, setConfirmRemove] = useState(false);
  if (!photo) {
    return onAdd ? (
      <figure className="place-photo">
        <button type="button" className="place-photo-frame place-photo-empty" onClick={onAdd}>
          + 장소 사진 넣기
        </button>
      </figure>
    ) : null;
  }
  const alt = photo.caption ?? place.payload.name;
  return (
    <figure className="place-photo guide-hero">
      <button
        type="button"
        className="place-photo-frame"
        aria-label={`${place.payload.name} 사진 크게 보기`}
        onClick={() => setFull(true)}
      >
        <AssetImage
          repo={repo}
          tripId={place.tripId}
          assetId={photo.assetId}
          context={context}
          alt={alt}
          className="place-photo-img"
        />
      </button>
      {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
      {onAdd ? (
        <div className="place-photo-actions">
          <button type="button" onClick={onAdd}>
            장소 사진 바꾸기
          </button>
          {confirmRemove ? null : (
            <button type="button" onClick={() => setConfirmRemove(true)}>
              사진 빼기
            </button>
          )}
        </div>
      ) : null}
      {onAdd && confirmRemove ? (
        <div className="place-photo-confirm" role="group" aria-label="사진 빼기 확인">
          <p>이 사진을 장소에서 뺄까요?</p>
          <div className="button-row">
            <button type="button" onClick={() => setConfirmRemove(false)}>
              취소
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setError('');
                setConfirmRemove(false);
                removePlaceHero(repo, place)
                  .then(onRemoved)
                  .catch((e) => setError(errorText(e)));
              }}
            >
              빼기
            </button>
          </div>
        </div>
      ) : null}
      <ErrorText error={error} />
      {full ? (
        <Modal title={place.payload.name} onClose={() => setFull(false)}>
          <div className="place-photo-full">
            <AssetImage repo={repo} tripId={place.tripId} assetId={photo.assetId} context={context} alt={alt} />
          </div>
          {photo.caption ? <p className="muted">{photo.caption}</p> : null}
        </Modal>
      ) : null}
    </figure>
  );
}
export function GuideDetail({
  repo,
  header,
  target,
  context,
  regions,
  onNavigate,
  onSaved,
  onAddPhoto,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  target: { kind: ContentRevision['kind']; id: string };
  context?: RevisionRef[];
  regions: Extract<ContentRevision, { kind: 'region' }>[];
  onNavigate: (kind: ContentRevision['kind'], id: string) => void;
  onSaved: (message?: string) => void;
  /** Q1: 장소 사진 넣기·바꾸기 시트를 연다. 없으면(과거 계획 등) 사진은 보기만 한다. */
  onAddPhoto?: (place: Extract<ContentRevision, { kind: 'place' }>) => void;
}) {
  const owner = useLiveQuery(
    () =>
      repo.content(
        header.tripId,
        target.kind,
        target.id,
        context?.find((r) => r.targetKind === target.kind && r.entityId === target.id)?.revisionId,
      ),
    [repo, header.tripId, target.kind, target.id, context],
  );
  const guideId =
    owner?.kind === 'place'
      ? owner.payload.guideId
      : owner?.kind === 'region'
        ? owner.payload.guideIds[0]
        : owner?.kind === 'guide'
          ? owner.entityId
          : undefined;
  const guide = useLiveQuery(
    () =>
      guideId
        ? repo.content(
            header.tripId,
            'guide',
            guideId,
            context?.find((r) => r.targetKind === 'guide' && r.entityId === guideId)?.revisionId,
          )
        : undefined,
    [repo, header.tripId, guideId, context],
  );
  const [editor, setEditor] = useState<{
    guide: Extract<ContentRevision, { kind: 'guide' }>;
    section: Extract<ContentRevision, { kind: 'guide' }>['payload']['sections'][number];
    expected: number;
  } | null>(null);
  const [dialog, setDialog] = useState<'info' | 'title' | 'new-guide' | null>(null);
  const linkedGuides = useLiveQuery(
    async () => {
      const candidates =
        owner?.kind === 'region'
          ? await Promise.all(
              owner.payload.guideIds
                .slice(1)
                .map((id) =>
                  repo.content(
                    header.tripId,
                    'guide',
                    id,
                    context?.find((ref) => ref.targetKind === 'guide' && ref.entityId === id)?.revisionId,
                  ),
                ),
            )
          : [];
      return candidates.filter(
        (content): content is Extract<ContentRevision, { kind: 'guide' }> => content?.kind === 'guide',
      );
    },
    [repo, header.tripId, owner?.entityId, owner?.revisionId, context],
    [],
  );
  if (!owner) {
    return <p>자료를 찾는 중입니다.</p>;
  }
  const editableGuide = guide?.kind === 'guide' && !context && isEditableGuide(guide) ? guide : undefined;
  const editActions: MenuAction[] = [];
  if (!context && (owner.kind === 'place' || owner.kind === 'region')) {
    editActions.push({ label: '기본정보 수정', onSelect: () => setDialog('info') });
  }
  if (!context && owner.kind === 'region') {
    // Q3-5: 기본 지역('하코다테' 등) 이름을 바로 고치는 길. 같은 기본정보 수정 창을 연다.
    editActions.push({ label: '이름 바꾸기', onSelect: () => setDialog('info') });
    editActions.push({ label: '지역 가이드 작성', onSelect: () => setDialog('new-guide') });
  }
  if (editableGuide) {
    editActions.push({ label: '가이드 제목 수정', onSelect: () => setDialog('title') });
    for (const section of readingSections(editableGuide)) {
      editActions.push({
        label: `${section.title} 편집`,
        onSelect: () => setEditor({ guide: editableGuide, section, expected: header.domainRevision }),
      });
    }
  }
  const guideRegionName = (place: { payload: { regionIds: string[] } }, all: typeof regions) =>
    all.find((region) => place.payload.regionIds.includes(region.entityId))?.payload.name;
  // 장소 화면은 대표 사진을 요약·회화·목차 뒤, 본문 앞에 둔다. 지역 화면은 맨 위에 둔다.
  const hero =
    owner.kind === 'place' ? (
      <PlacePhotoFrame
        repo={repo}
        place={owner}
        photo={(() => {
          const shown = owner.payload.assetRefs.filter(
            (asset) =>
              guide?.kind !== 'guide' ||
              !guide.payload.sections.some((section) => section.bodyMd.includes(`asset://${asset.assetId}`)),
          );
          return shown.find((asset) => asset.role === 'hero') ?? shown[0];
        })()}
        context={context}
        onAdd={!context && onAddPhoto ? () => onAddPhoto(owner) : undefined}
        onRemoved={() => onSaved('사진을 뺐습니다.')}
      />
    ) : owner.kind === 'region' ? (
      owner.payload.assetRefs
        .filter(
          (asset) =>
            guide?.kind !== 'guide' ||
            !guide.payload.sections.some((section) => section.bodyMd.includes(`asset://${asset.assetId}`)),
        )
        .slice(0, 1)
        .map((asset) => (
          <figure className="guide-hero" key={asset.assetId}>
            <AssetImage
              repo={repo}
              tripId={header.tripId}
              assetId={asset.assetId}
              context={context}
              alt={asset.caption ?? owner.payload.name}
            />
            {asset.caption ? <figcaption>{asset.caption}</figcaption> : null}
          </figure>
        ))
    ) : null;
  return (
    <article className="guide-detail">
      {owner.kind === 'place' ? null : hero}
      <div className="guide-head">
        <h2>
          {owner.kind === 'place' || owner.kind === 'region'
            ? owner.payload.name
            : owner.kind === 'guide'
              ? guideDisplayTitle(owner.payload.title, guideRegion(owner, regions))
              : owner.entityId}
        </h2>
        {editActions.length ? <ActionMenu label="편집" actions={editActions} /> : null}
      </div>
      {context ? <p className="muted">당시 고정 내용</p> : null}
      {owner.kind === 'place' ? (
        <>
          <p>{owner.payload.summary}</p>
          <PhraseContext repo={repo} tripId={header.tripId} placeType={owner.payload.placeKind} context={context} />
          <div className="button-row place-links">
            <a
              href={googleAiSearchUrl([owner.payload.name, guideRegionName(owner, regions)].filter(Boolean).join(' '))}
              target="_blank"
              rel="noreferrer"
            >
              <svg
                className="place-action-icon"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              AI 검색으로 자세히 보기
            </a>
            <PlaceMapLinks name={owner.payload.name} query={placeQuery(owner, regions)} />
            {owner.payload.wikiRef ? (
              <a href={owner.payload.wikiRef} target="_blank" rel="noreferrer">
                <svg
                  className="place-action-icon"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M14 5h5v5M10 14 19 5M19 14v5H5V5h5" />
                </svg>
                저장한 링크 보기
              </a>
            ) : null}
            {context ? null : (
              <button type="button" onClick={() => setDialog('info')}>
                <svg
                  className="place-action-icon"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.2 1.2M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.2-1.2" />
                </svg>
                {owner.payload.wikiRef ? '링크 바꾸기' : '링크 저장'}
              </button>
            )}
          </div>
        </>
      ) : null}
      {owner.kind === 'region' ? (
        <>
          <p>{owner.payload.introduction}</p>
          <p>{owner.payload.rainPlan}</p>
          <div className="button-row">
            {linkedGuides.map((content) => (
              <button key={content.entityId} onClick={() => onNavigate('guide', content.entityId)}>
                {guideDisplayTitle(content.payload.title, owner)}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {owner.kind === 'fact' ? (
        <>
          <p>{owner.payload.valueText}</p>
          <p>
            확인 상태: {owner.payload.appReviewStatus} · {owner.payload.sourceConfidence}
          </p>
        </>
      ) : null}
      {owner.kind === 'evidence' ? (
        <>
          <p>{owner.payload.label}</p>
          <p>{owner.payload.claim}</p>
          {owner.payload.sourceType === 'web' ? (
            <a href={owner.payload.sourceUrlOrRef} target="_blank" rel="noreferrer">
              근거 페이지 열기
            </a>
          ) : (
            <p>{owner.payload.sourceUrlOrRef}</p>
          )}
        </>
      ) : null}
      {guide?.kind === 'guide' ? (
        <GuideBody
          repo={repo}
          tripId={header.tripId}
          guide={guide}
          title={
            owner.kind === 'region' ? guideDisplayTitle(guide.payload.title, guideRegion(guide, regions)) : undefined
          }
          context={context}
          onNavigate={onNavigate}
          revisionId={owner.revisionId}
          lead={owner.kind === 'place' ? hero : null}
        />
      ) : (
        <>
          {owner.kind === 'place' ? hero : null}
          <p>연결된 본문이 없습니다.</p>
        </>
      )}
      {dialog === 'info' && owner.kind === 'region' ? (
        <RegionInfoEditor
          repo={repo}
          header={header}
          region={owner}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onSaved('지역 기본정보를 저장했습니다.');
          }}
        />
      ) : null}
      {dialog === 'info' && owner.kind === 'place' ? (
        <PlaceInfoEditor
          repo={repo}
          header={header}
          place={owner}
          regions={regions}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onSaved('장소 기본정보를 저장했습니다.');
          }}
        />
      ) : null}
      {dialog === 'title' && (owner.kind === 'guide' || guide?.kind === 'guide') ? (
        <GuideTitleEditor
          repo={repo}
          header={header}
          guide={owner.kind === 'guide' ? owner : (guide as Extract<ContentRevision, { kind: 'guide' }>)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onSaved('가이드 제목을 저장했습니다.');
          }}
        />
      ) : null}
      {dialog === 'new-guide' && owner.kind === 'region' ? (
        <GuideAuthoring
          repo={repo}
          header={header}
          region={owner}
          onClose={() => setDialog(null)}
          onSaved={(guideId) => {
            setDialog(null);
            onSaved('지역 가이드를 저장했습니다.');
            onNavigate('guide', guideId);
          }}
        />
      ) : null}
      {editor ? (
        <SectionEditor
          repo={repo}
          tripId={header.tripId}
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            onSaved();
          }}
          onNavigate={onNavigate}
        />
      ) : null}
    </article>
  );
}
/** 가이드 본문: ① (지역 화면이면) 제목 ② 목차 ③ 읽을 본문 ④ 맨 아래 원천 정보 접기. */
function GuideBody({
  repo,
  tripId,
  guide,
  title,
  context,
  onNavigate,
  revisionId,
  lead,
}: {
  repo: ContentRepository;
  tripId: string;
  guide: Extract<ContentRevision, { kind: 'guide' }>;
  /** 목차와 본문 사이에 둘 것(장소 대표 사진). */
  lead?: ReactNode;
  title?: string;
  context?: RevisionRef[];
  onNavigate: (kind: ContentRevision['kind'], id: string) => void;
  revisionId: string;
}) {
  const reading = readingSections(guide);
  const source = sourceSections(guide);
  const sectionHeadingId = (key: string) => `guide-section-${guide.entityId}-${key}`;
  const toc = reading.flatMap((section) => {
    const headings = extractHeadings(section.bodyMd).map((heading) => ({
      id: headingId(guide.entityId, section.key, heading.index),
      label: heading.text,
      level: heading.level,
    }));
    return reading.length > 1
      ? [{ id: sectionHeadingId(section.key), label: section.title, level: 1 }, ...headings]
      : headings;
  });
  const [activeTocId, setActiveTocId] = useState<string>('');
  const selectedTocId = toc.some((entry) => entry.id === activeTocId) ? activeTocId : (toc[0]?.id ?? '');
  const jump = (id: string) => {
    setActiveTocId(id);
    const heading = document.getElementById(id);
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  };
  return (
    <>
      {title ? <h3 className="guide-title">{title}</h3> : null}
      {toc.length ? (
        <nav className="guide-toc" aria-label="본문 목차">
          {toc.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`toc-level-${entry.level}`}
              aria-current={selectedTocId === entry.id ? 'location' : undefined}
              data-target={entry.id}
              onClick={() => jump(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </nav>
      ) : null}
      {lead}
      {reading.map((s) => (
        <section key={s.key}>
          {reading.length > 1 ? (
            <h3 id={sectionHeadingId(s.key)} tabIndex={-1}>
              {s.title}
            </h3>
          ) : null}
          <GuideMarkdown
            repo={repo}
            tripId={tripId}
            guide={guide}
            body={s.bodyMd}
            context={context}
            onNavigate={onNavigate}
            headingIdFor={(index) => headingId(guide.entityId, s.key, index)}
          />
        </section>
      ))}
      {'structuredData' in guide.payload ? <StructuredGuide guide={guide} /> : null}
      {guide.payload.assetRefs.length ? (
        <p>
          참고 첨부:{' '}
          {guide.payload.assetRefs.map((a) => (
            <AssetLink key={a.assetId} repo={repo} tripId={tripId} assetId={a.assetId} context={context} />
          ))}
        </p>
      ) : null}
      <details className="guide-source-info">
        <summary>원천 정보</summary>
        <p>콘텐츠 revision: {revisionId}</p>
        {guide.sourceRefs.map((s, n) => (
          <p key={n}>
            {s.sourcePath} · {s.locator}
          </p>
        ))}
        {source.map((s) => (
          <section key={s.key}>
            <h4>{s.title}</h4>
            <GuideMarkdown
              repo={repo}
              tripId={tripId}
              guide={guide}
              body={s.bodyMd}
              context={context}
              onNavigate={onNavigate}
            />
          </section>
        ))}
      </details>
    </>
  );
}
function StructuredGuide({ guide }: { guide: Extract<ContentRevision, { kind: 'guide' }> }) {
  const p = guide.payload;
  if (p.documentKind === 'region-essentials') {
    return (
      <div>
        <h3>현장 생활 정보</h3>
        <p>{p.structuredData.staySummary}</p>
        {p.structuredData.lifeEssentials.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
        <p>{p.structuredData.arrivalStrategy}</p>
        <p>{p.structuredData.departureStrategy}</p>
        <p>{p.structuredData.lateReturnRule}</p>
      </div>
    );
  }
  if (p.documentKind === 'transit') {
    return (
      <div>
        <h3>교통 정보</h3>
        <p>{p.structuredData.recommendation}</p>
        {p.structuredData.products.map((x) => (
          <section key={x.id}>
            <h4>{x.title}</h4>
            <p>
              {x.priceText} · {x.sharingText}
            </p>
            <p>{x.suitability}</p>
            <p>{x.accessConditions.join(' · ')}</p>
          </section>
        ))}
        {[...p.structuredData.howToUse, ...p.structuredData.exceptions].map((x, i) => (
          <p key={i}>{x}</p>
        ))}
      </div>
    );
  }
  if (p.documentKind === 'language-guide') {
    return (
      <div>
        <h3>발음·표지판</h3>
        {p.structuredData.pronunciationRules.map((x, i) => (
          <p key={i}>
            {x.pattern} · {x.sound} · {x.example} · {x.note}
          </p>
        ))}
        {p.structuredData.signsAndMenu.map((x, i) => (
          <p key={i}>
            {x.text} · {x.translation} · {x.pronunciation}
          </p>
        ))}
      </div>
    );
  }
  return null;
}
function AssetLink({
  repo,
  tripId,
  assetId,
  context,
}: {
  repo: ContentRepository;
  tripId: string;
  assetId: string;
  context?: RevisionRef[];
}) {
  const data = useLiveQuery(() => repo.asset(tripId, assetId, context), [repo, tripId, assetId, context]);
  return (
    <button
      disabled={!data}
      onClick={() => {
        if (!data) {
          return;
        }
        const url = URL.createObjectURL(data.blob);
        const a = document.createElement('a');
        a.href = url;
        const extension =
          data.content.payload.mimeType === 'application/pdf'
            ? '.pdf'
            : data.content.payload.mimeType === 'application/json'
              ? '.json'
              : '';
        a.download = data.content.payload.originalPath?.split('/').at(-1) || data.content.payload.title + extension;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      {data?.content.payload.title ?? assetId} 열기
    </button>
  );
}
function SectionEditor({
  repo,
  tripId,
  editor,
  onClose,
  onSaved,
  onNavigate,
}: {
  repo: ContentRepository;
  tripId: string;
  editor: {
    guide: Extract<ContentRevision, { kind: 'guide' }>;
    section: Extract<ContentRevision, { kind: 'guide' }>['payload']['sections'][number];
    expected: number;
  };
  onClose: () => void;
  onSaved: () => void;
  onNavigate: (kind: ContentRevision['kind'], id: string) => void;
}) {
  const [body, setBody] = useState(editor.section.bodyMd),
    [sectionTitle, setSectionTitle] = useState(editor.section.title),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Modal title={`${editor.section.title} 본문 편집`} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await repo.execute(
              command(
                tripId,
                'EditContentSection',
                {
                  target: { targetKind: 'guide', entityId: editor.guide.entityId, revisionId: editor.guide.revisionId },
                  section: { ...editor.section, title: sectionTitle.trim() || editor.section.title, bodyMd: body },
                },
                editor.expected,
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
          섹션 제목
          <input value={sectionTitle} onChange={(e) => setSectionTitle(e.target.value)} />
        </label>
        <label>
          본문 Markdown
          <textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <ErrorText error={error} />
        <button className="primary" disabled={busy}>
          본문 저장
        </button>
        <h3>미리보기</h3>
        <GuideMarkdown repo={repo} tripId={tripId} guide={editor.guide} body={body} onNavigate={onNavigate} />
      </form>
    </Modal>
  );
}
