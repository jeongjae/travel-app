// 장소 사진 검색 경로: 인증, 첫 번째 결과 사용, 축소판 대체, 키 없음, 하루 한도. 검색·사진 서버는 가짜다.
import { expect, it } from 'vitest';
import { handleRequest } from '../worker/src/app';
import { createApp } from '../worker/src/context';
import { findPhoto, photoLimits, publicHttpsUrl } from '../worker/src/photos';
import { AiStore } from '../worker/src/store';
import { memorySql, testVars } from './worker/harness';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function fakeNet(pictures: Record<string, Response | undefined>) {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url === 'https://search.invalid/images') {
      return new Response(
        JSON.stringify({
          images: [
            {
              imageUrl: 'https://photos.example/first.jpg',
              thumbnailUrl: 'https://thumbs.example/first',
              link: 'https://photos.example/page',
            },
            { imageUrl: 'https://photos.example/second.jpg' },
          ],
        }),
      );
    }
    return pictures[url] ?? new Response('', { status: 403 });
  };
  return { calls, fetcher };
}

function deps(fetcher: typeof fetch, key = 'fictional-search-key') {
  return { key, base: 'https://search.invalid', store: new AiStore(memorySql()), now: () => 0, fetcher };
}

it('첫 번째 결과의 원본 사진과 출처 페이지를 돌려준다', async () => {
  const net = fakeNet({ 'https://photos.example/first.jpg': new Response(jpeg) });
  const { photo } = await findPhoto(deps(net.fetcher), { query: '가상 미술관 가상시' });
  expect(photo).toEqual({
    mimeType: 'image/jpeg',
    base64: Buffer.from(jpeg).toString('base64'),
    pageUrl: 'https://photos.example/page',
  });
});

it('원본이 막히면 같은 결과의 축소판을 받고, 둘째 결과로 넘어가지 않는다', async () => {
  const net = fakeNet({ 'https://thumbs.example/first': new Response(jpeg) });
  expect((await findPhoto(deps(net.fetcher), { query: '가상 미술관' })).photo).not.toBeNull();
  const blocked = fakeNet({ 'https://photos.example/first.jpg': new Response('<html></html>') });
  expect((await findPhoto(deps(blocked.fetcher), { query: '가상 미술관' })).photo).toBeNull();
  expect(blocked.calls).not.toContain('https://photos.example/second.jpg');
});

it('키가 없거나 하루 한도를 넘으면 검색하지 않는다', async () => {
  const net = fakeNet({});
  await expect(findPhoto(deps(net.fetcher, ''), { query: '가상' })).rejects.toMatchObject({
    code: 'photo_unavailable',
  });
  const used = deps(net.fetcher);
  used.store.putSetting('photo-searches:1970-01-01', String(photoLimits.dailySearches));
  await expect(findPhoto(used, { query: '가상' })).rejects.toMatchObject({ code: 'daily_limit' });
  expect(net.calls).toEqual([]);
});

it('내부 주소와 https가 아닌 주소는 받지 않는다', () => {
  for (const url of ['http://photos.example/a.jpg', 'https://127.0.0.1/a', 'https://localhost/a', 'https://[::1]/a']) {
    expect(publicHttpsUrl(url)).toBeUndefined();
  }
});

it('로그인하지 않으면 검색 경로를 열지 않고, 상태 조회는 키 유무만 알린다', async () => {
  const app = createApp(
    { ...testVars, SERPER_API_KEY: 'fictional-search-key' },
    { sql: memorySql(), now: () => 0, schedule: () => {} },
  );
  const origin = 'http://localhost:4173';
  const find = await handleRequest(
    new Request('http://worker.test/api/photos/find', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '가상' }),
    }),
    app,
  );
  expect(find.status).toBe(401);
  const state = await handleRequest(new Request('http://worker.test/auth/state', { headers: { Origin: origin } }), app);
  expect(await state.json()).toMatchObject({ photoSearch: true });
});
