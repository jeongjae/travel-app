import type { ContentRevision } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { command } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;

/** 장소의 지도 검색어(첫 별칭)를 바꿔 저장한다. 빈 값이면 첫 별칭을 뺀다. */
export async function saveMapName(repo: ContentRepository, tripId: string, place: Place, next: string) {
  const latest = (await repo.list()).find((row) => row.tripId === tripId);
  if (!latest) {
    throw new Error('여행을 찾을 수 없습니다.');
  }
  const { commitSeq: _seq, recordedAt: _at, actor: _actor, ...stable } = place;
  const rest = place.payload.aliases.slice(1).filter((alias) => alias && alias !== next);
  const content = {
    ...stable,
    revisionId: crypto.randomUUID(),
    previousRevisionId: place.revisionId,
    payload: { ...place.payload, aliases: next ? [next, ...rest] : rest },
  };
  await repo.execute(
    command(tripId, 'UpdateContent', { expectedRevisionId: place.revisionId, content }, latest.domainRevision),
  );
}
