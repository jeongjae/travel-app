// 장소 사진 찾기: 구글 이미지 검색 결과(Serper 중계)의 첫 번째 사진을 내려받아 앱에 돌려준다.
// 브라우저는 남의 사이트 사진 바이트를 읽을 수 없어(CORS) 서버가 대신 받는다. 검색어만 외부로 나간다.
import { AiV2RequestError } from '../../src/ai-v2-jobs-core.ts';
import { limitDay } from './jobs.ts';
import type { AiStore } from './store.ts';

export const photoLimits = {
  queryChars: 120,
  imageBytes: 8 * 1024 * 1024,
  timeoutMs: 8000,
  dailySearches: 200,
};

export type FoundPhoto = { mimeType: string; base64: string; pageUrl: string };

type ImageResult = { imageUrl?: unknown; thumbnailUrl?: unknown; link?: unknown };

export type PhotoDeps = {
  key: string;
  base: string;
  store: AiStore;
  now: () => number;
  fetcher?: typeof fetch;
};

/** 공개 https 주소만 받는다. IP 주소·localhost·자격 증명이 든 주소는 거절한다. */
export function publicHttpsUrl(value: unknown) {
  if (typeof value !== 'string') {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const host = url.hostname;
  const internal = !host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[') || host.endsWith('.local');
  return url.protocol === 'https:' && !internal && !url.username && !url.password ? url.href : undefined;
}

/** 이름만 믿지 않고 앞 바이트로 사진 형식을 가린다. */
export function imageType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  const tag = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    return 'image/webp';
  }
  if (tag(0) === 'GIF8') {
    return 'image/gif';
  }
  return undefined;
}

async function readLimited(response: Response) {
  if (!response.body || Number(response.headers.get('Content-Length') ?? 0) > photoLimits.imageBytes) {
    return undefined;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > photoLimits.imageBytes) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function download(deps: PhotoDeps, address: unknown) {
  const url = publicHttpsUrl(address);
  if (!url) {
    return undefined;
  }
  const fetcher = deps.fetcher ?? fetch;
  try {
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(photoLimits.timeoutMs),
      headers: { Accept: 'image/*' },
    });
    if (!response.ok) {
      return undefined;
    }
    const bytes = await readLimited(response);
    const mimeType = bytes ? imageType(bytes) : undefined;
    return bytes && mimeType ? { bytes, mimeType } : undefined;
  } catch {
    return undefined;
  }
}

function toBase64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function firstResult(deps: PhotoDeps, query: string): Promise<ImageResult | undefined> {
  const fetcher = deps.fetcher ?? fetch;
  let data: { images?: ImageResult[] };
  try {
    const response = await fetcher(`${deps.base}/images`, {
      method: 'POST',
      signal: AbortSignal.timeout(photoLimits.timeoutMs),
      headers: { 'X-API-KEY': deps.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query }),
    });
    if (!response.ok) {
      throw new Error(`search ${response.status}`);
    }
    data = (await response.json()) as { images?: ImageResult[] };
  } catch {
    throw new AiV2RequestError(502, 'photo_search_failed', '사진 검색 서비스에 연결하지 못했습니다.');
  }
  return data.images?.[0];
}

/**
 * 첫 번째 결과의 원본을 받고, 원본 사이트가 막으면 같은 결과의 구글 축소판을 받는다.
 * 둘 다 안 되면 `photo: null`이며 다음 순위 사진으로 바꾸지 않는다.
 */
export async function findPhoto(deps: PhotoDeps, body: Record<string, unknown>): Promise<{ photo: FoundPhoto | null }> {
  if (!deps.key) {
    throw new AiV2RequestError(503, 'photo_unavailable', '서버에 사진 검색 키가 아직 없습니다.');
  }
  const query = typeof body.query === 'string' ? body.query.trim() : '';
  if (!query || query.length > photoLimits.queryChars) {
    throw new AiV2RequestError(400, 'invalid_request', '검색어가 비었거나 너무 깁니다.');
  }
  // 새 표를 만들지 않고 기존 settings 표에 날짜별 횟수를 둔다.
  const counter = `photo-searches:${limitDay(deps.now())}`;
  const used = Number(deps.store.setting(counter) ?? 0);
  if (used >= photoLimits.dailySearches) {
    throw new AiV2RequestError(
      429,
      'daily_limit',
      `오늘 사진 검색 한도(${photoLimits.dailySearches}회)를 모두 썼습니다.`,
    );
  }
  deps.store.putSetting(counter, String(used + 1));
  const result = await firstResult(deps, query);
  if (!result) {
    return { photo: null };
  }
  const image = (await download(deps, result.imageUrl)) ?? (await download(deps, result.thumbnailUrl));
  if (!image) {
    return { photo: null };
  }
  return {
    photo: { mimeType: image.mimeType, base64: toBase64(image.bytes), pageUrl: publicHttpsUrl(result.link) ?? '' },
  };
}
