import { createContext, useContext } from 'react';

export type MapProvider = 'google' | 'apple';

/** 중국 본토 시간대. 홍콩·마카오·대만은 Google 지도를 쓸 수 있어 넣지 않는다. */
const MAINLAND_CHINA_ZONES = new Set([
  'Asia/Shanghai',
  'Asia/Urumqi',
  'Asia/Chongqing',
  'Asia/Harbin',
  'Asia/Kashgar',
  'PRC',
]);

/**
 * 여행 시간대로 지도 앱을 고른다. 중국 본토는 Google 지도가 차단되고 현지 자료가 부정확해,
 * 현지 지도 자료를 쓰고 키 없이 열 수 있는 Apple 지도를 쓴다.
 */
export function mapProviderOf(timeZone: string | undefined): MapProvider {
  return timeZone && MAINLAND_CHINA_ZONES.has(timeZone) ? 'apple' : 'google';
}

export const MapProviderContext = createContext<MapProvider>('google');

export function useMapProvider() {
  return useContext(MapProviderContext);
}
