import { mapDirectionsUrl, mapSearchUrl } from './map-links';

export function PlaceMapLinks({ name, query }: { name: string; query: string }) {
  return (
    <>
      <a href={mapSearchUrl(query)} target="_blank" rel="noreferrer" aria-label={`${name} 지도`}>
        지도
      </a>
      <a href={mapDirectionsUrl(query)} target="_blank" rel="noreferrer" aria-label={`${name} 길찾기`}>
        길찾기
      </a>
    </>
  );
}
