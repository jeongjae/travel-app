/**
 * Q1 위키미디어 공용(Wikimedia Commons) 사진 검색. 키 없이 브라우저에서 바로 부르고(`origin=*`), 검색어 외에는 보내지 않는다.
 * 라이선스가 없거나 사용 제한이 적힌 파일은 결과에서 뺀다.
 */

const API = 'https://commons.wikimedia.org/w/api.php';
const RESULT_LIMIT = 12;
const GRID_WIDTH = 320;
const ORIGINAL_WIDTH = 1600;

export type CommonsPhoto = {
  title: string;
  thumbUrl: string;
  artist: string;
  license: string;
  licenseUrl: string;
  pageUrl: string;
};

type ExtValue = { value?: string };
type ImageInfo = {
  thumburl?: string;
  url?: string;
  descriptionurl?: string;
  mime?: string;
  extmetadata?: Record<string, ExtValue | undefined>;
};
type ApiPage = { title?: string; index?: number; imageinfo?: ImageInfo[] };
type ApiResponse = { query?: { pages?: Record<string, ApiPage> | ApiPage[] } };

/** 메타데이터의 HTML(저작자 링크 등)을 글자로 바꾼다. */
export function plainText(html: string | undefined) {
  if (!html) {
    return '';
  }
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) {
        return String.fromCodePoint(parseInt(code.slice(2), 16));
      }
      if (code.startsWith('#')) {
        return String.fromCodePoint(parseInt(code.slice(1), 10));
      }
      return entities[code.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** API 응답 → 쓸 수 있는 사진 목록(검색 순서 유지). */
export function parseCommonsResponse(response: ApiResponse): CommonsPhoto[] {
  const raw = response.query?.pages;
  const pages = Array.isArray(raw) ? raw : Object.values(raw ?? {});
  return pages
    .toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((page) => {
      const info = page.imageinfo?.[0];
      const meta = info?.extmetadata ?? {};
      const license = plainText(meta.LicenseShortName?.value);
      const restricted = plainText(meta.Restrictions?.value);
      const thumbUrl = info?.thumburl ?? info?.url;
      if (!page.title || !info || !thumbUrl || !license || restricted || !info.mime?.startsWith('image/')) {
        return [];
      }
      return [
        {
          title: page.title,
          thumbUrl,
          artist: plainText(meta.Artist?.value) || '저작자 미상',
          license,
          licenseUrl: plainText(meta.LicenseUrl?.value),
          pageUrl: info.descriptionurl ?? '',
        },
      ];
    });
}

function query(params: Record<string, string>) {
  const search = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    ...params,
  });
  return `${API}?${search.toString()}`;
}

async function getJson(url: string): Promise<ApiResponse> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`사진 검색에 실패했습니다(${response.status}).`);
  }
  return response.json() as Promise<ApiResponse>;
}

export async function searchCommons(term: string): Promise<CommonsPhoto[]> {
  const words = term.trim();
  if (!words) {
    return [];
  }
  const url = query({
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: String(RESULT_LIMIT),
    gsrsearch: `${words} filetype:bitmap`,
    iiurlwidth: String(GRID_WIDTH),
  });
  return parseCommonsResponse(await getJson(url));
}

/** 고른 사진을 긴 변 1600px 크기로 받아 온다. */
export async function downloadCommonsPhoto(photo: CommonsPhoto): Promise<Blob> {
  const [info] = parseCommonsResponse(
    await getJson(query({ titles: photo.title, iiurlwidth: String(ORIGINAL_WIDTH) })),
  );
  const response = await fetch(info?.thumbUrl ?? photo.thumbUrl);
  if (!response.ok) {
    throw new Error(`사진을 받지 못했습니다(${response.status}).`);
  }
  return response.blob();
}
