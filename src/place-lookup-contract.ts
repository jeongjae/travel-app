// 이름이나 링크 하나로 장소 정보를 찾는 요청·응답 모양. 앱과 Worker가 같이 쓴다.
import { z } from 'zod';
import { PLACE_KINDS, type PlaceKindCode } from './plan-update/place-categories.ts';

export const placeLookupLimits = { dailyCalls: 20 } as const;

export const placeLookupRequestSchema = z.strictObject({
  query: z.string().trim().min(1).max(500),
  timeZone: z.string().max(64),
  region: z.string().max(100),
});
export type PlaceLookupRequest = z.infer<typeof placeLookupRequestSchema>;

const kinds = PLACE_KINDS as readonly [PlaceKindCode, ...PlaceKindCode[]];

/** OpenAI strict 출력은 모든 칸이 필수다. 확인하지 못한 값은 빈 글로 받는다. */
export const placeLookupResultSchema = z.strictObject({
  found: z.boolean(),
  name: z.string(),
  kind: z.enum(kinds),
  mapName: z.string(),
  description: z.string(),
  hours: z.string(),
  closed: z.string(),
  booking: z.string(),
  url: z.string(),
  intro: z.string(),
  highlights: z.string(),
  practical: z.string(),
  sources: z.array(z.string()),
});
export type PlaceLookupResult = z.infer<typeof placeLookupResultSchema>;
