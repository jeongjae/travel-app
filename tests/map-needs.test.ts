import { expect, it } from 'vitest';
import { needsMapName } from '../src/content/map-links';

const place = (name: string, search?: string) => ({ payload: { name, aliases: search ? [search] : [] } }) as never;

it('해외는 영어 검색어가 기본이고, 한국과 중국 본토는 현지어를 둔다', () => {
  expect(needsMapName(place('삿포로 시계탑'), 'Asia/Tokyo')).toBe(true);
  expect(needsMapName(place('삿포로 시계탑', '札幌市時計台'), 'Asia/Tokyo')).toBe(true);
  expect(needsMapName(place('삿포로 시계탑', 'Sapporo Clock Tower'), 'Asia/Tokyo')).toBe(false);
  expect(needsMapName(place('루브르', 'Musée du Louvre'), 'Europe/Paris')).toBe(false);
  expect(needsMapName(place('와이탄', '外滩 上海'), 'Asia/Shanghai')).toBe(false);
  expect(needsMapName(place('경복궁'), 'Asia/Seoul')).toBe(false);
});
