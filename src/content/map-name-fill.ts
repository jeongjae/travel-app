// 빈 지도 검색어를 AI 서버에서 받아 저장한다.
import type { ContentRevision, TripDataset } from '../contracts/v2';
import { mapNameLimits, type MapNameRequest } from '../map-name-contract';
import type { ContentRepository } from '../repository';
import { aiFetch } from './ai-client';
import { hasNonLatinLetter } from './map-links';
import { saveMapName } from './map-name-save';
import { mapProviderOf } from './map-provider';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/** AI가 확인하지 못한 장소는 같은 이름으로 다시 묻지 않는다(비용). */
const triedKey = 'travel-app-map-name-tried';

function tried(): string[] {
  try {
    return JSON.parse(localStorage.getItem(triedKey) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function triedMark(place: Place) {
  return `${place.entityId}:${place.payload.name}`;
}

export function notTried(places: readonly Place[]) {
  const marks = new Set(tried());
  return places.filter((place) => !marks.has(triedMark(place)));
}

export async function fillMapNames(
  repo: ContentRepository,
  header: TripDataset['header'],
  places: readonly Place[],
  regions: readonly Region[],
) {
  let filled = 0;
  let missed = 0;
  for (let start = 0; start < places.length; start += mapNameLimits.placesPerCall) {
    const batch = places.slice(start, start + mapNameLimits.placesPerCall);
    const request: MapNameRequest = {
      timeZone: header.defaultTimeZone ?? '',
      places: batch.map((place) => ({
        name: place.payload.name,
        region: regions.find((region) => place.payload.regionIds.includes(region.entityId))?.payload.name ?? '',
      })),
    };
    const { names } = await aiFetch<{ names: string[] }>('/api/map-names', request);
    const unknown: string[] = [];
    for (const [index, place] of batch.entries()) {
      const name = names[index]?.trim();
      // 영어로 받아야 하는 곳에 다른 글자가 오면 저장하지 않는다(같은 장소를 되풀이해 묻지 않도록).
      if (name && !(mapProviderOf(header.defaultTimeZone) === 'google' && hasNonLatinLetter(name))) {
        // 전에 쓰던 검색어는 지우지 않고 뒤에 남긴다.
        const kept = { ...place, payload: { ...place.payload, aliases: ['', ...place.payload.aliases] } };
        await saveMapName(repo, header.tripId, kept, name);
        filled++;
      } else {
        unknown.push(triedMark(place));
      }
    }
    missed += unknown.length;
    localStorage.setItem(triedKey, JSON.stringify([...tried(), ...unknown]));
  }
  return { filled, missed };
}
