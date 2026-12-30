import { mapDirectionsUrl, mapSearchUrl } from './map-links';
import { useMapProvider } from './map-provider';

export function PlaceMapLinks({ name, query }: { name: string; query: string }) {
  const provider = useMapProvider();
  return (
    <>
      <a href={mapSearchUrl(query, provider)} target="_blank" rel="noreferrer" aria-label={`${name} 지도`}>
        지도
      </a>
      <a href={mapDirectionsUrl(query, provider)} target="_blank" rel="noreferrer" aria-label={`${name} 길찾기`}>
        길찾기
      </a>
    </>
  );
}
