// 지도 검색어 찾기 요청·응답 모양. 앱과 Worker가 같이 쓴다.
import { z } from 'zod';

/** AI에게 주는 지도 검색어 기준. 지도 검색어를 만드는 모든 서버 조회가 같이 쓴다. */
export const mapNameRule =
  'Use the official English name, adding the city when the same name exists in several places. Exceptions: ' +
  'use Korean for places in South Korea and Chinese for places in mainland China.';

export const mapNameLimits = { placesPerCall: 12, dailyCalls: 30 } as const;

export const mapNameRequestSchema = z.strictObject({
  timeZone: z.string().max(64),
  places: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(200), region: z.string().max(100) }))
    .min(1)
    .max(mapNameLimits.placesPerCall),
});
export type MapNameRequest = z.infer<typeof mapNameRequestSchema>;

export const mapNameResultSchema = z.strictObject({
  places: z.array(z.strictObject({ index: z.number().int(), mapName: z.string() })),
});
